"""Load the application CSVs into Supabase after backing up the live tables.

Default is a dry run. Use --apply to back up, replace, and load. The loader
refuses to write until the provenance migration has been applied.
"""

from __future__ import annotations

import argparse
import csv
import json
import socket
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

import httpx

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "modeled"
ENV_FILE = ROOT / "backend" / ".env"
BACKUP_ROOT = ROOT / "data" / "backup"

TABLES = [
    "seed_banks",
    "climate_regions",
    "crop_varieties",
    "variety_region_matches",
]
ARRAY_COLUMNS = {
    "crop_varieties": {"local_names", "soil_type_preference"},
    "climate_regions": {"secondary_stresses", "soil_types", "current_crops"},
    "variety_region_matches": {"evidence_sources", "data_gaps"},
    "seed_banks": set(),
}
INT_COLUMNS = {
    "crop_varieties": {
        "drought_tolerance", "flood_tolerance", "salinity_tolerance",
        "heat_tolerance", "cold_tolerance", "pest_resistance", "maturity_days",
    },
    "climate_regions": {"avg_rainfall_mm", "population_affected"},
    "variety_region_matches": set(),
    "seed_banks": {"varieties_count"},
}
FLOAT_COLUMNS = {
    "crop_varieties": set(),
    "climate_regions": {"latitude", "longitude", "avg_temperature_c", "vulnerability_score"},
    "variety_region_matches": {"suitability_score"},
    "seed_banks": {"latitude", "longitude"},
}


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            env[key.strip()] = value.strip().strip('"').strip("'")
    for key in ("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"):
        if not env.get(key):
            raise SystemExit(f"missing {key} in {ENV_FILE}")
    return env


def client(env: dict[str, str]) -> httpx.Client:
    return httpx.Client(
        base_url=env["SUPABASE_URL"].rstrip("/") + "/rest/v1",
        headers={
            "apikey": env["SUPABASE_SERVICE_ROLE_KEY"],
            "Authorization": "Bearer " + env["SUPABASE_SERVICE_ROLE_KEY"],
        },
        timeout=httpx.Timeout(120, connect=10),
        trust_env=False,
    )


_ORIGINAL_GETADDRINFO = socket.getaddrinfo
_REACHABLE: dict[str, set[str]] = {}
_PINNED = False


def _pinned_getaddrinfo(host, port, *args, **kwargs):
    answers = _ORIGINAL_GETADDRINFO(host, port, *args, **kwargs)
    allowed = _REACHABLE.get(host)
    if allowed:
        kept = [info for info in answers if info[4][0] in allowed]
        return kept or answers
    return answers


def pin_reachable_address(env: dict[str, str], quiet: bool = False) -> None:
    """Restrict DNS answers to addresses that accept TCP, so retries avoid dead paths."""
    global _PINNED
    host = urlparse(env["SUPABASE_URL"]).hostname
    if not host:
        return
    try:
        infos = _ORIGINAL_GETADDRINFO(host, 443, type=socket.SOCK_STREAM)
    except OSError:
        return
    good: set[str] = set()
    for info in infos:
        probe = socket.socket(info[0], info[1], info[2])
        probe.settimeout(4)
        try:
            probe.connect(info[4])
            good.add(info[4][0])
        except OSError:
            pass
        finally:
            probe.close()
    if not good:
        return
    _REACHABLE[host] = good
    if not quiet:
        print(f"  {host}: using {', '.join(sorted(good))}")
    if not _PINNED:
        socket.getaddrinfo = _pinned_getaddrinfo
        _PINNED = True


def get_with_retry(http: httpx.Client, table: str, params: dict, headers: dict | None = None) -> httpx.Response:
    last: Exception | None = None
    for attempt in range(5):
        try:
            response = http.get(f"/{table}", params=params, headers=headers)
        except (httpx.TransportError,) as exc:
            last = exc
            time.sleep(2**attempt)
            continue
        if response.status_code in {429, 500, 502, 503, 504}:
            time.sleep(2**attempt)
            continue
        return response
    if last is not None:
        raise last
    raise RuntimeError(f"get {table} exhausted retries")


def read_csv(table: str) -> list[dict[str, str]]:
    with open(DATA / f"{table}.csv", encoding="utf-8-sig", newline="") as fh:
        return list(csv.DictReader(fh))


def to_payload(table: str, row: dict[str, str]) -> dict:
    payload = {}
    for key, value in row.items():
        text = value.strip()
        if key in ARRAY_COLUMNS[table]:
            payload[key] = [part for part in text.split("|") if part]
        elif key in INT_COLUMNS[table]:
            payload[key] = int(float(text)) if text else None
        elif key in FLOAT_COLUMNS[table]:
            payload[key] = float(text) if text else None
        elif key in {"provenance", "modeled_basis", "source_reference"}:
            payload[key] = text
        else:
            payload[key] = text or None
    return payload


def check_migration(http: httpx.Client) -> bool:
    ok = True
    for table in TABLES:
        response = get_with_retry(http, table, {"select": "provenance", "limit": 1})
        if response.status_code >= 400:
            print(f"  {table}: provenance column unavailable ({response.status_code})")
            ok = False
        else:
            print(f"  {table}: provenance column ready")
    return ok


def backup_table(http: httpx.Client, table: str, target: Path) -> int:
    response = get_with_retry(http, table, {"select": "*"})
    response.raise_for_status()
    rows = response.json()
    target.write_text(json.dumps(rows, indent=2), encoding="utf-8")
    return len(rows)


def delete_all(http: httpx.Client, table: str) -> None:
    response = http.delete(f"/{table}", params={"id": "not.is.null"})
    if response.status_code >= 300:
        raise RuntimeError(f"delete {table} failed: {response.status_code} {response.text[:300]}")


def insert_rows(env: dict[str, str], table: str, rows: list[dict], batch_size: int) -> None:
    """Insert rows idempotently; retries are safe because conflicts on id are ignored."""
    url = env["SUPABASE_URL"].rstrip("/") + f"/rest/v1/{table}?on_conflict=id"
    headers = {
        "apikey": env["SUPABASE_SERVICE_ROLE_KEY"],
        "Authorization": "Bearer " + env["SUPABASE_SERVICE_ROLE_KEY"],
        "Prefer": "resolution=ignore-duplicates,return=minimal",
    }
    for start in range(0, len(rows), batch_size):
        batch = rows[start : start + batch_size]
        for attempt in range(10):
            try:
                with httpx.Client(timeout=httpx.Timeout(180, connect=8), trust_env=False) as http:
                    response = http.post(url, headers=headers, json=batch)
                if response.status_code < 300:
                    break
                if response.status_code in {409, 429, 500, 502, 503, 504}:
                    time.sleep(min(2**attempt, 15))
                    continue
                raise RuntimeError(
                    f"insert {table} rows {start}-{start + len(batch)} failed: "
                    f"{response.status_code} {response.text[:500]}"
                )
            except httpx.TransportError as exc:
                pin_reachable_address(env, quiet=True)
                if attempt == 9:
                    raise
                wait = min(2**attempt, 15)
                print(f"  {table}: {type(exc).__name__}, retry {attempt + 1} in {wait}s")
                time.sleep(wait)
        else:
            raise RuntimeError(
                f"insert {table} rows {start}-{start + len(batch)} exhausted retries"
            )
        if start % (batch_size * 10) == 0:
            print(f"  {table}: {min(start + batch_size, len(rows))}/{len(rows)}")


def existing_ids(http: httpx.Client, table: str) -> set[str]:
    ids: set[str] = set()
    offset = 0
    while True:
        response = get_with_retry(
            http,
            table,
            {"select": "id", "order": "id.asc", "limit": 1000, "offset": offset},
        )
        response.raise_for_status()
        batch = response.json()
        ids.update(row["id"] for row in batch)
        if len(batch) < 1000:
            break
        offset += 1000
    return ids


def live_count(http: httpx.Client, table: str) -> int:
    response = get_with_retry(
        http,
        table,
        {"select": "id", "limit": 1},
        headers={"Prefer": "count=exact"},
    )
    response.raise_for_status()
    content_range = response.headers.get("content-range", "")
    return int(content_range.rsplit("/", 1)[-1]) if "/" in content_range else -1


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="write to Supabase")
    parser.add_argument("--resume", action="store_true", help="top up existing tables without clearing")
    parser.add_argument("--batch-size", type=int, default=500)
    parser.add_argument("--skip-backup", action="store_true")
    args = parser.parse_args()

    payloads = {
        table: [to_payload(table, row) for row in read_csv(table)]
        for table in TABLES
    }
    for table, rows in payloads.items():
        print(f"{table}: {len(rows)} rows")

    if not args.apply:
        print("dry run only; pass --apply to back up and load")
        return 0

    env = load_env()
    print("probing Supabase addresses")
    pin_reachable_address(env)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup_dir = BACKUP_ROOT / f"live_{stamp}"
    backup_dir.mkdir(parents=True, exist_ok=True)

    with client(env) as http:
        print("checking provenance migration")
        if not check_migration(http):
            print("apply supabase/migrations/20261129_app_dataset_provenance.sql first")
            return 2

        if not args.resume:
            if not args.skip_backup:
                print(f"backing up live tables to {backup_dir}")
                for table in TABLES:
                    count = backup_table(http, table, backup_dir / f"{table}.json")
                    print(f"  {table}: {count} rows backed up")

            print("replacing rows")
            for table in ["variety_region_matches", "crop_varieties", "climate_regions", "seed_banks"]:
                delete_all(http, table)
                print(f"  {table}: cleared")

        for table in TABLES:
            expected = len(payloads[table])
            present = live_count(http, table)
            if args.resume and present == expected:
                print(f"{table}: already complete ({present}/{expected})")
                continue
            rows = payloads[table]
            if args.resume and present:
                print(f"{table}: resuming, {present} live rows")
                have = existing_ids(http, table)
                rows = [row for row in rows if row["id"] not in have]
                print(f"  {table}: {len(rows)} rows remaining")
            insert_rows(env, table, rows, args.batch_size)

        print("verifying row counts")
        for table in TABLES:
            actual = live_count(http, table)
            expected = len(payloads[table])
            print(f"  {table}: {actual}/{expected}")
            if actual != expected:
                raise RuntimeError(f"{table} count mismatch: {actual} != {expected}")

    print("load complete")
    return 0


if __name__ == "__main__":
    sys.exit(main())