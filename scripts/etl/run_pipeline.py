from __future__ import annotations

import contextlib
import csv
import hashlib
import io
import logging
import json
import os
import re
import shutil
import subprocess
import tempfile
import unicodedata
import uuid
import warnings
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import geopandas as gpd
import pandas as pd
import xlrd
from rapidfuzz import fuzz, process


ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw"
INTERIM = ROOT / "data" / "interim"
CANONICAL = ROOT / "data" / "canonical"
REPORTS = ROOT / "reports"

EXPECTED_FILES = [
    "Crop_recommendation.csv",
    "DATA_DICTIONARY (1).csv",
    "datafile.xls",
    "datafile (1).xls",
    "datafile (2).xls",
    "district wise rainfall normal.csv",
    "india_rainfall_crop_yield_2014_2024.csv",
    "rainfall in india 1901-2015.csv",
    "gis/output.shp",
    "gis/output.dbf",
    "gis/output.shx",
    "gis/output.prj",
    "gis/output.cpg",
]
XLS_FILES = ["datafile.xls", "datafile (1).xls", "datafile (2).xls"]
EARLIER_XLS_ROWS = {
    "datafile.xls": 2480,
    "datafile (1).xls": 7956,
    "datafile (2).xls": 8680,
}
EXPECTED_RAW_HASHES = {
    "Crop_recommendation.csv": "54a5a6e5408668e668667efc50de2fc867c1b875e0431b4f54dd331b0a109a4e",
    "DATA_DICTIONARY (1).csv": "7f9c6ace853f0db0a6905a53627b0562542a58d4270158e0583ce3b74c767757",
    "datafile.xls": "b8db6a7c14739158c8cb287e452494257618efe278fca985e1f403a68a42366f",
    "datafile (1).xls": "872dabc8a378c89df0a60a9ebbfbc39e7c6c21c6e142c491263cc1317ee032e9",
    "datafile (2).xls": "5de04cec773ed90b46175bc7183ef2b4ca5773bd1a80ffe2469bc11ca8ad09d8",
    "district wise rainfall normal.csv": "4e48318212980786c60a727b1b69f07d6844391040ea376e6a7ed8de5933b484",
    "india_rainfall_crop_yield_2014_2024.csv": "1cf5509377852ffcf3a9730987f20d1b4c8240123ff2f100155cd0d87219302f",
    "rainfall in india 1901-2015.csv": "635c98a69f07e6ab028414d2411a1e3b4c9ac4b7a5ee4748701a32297d939de7",
    "gis/output.dbf": "bf33bd60790c7fb2a1785bdc32f92fa06fe9478b7560eabf001fd1f459b670a0",
    "gis/output.shx": "6e8eb5d5768fcd1970de5b25769ec56e1efc87209394b970e2b150b327369dc3",
    "gis/output.prj": "98aaf3d1c0ecadf1a424a4536de261c3daf4e373697cb86c40c43b989daf52eb",
    "gis/output.cpg": "3ad3031f5503a4404af825262ee8232cc04d4ea6683d42c5dd0a2f2a27ac9824",
}
UUID_NAMESPACE = uuid.UUID("3a88d5a5-9d0d-5c0c-8cb6-268e948998f1")
MONTH_COLUMNS = {
    "JAN",
    "FEB",
    "MAR",
    "APR",
    "MAY",
    "JUN",
    "JUL",
    "AUG",
    "SEP",
    "OCT",
    "NOV",
    "DEC",
}
PROPOSED_CROP_ALIASES = [
    ("paddy", "rice"),
    ("jowar", "sorghum"),
    ("ragi", "finger millet"),
    ("bajra", "pearl millet"),
]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def stable_uuid(kind: str, value: str) -> str:
    return str(uuid.uuid5(UUID_NAMESPACE, f"{kind}|{value}"))


def json_text(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, default=str)


def write_csv(frame: pd.DataFrame, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(path, index=False, lineterminator="\n")


def normalize_name(value: Any) -> str:
    if value is None or pd.isna(value):
        return ""
    text = unicodedata.normalize("NFKC", str(value)).casefold().replace("&", " and ")
    text = unicodedata.normalize("NFKD", text)
    text = "".join(char for char in text if not unicodedata.combining(char))
    chars = [char if char.isalnum() else " " for char in text]
    return " ".join("".join(chars).split())


def log_step(
    log: list[dict[str, Any]],
    step: str,
    source: str,
    input_rows: int,
    output_rows: int,
    rejected_rows: int = 0,
    note: str = "",
) -> None:
    log.append(
        {
            "step": step,
            "source": source,
            "input_rows": int(input_rows),
            "output_rows": int(output_rows),
            "rows_rejected": int(rejected_rows),
            "note": note,
        }
    )


def verify_raw_hashes() -> tuple[dict[str, str], pd.DataFrame]:
    records: list[dict[str, str]] = []
    actual: dict[str, str] = {}
    discovered = {
        path.relative_to(RAW).as_posix(): path
        for path in RAW.rglob("*")
        if path.is_file()
    }
    for relative in EXPECTED_FILES:
        path = RAW / Path(relative)
        exists = path.is_file()
        digest = sha256(path) if exists else ""
        if exists:
            actual[relative] = digest
        expected = EXPECTED_RAW_HASHES.get(relative, "")
        records.append(
            {
                "source": relative,
                "exists": str(exists).lower(),
                "sha256": digest,
                "baseline_sha256": expected,
                "matches_previous_ingestion": str(
                    exists and (not expected or digest == expected)
                ).lower(),
            }
        )
    for relative, path in sorted(discovered.items()):
        if relative not in EXPECTED_FILES:
            actual[relative] = sha256(path)
            records.append(
                {
                    "source": relative,
                    "exists": "true",
                    "sha256": actual[relative],
                    "baseline_sha256": "",
                    "matches_previous_ingestion": "not_in_baseline",
                }
            )
    mismatches = [
        row
        for row in records
        if row["baseline_sha256"]
        and row["exists"] == "true"
        and row["sha256"] != row["baseline_sha256"]
    ]
    if mismatches:
        raise RuntimeError(
            "Raw source hash changed: "
            + ", ".join(row["source"] for row in mismatches)
        )
    absent_expected = [
        row["source"]
        for row in records
        if row["source"] in EXPECTED_FILES and row["exists"] != "true"
    ]
    unexpected_absent = [
        source for source in absent_expected if source != "gis/output.shp"
    ]
    if unexpected_absent:
        raise RuntimeError(
            "Unexpected missing raw source files: " + ", ".join(unexpected_absent)
        )
    return actual, pd.DataFrame(records)


def true_file_format(data: bytes, suffix: str) -> str:
    if data.startswith(bytes.fromhex("D0CF11E0A1B11AE1")):
        return "OLE Compound File; xlrd identifies a BIFF .xls workbook (not HTML or SpreadsheetML)"
    stripped = data.lstrip()
    lowered = stripped[:256].lower()
    if lowered.startswith((b"<!doctype html", b"<html", b"<table")):
        return "HTML"
    if lowered.startswith(b"<?xml") and b"spreadsheetml" in lowered:
        return "SpreadsheetML XML"
    if data.startswith(b"PK\x03\x04"):
        return "ZIP/OOXML container (likely XLSX)"
    if suffix.lower() == ".xls":
        return "Unknown binary format"
    return "Unknown"


def frame_from_xlrd(path: Path, tolerant: bool) -> tuple[pd.DataFrame, str]:
    raw_bytes = path.read_bytes()
    output = io.StringIO()
    previous_logging_disable = logging.root.manager.disable
    try:
        logging.disable(logging.CRITICAL)
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
            workbook = xlrd.open_workbook(
                file_contents=raw_bytes,
                on_demand=True,
                ignore_workbook_corruption=tolerant,
            )
            sheet = workbook.sheet_by_index(0)
            sheet_name = sheet.name
            if sheet.nrows == 0:
                workbook.release_resources()
                return pd.DataFrame(), sheet_name
            headers = [str(value) for value in sheet.row_values(0)]
            rows: list[list[Any]] = []
            for row_index in range(1, sheet.nrows):
                row: list[Any] = []
                for cell in sheet.row(row_index):
                    if cell.ctype == xlrd.XL_CELL_DATE:
                        row.append(
                            xlrd.xldate_as_datetime(
                                cell.value, workbook.datemode
                            ).isoformat()
                        )
                    elif cell.ctype in (xlrd.XL_CELL_EMPTY, xlrd.XL_CELL_BLANK):
                        row.append(None)
                    elif cell.ctype == xlrd.XL_CELL_ERROR:
                        row.append(
                            xlrd.error_text_from_code.get(cell.value, str(cell.value))
                        )
                    else:
                        row.append(cell.value)
                rows.append(row)
            workbook.release_resources()
    finally:
        logging.disable(previous_logging_disable)
    return pd.DataFrame(rows, columns=headers), sheet_name


def libreoffice_path() -> str | None:
    for name in ("soffice", "soffice.exe", "libreoffice", "libreoffice.exe"):
        candidate = shutil.which(name)
        if candidate:
            return candidate
    windows_paths = [
        Path(os.environ.get("ProgramFiles", "C:/Program Files"))
        / "LibreOffice"
        / "program"
        / "soffice.exe",
        Path(os.environ.get("ProgramFiles(x86)", "C:/Program Files (x86)"))
        / "LibreOffice"
        / "program"
        / "soffice.exe",
    ]
    return next((str(path) for path in windows_paths if path.is_file()), None)


def try_libreoffice(path: Path, executable: str) -> tuple[pd.DataFrame | None, str]:
    with tempfile.TemporaryDirectory(prefix=".lo-", dir=INTERIM) as tmp:
        temp_path = Path(tmp)
        command = [
            executable,
            "--headless",
            "--convert-to",
            "xlsx",
            "--outdir",
            str(temp_path),
            str(path),
        ]
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            timeout=90,
            check=False,
        )
        converted = temp_path / f"{path.stem}.xlsx"
        if result.returncode == 0 and converted.is_file():
            return pd.read_excel(converted, sheet_name=0), "LibreOffice converted to XLSX"
        xlsx_error = (result.stderr or result.stdout or "conversion produced no XLSX").strip()
        command = [
            executable,
            "--headless",
            "--convert-to",
            "csv",
            "--outdir",
            str(temp_path),
            str(path),
        ]
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            timeout=90,
            check=False,
        )
        converted_csv = temp_path / f"{path.stem}.csv"
        if result.returncode == 0 and converted_csv.is_file():
            return pd.read_csv(converted_csv), "LibreOffice converted to CSV"
        csv_error = (result.stderr or result.stdout or "conversion produced no CSV").strip()
        return None, f"XLSX conversion failed: {xlsx_error}; CSV conversion failed: {csv_error}"


def recover_xls(path: Path) -> tuple[pd.DataFrame, dict[str, Any]]:
    raw_bytes = path.read_bytes()
    attempts: list[str] = []
    frame: pd.DataFrame | None = None
    sheet_name = ""
    method = ""
    format_description = true_file_format(raw_bytes, path.suffix)

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            tables = pd.read_html(io.BytesIO(raw_bytes))
        if tables:
            frame = max(tables, key=lambda table: (len(table), len(table.columns)))
            method = "pandas.read_html"
            attempts.append(f"pandas.read_html succeeded ({len(tables)} table(s))")
        else:
            attempts.append("pandas.read_html returned no tables")
    except Exception as error:
        attempts.append(f"pandas.read_html failed: {type(error).__name__}: {str(error)[:200]}")

    if frame is None:
        executable = libreoffice_path()
        if executable is None:
            attempts.append("LibreOffice unavailable (soffice/libreoffice not found)")
        else:
            try:
                frame, conversion_note = try_libreoffice(path, executable)
                attempts.append(conversion_note)
                if frame is not None:
                    method = "LibreOffice headless conversion"
            except Exception as error:
                attempts.append(
                    f"LibreOffice conversion failed: {type(error).__name__}: {str(error)[:200]}"
                )

    strict_error = ""
    if frame is None:
        try:
            frame, sheet_name = frame_from_xlrd(path, tolerant=False)
            method = "xlrd strict BIFF read"
            attempts.append("xlrd strict BIFF read succeeded")
        except Exception as error:
            strict_error = f"{type(error).__name__}: {str(error)[:200]}"
            attempts.append(f"xlrd strict read failed: {strict_error}")

    if frame is None:
        try:
            frame, sheet_name = frame_from_xlrd(path, tolerant=True)
            method = "xlrd tolerant BIFF read"
            attempts.append("xlrd tolerant BIFF read succeeded")
        except Exception as error:
            raise RuntimeError(
                f"Unable to recover {path.name}: {type(error).__name__}: {error}"
            ) from error

    output_name = re.sub(r"[^a-z0-9]+", "_", path.stem.lower()).strip("_")
    output_path = INTERIM / f"recovered_{output_name}.csv"
    frame.to_csv(output_path, index=False, lineterminator="\n")
    earlier_rows = EARLIER_XLS_ROWS[path.name]
    row_delta = len(frame) - earlier_rows
    report = {
        "source": path.name,
        "raw_sha256": hashlib.sha256(raw_bytes).hexdigest(),
        "header_signature_hex": raw_bytes[:8].hex(),
        "detected_format": format_description,
        "sheet_name": sheet_name,
        "method": method,
        "methods_tried": json_text(attempts),
        "strict_xlrd_error": strict_error,
        "earlier_row_count": earlier_rows,
        "recovered_row_count": len(frame),
        "row_count_delta_vs_earlier": row_delta,
        "rows_lost_vs_earlier": max(0, -row_delta),
        "rows_added_vs_earlier": max(0, row_delta),
        "earlier_column_count": 7,
        "recovered_column_count": len(frame.columns),
        "output_path": output_path.relative_to(ROOT).as_posix(),
        "loss_note": (
            "No row-count difference from the earlier tolerant read; CSV extraction does not preserve workbook formatting/formula definitions, and corrupt-stream completeness remains unverified."
            if row_delta == 0 and len(frame.columns) == 7
            else "Row/column difference requires review; source bytes were not changed."
        ),
    }
    return frame, report


def date_period(series: pd.Series) -> tuple[str, str, int]:
    non_null = series.dropna()
    parsed = pd.to_datetime(non_null, errors="coerce", format="mixed")
    valid = parsed.dropna()
    invalid_count = int((~parsed.notna()).sum())
    if valid.empty:
        numeric = pd.to_numeric(non_null, errors="coerce").dropna()
        if not numeric.empty:
            return str(numeric.min()), str(numeric.max()), 0
        return "", "", invalid_count
    return valid.min().date().isoformat(), valid.max().date().isoformat(), invalid_count


def profile_frame(source: str, frame: pd.DataFrame) -> list[dict[str, Any]]:
    profile: list[dict[str, Any]] = []
    rows = len(frame)
    for column in frame.columns:
        series = frame[column]
        null_count = int(series.isna().sum())
        non_null = series.dropna()
        numeric = pd.to_numeric(non_null, errors="coerce")
        numeric_field = not non_null.empty and bool(numeric.notna().all())
        categorical = (
            pd.api.types.is_object_dtype(series.dtype)
            or pd.api.types.is_string_dtype(series.dtype)
            or isinstance(series.dtype, pd.CategoricalDtype)
        )
        unique_values: list[Any] = []
        if categorical and non_null.nunique(dropna=True) <= 1000:
            unique_values = non_null.drop_duplicates().tolist()
        date_min = date_max = ""
        invalid_dates = 0
        if "date" in str(column).casefold():
            date_min, date_max, invalid_dates = date_period(series)
        elif "year" in str(column).casefold():
            years = pd.to_numeric(non_null, errors="coerce").dropna()
            if not years.empty:
                date_min, date_max = str(years.min()), str(years.max())
        profile.append(
            {
                "source": source,
                "rows": rows,
                "columns": len(frame.columns),
                "column": str(column),
                "data_type": str(series.dtype),
                "null_count": null_count,
                "null_percent": round(null_count / rows * 100, 6) if rows else 0,
                "unique_non_null": int(non_null.nunique(dropna=True)),
                "categorical_unique_values": json_text(unique_values),
                "numeric_min": numeric.min() if numeric_field else "",
                "numeric_max": numeric.max() if numeric_field else "",
                "date_min": date_min,
                "date_max": date_max,
                "invalid_date_count": invalid_dates,
            }
        )
    return profile


def read_sources(
    recovery_frames: dict[str, pd.DataFrame],
) -> dict[str, pd.DataFrame]:
    frames: dict[str, pd.DataFrame] = {}
    csv_names = [
        "Crop_recommendation.csv",
        "DATA_DICTIONARY (1).csv",
        "district wise rainfall normal.csv",
        "india_rainfall_crop_yield_2014_2024.csv",
        "rainfall in india 1901-2015.csv",
    ]
    for name in csv_names:
        path = RAW / name
        if path.is_file():
            frames[name] = pd.read_csv(path, low_memory=False)
    frames.update(recovery_frames)
    dbf_path = RAW / "gis" / "output.dbf"
    if dbf_path.is_file():
        dbf_frame = gpd.read_file(dbf_path)
        frames["output.dbf"] = pd.DataFrame(dbf_frame)
    return frames


def profile_sources(
    frames: dict[str, pd.DataFrame], log: list[dict[str, Any]]
) -> pd.DataFrame:
    rows: list[dict[str, Any]] = []
    total_input = 0
    for source, frame in sorted(frames.items()):
        rows.extend(profile_frame(source, frame))
        total_input += len(frame)
    result = pd.DataFrame(rows)
    write_csv(result, REPORTS / "source_profile.csv")
    xls_profile = result[result["source"].isin(XLS_FILES)].copy()
    xls_profile["spatial_grain"] = "district (from State Name and DistrictName fields)"
    xls_profile["time_grain"] = "Date field; cadence undocumented"
    xls_profile["period_covered"] = xls_profile["source"].map(
        {
            name: "2020-01-01 to 2020-09-23"
            for name in XLS_FILES
        }
    )
    xls_profile["row_representation"] = (
        "One source row per named state/district/date with four soil-moisture fields labelled at 15 cm; measurement definitions and units are undocumented."
    )
    write_csv(xls_profile, REPORTS / "xls_profile.csv")
    log_step(
        log,
        "profile_sources",
        "all readable tabular inputs",
        total_input,
        len(result),
        0,
        "Input rows are profiled into one output row per source field; no data rows removed.",
    )
    return result


def source_grain_report(
    frames: dict[str, pd.DataFrame],
    recovery_reports: list[dict[str, Any]],
    log: list[dict[str, Any]],
) -> pd.DataFrame:
    recovery_by_source = {item["source"]: item for item in recovery_reports}
    definitions = {
        "Crop_recommendation.csv": (
            "unknown",
            "none stated",
            "none stated",
            "A feature vector and one recommendation label; geography and sample time are not supplied.",
            "unknown",
            "reference only",
        ),
        "DATA_DICTIONARY (1).csv": (
            "unknown (dictionary references district fields)",
            "not an observation dataset",
            "not established for referenced data",
            "One row describes a field in a separate, apparently derived district/year/season feature dataset.",
            "not_applicable",
            "metadata only; do not treat as source observations",
        ),
        "district wise rainfall normal.csv": (
            "district",
            "monthly climatological normal plus seasonal/annual aggregates",
            "reference period not stated",
            "One row per state/district with twelve month fields and precomputed aggregates.",
            "no",
            "district-level candidate; unit and normal period unresolved",
        ),
        "india_rainfall_crop_yield_2014_2024.csv": (
            "district",
            "year and season",
            "2014-2024",
            "One record per source Record_ID with state, district, year, season, crop and farm metrics.",
            "no",
            "district-level source; repeated candidate keys require review",
        ),
        "rainfall in india 1901-2015.csv": (
            "meteorological subdivision",
            "annual rows containing monthly, seasonal and annual totals",
            "1901-2015",
            "One record per meteorological subdivision/year, not a district observation.",
            "yes",
            "context-only; do not distribute subdivision values to districts",
        ),
        "output.dbf": (
            "district attributes",
            "not an observation time series",
            "boundary vintage unknown",
            "One district attribute record with state/district codes, names and demographic/area fields; geometry is absent.",
            "no",
            "candidate geography reference only; code definitions and vintage unresolved",
        ),
        "gis/output.shp": (
            "unknown",
            "not applicable",
            "unknown",
            "Shapefile geometry source is missing.",
            "unknown",
            "blocked; missing component",
        ),
        "gis/output.shx": (
            "GIS index component",
            "not applicable",
            "unknown",
            "Index sidecar; cannot establish features without output.shp.",
            "unknown",
            "bundle component only",
        ),
        "gis/output.prj": (
            "GIS CRS metadata",
            "not applicable",
            "unknown",
            "Projection text declares WGS 84 geographic coordinates; geometry alignment cannot be checked.",
            "unknown",
            "metadata only; cannot validate without output.shp",
        ),
        "gis/output.cpg": (
            "GIS encoding metadata",
            "not applicable",
            "unknown",
            "Character encoding sidecar reports UTF-8.",
            "unknown",
            "bundle component only",
        ),
        "gis/output.dbf": (
            "district attributes",
            "not an observation time series",
            "boundary vintage unknown",
            "Attribute table only; geometry is absent.",
            "no",
            "candidate geography reference only",
        ),
    }
    for name in XLS_FILES:
        frame = frames.get(name, pd.DataFrame())
        period_start, period_end, _ = date_period(frame["Date"]) if "Date" in frame else ("", "", 0)
        definitions[name] = (
            "district",
            "Date field; cadence undocumented",
            f"{period_start} to {period_end}" if period_start else "unknown",
            "One source row per state/district/date with four 15 cm soil-moisture attributes; units/methodology unresolved.",
            "no",
            "district candidate; workbook corruption handled by logged recovery",
        )

    source_rows = []
    for source in EXPECTED_FILES:
        grain, time_unit, period, row_representation, coarse, handling = definitions.get(
            source,
            (
                "unknown",
                "unknown",
                "unknown",
                "No verified observation grain.",
                "unknown",
                "source profile needed",
            ),
        )
        source_rows.append(
            {
                "source": source,
                "spatial_unit": grain,
                "time_unit": time_unit,
                "period_covered": period,
                "coarser_than_district": coarse,
                "handling": handling,
                "row_representation": row_representation,
                "recovery_method": recovery_by_source.get(source, {}).get("method", ""),
            }
        )
    result = pd.DataFrame(source_rows)
    write_csv(result, REPORTS / "source_grain.csv")
    log_step(
        log,
        "source_grain",
        "all 13 expected input files",
        len(EXPECTED_FILES),
        len(result),
        0,
        "Coarser-than-district meteorological subdivision series is context-only.",
    )
    return result


def dbf_reference() -> tuple[pd.DataFrame, str]:
    path = RAW / "gis" / "output.dbf"
    if not path.is_file():
        return pd.DataFrame(), ""
    frame = pd.DataFrame(gpd.read_file(path))
    prj_path = RAW / "gis" / "output.prj"
    prj_text = (
        prj_path.read_text(encoding="utf-8", errors="replace").strip()
        if prj_path.is_file()
        else ""
    )
    return frame, prj_text


def build_geo_crosswalk(
    frames: dict[str, pd.DataFrame],
    log: list[dict[str, Any]],
) -> tuple[pd.DataFrame, pd.DataFrame]:
    dbf, _ = dbf_reference()
    if dbf.empty:
        raise RuntimeError("output.dbf is required as the provisional geography reference.")

    dbf_rows = []
    for _, row in dbf.iterrows():
        dbf_rows.append(
            {
                "state": str(row["statename"]),
                "district": str(row["distname"]),
                "code": str(row.get("distcode", "")),
            }
        )
    reference_pairs: dict[tuple[str, str], list[dict[str, str]]] = defaultdict(list)
    states: dict[str, set[str]] = defaultdict(set)
    state_displays: dict[str, set[str]] = defaultdict(set)
    for row in dbf_rows:
        state_norm = normalize_name(row["state"])
        district_norm = normalize_name(row["district"])
        reference_pairs[(state_norm, district_norm)].append(row)
        states[state_norm].add(district_norm)
        state_displays[state_norm].add(row["state"])
    display_state = {
        key: sorted(values, key=lambda value: (normalize_name(value), value))[0]
        for key, values in state_displays.items()
    }
    district_display: dict[tuple[str, str], str] = {}
    for pair, rows in reference_pairs.items():
        district_display[pair] = sorted(
            {row["district"] for row in rows},
            key=lambda value: (normalize_name(value), value),
        )[0]
    fuzzy_state_choices = sorted(
        display_state.values(), key=lambda value: (normalize_name(value), value)
    )

    location_sources: dict[str, tuple[str, str]] = {
        "district wise rainfall normal.csv": ("STATE_UT_NAME", "DISTRICT"),
        "india_rainfall_crop_yield_2014_2024.csv": ("State", "District"),
    }
    for name in XLS_FILES:
        location_sources[name] = ("State Name", "DistrictName")

    records: list[dict[str, Any]] = []
    source_pair_inputs: dict[str, list[dict[str, Any]]] = {}
    input_location_rows = 0

    dbf_groups = Counter(
        (row["state"], row["district"]) for row in dbf_rows
    )
    for (state_raw, district_raw), count in sorted(dbf_groups.items()):
        state_norm, district_norm = normalize_name(state_raw), normalize_name(district_raw)
        pair = (state_norm, district_norm)
        method = "exact"
        score = 100.0
        if (state_raw, district_raw) != (
            display_state.get(state_norm, ""),
            district_display.get(pair, ""),
        ):
            method = "normalized"
        records.append(
            {
                "source": "output.dbf",
                "source_name_raw": f"{state_raw} | {district_raw}",
                "source_name_normalized": f"{state_norm} | {district_norm}",
                "canonical_state": display_state.get(state_norm, ""),
                "canonical_district": district_display.get(pair, ""),
                "official_code": "",
                "match_method": method,
                "match_score": score,
                "status": "accepted",
                "source_record_count": count,
                "source_state_raw": state_raw,
                "source_district_raw": district_raw,
                "boundary_vintage": "unknown",
                "notes": "Self-reference to DBF attribute names only; distcode is not verified as LGD and geometry is missing.",
            }
        )
    source_pair_inputs["output.dbf"] = [
        {
            "state": row["state"],
            "district": row["district"],
            "count": count,
        }
        for (state, district), count in sorted(dbf_groups.items())
        for row in [{"state": state, "district": district}]
    ]
    input_location_rows += len(dbf)

    for source, (state_column, district_column) in location_sources.items():
        frame = frames.get(source)
        if frame is None:
            continue
        grouped: dict[tuple[str, str], dict[str, Any]] = {}
        for state_value, district_value in zip(
            frame[state_column], frame[district_column]
        ):
            state_raw = "" if pd.isna(state_value) else str(state_value)
            district_raw = "" if pd.isna(district_value) else str(district_value)
            key = (state_raw, district_raw)
            if key not in grouped:
                grouped[key] = {"count": 0}
            grouped[key]["count"] += 1
        pair_rows: list[dict[str, Any]] = []
        for (state_raw, district_raw), values in sorted(
            grouped.items(),
            key=lambda item: (
                normalize_name(item[0][0]),
                normalize_name(item[0][1]),
                item[0][0],
                item[0][1],
            ),
        ):
            state_norm = normalize_name(state_raw)
            district_norm = normalize_name(district_raw)
            source_name = f"{state_raw} | {district_raw}"
            normalized_name = f"{state_norm} | {district_norm}"
            exact_ref = reference_pairs.get((state_norm, district_norm), [])
            method = "unmatched"
            status = "unmatched"
            score = 0.0
            canonical_state = ""
            canonical_district = ""
            notes = ""
            if exact_ref:
                canonical_state = display_state[state_norm]
                canonical_district = district_display[(state_norm, district_norm)]
                raw_exact = any(
                    state_raw == candidate["state"]
                    and district_raw == candidate["district"]
                    for candidate in exact_ref
                )
                method = "exact" if raw_exact else "normalized"
                score = 100.0
                if len(exact_ref) == 1:
                    status = "accepted"
                    notes = "Accepted against normalized DBF names only; DBF code is not verified as LGD."
                else:
                    status = "needs_review"
                    notes = "Multiple DBF rows share this normalized name; no code-based disambiguation is approved."
            elif state_norm in states:
                choices = sorted(
                    {
                        row["district"]
                        for candidate_pair, rows in reference_pairs.items()
                        if candidate_pair[0] == state_norm
                        for row in rows
                    },
                    key=lambda value: (normalize_name(value), value),
                )
                candidate = process.extractOne(
                    district_raw or " ",
                    choices,
                    scorer=fuzz.WRatio,
                    processor=normalize_name,
                    score_cutoff=0,
                )
                if candidate:
                    candidate_name, score, _ = candidate
                    canonical_state = display_state[state_norm]
                    canonical_district = candidate_name
                    method = "fuzzy"
                    status = "needs_review"
                    notes = "RapidFuzz suggestion restricted to normalized same-state DBF districts; human confirmation required."
                else:
                    notes = "No district candidates exist in the normalized source state."
            else:
                candidate = process.extractOne(
                    state_raw or " ",
                    fuzzy_state_choices,
                    scorer=fuzz.WRatio,
                    processor=normalize_name,
                    score_cutoff=0,
                )
                if candidate:
                    candidate_state, score, _ = candidate
                    canonical_state = candidate_state
                    method = "fuzzy"
                    status = "needs_review"
                    notes = "State-name suggestion only; district fuzzy matching is withheld until the state is verified."
                else:
                    notes = "No source state or district code crosswalk is available."
            record = {
                "source": source,
                "source_name_raw": source_name,
                "source_name_normalized": normalized_name,
                "canonical_state": canonical_state,
                "canonical_district": canonical_district,
                "official_code": "",
                "match_method": method,
                "match_score": round(float(score), 2),
                "status": status,
                "source_record_count": int(values["count"]),
                "source_state_raw": state_raw,
                "source_district_raw": district_raw,
                "boundary_vintage": "unknown",
                "notes": notes,
            }
            records.append(record)
            pair_rows.append(record)
        source_pair_inputs[source] = pair_rows
        input_location_rows += len(frame)

    historical = frames.get("rainfall in india 1901-2015.csv")
    if historical is not None and "SUBDIVISION" in historical:
        subdivision_counts = historical["SUBDIVISION"].fillna("").astype(str).value_counts()
        for subdivision, count in sorted(subdivision_counts.items(), key=lambda item: normalize_name(item[0])):
            records.append(
                {
                    "source": "rainfall in india 1901-2015.csv",
                    "source_name_raw": subdivision,
                    "source_name_normalized": normalize_name(subdivision),
                    "canonical_state": "",
                    "canonical_district": "",
                    "official_code": "",
                    "match_method": "unmatched",
                    "match_score": 0.0,
                    "status": "unmatched",
                    "source_record_count": int(count),
                    "source_state_raw": "",
                    "source_district_raw": "",
                    "boundary_vintage": "meteorological subdivision vintage unknown",
                    "notes": "Meteorological subdivision is coarser than district; retained as context-only and not joined to districts.",
                }
            )
        source_pair_inputs["rainfall in india 1901-2015.csv"] = [
            {
                "state": "",
                "district": str(name),
                "count": int(count),
                "coarse": True,
            }
            for name, count in subdivision_counts.items()
        ]
        input_location_rows += len(historical)

    crosswalk = pd.DataFrame(records)
    crosswalk = crosswalk.sort_values(
        ["source", "source_name_normalized", "source_name_raw"],
        kind="stable",
    ).reset_index(drop=True)
    crosswalk = crosswalk[
        [
            "source",
            "source_name_raw",
            "source_name_normalized",
            "canonical_state",
            "canonical_district",
            "official_code",
            "match_method",
            "match_score",
            "status",
            "source_record_count",
            "source_state_raw",
            "source_district_raw",
            "boundary_vintage",
            "notes",
        ]
    ]
    if not crosswalk.empty:
        accepted = crosswalk["status"] == "accepted"
        if not crosswalk.loc[accepted, "match_method"].isin(["exact", "normalized"]).all():
            raise AssertionError("An accepted geography match is not exact/normalized.")
        if crosswalk.loc[accepted, "match_score"].isna().any():
            raise AssertionError("An accepted geography match lacks a score.")
    write_csv(crosswalk, CANONICAL / "geo_crosswalk.csv")

    match_rows: list[dict[str, Any]] = []
    sources_to_report = [
        "output.dbf",
        "district wise rainfall normal.csv",
        "datafile.xls",
        "datafile (1).xls",
        "datafile (2).xls",
        "india_rainfall_crop_yield_2014_2024.csv",
        "rainfall in india 1901-2015.csv",
    ]
    for source in sources_to_report:
        source_rows = crosswalk[crosswalk["source"] == source]
        if source_rows.empty:
            continue
        weights = pd.to_numeric(source_rows["source_record_count"])
        if source == "rainfall in india 1901-2015.csv":
            coarse = True
            before_count = 0
            accepted_count = 0
        else:
            coarse = False
            raw_exact = []
            for _, row in source_rows.iterrows():
                match = any(
                    item["state"] == row["source_state_raw"]
                    and item["district"] == row["source_district_raw"]
                    for item in dbf_rows
                )
                raw_exact.append(match)
            before_count = int(weights[pd.Series(raw_exact, index=weights.index)].sum())
            accepted_count = int(
                weights[source_rows["status"] == "accepted"].sum()
            )
        total_records = int(weights.sum())
        fuzzy_count = int(
            weights[source_rows["status"] == "needs_review"].sum()
        )
        unmatched_count = int(
            weights[source_rows["status"] == "unmatched"].sum()
        )
        unmatched_names = source_rows.loc[
            source_rows["status"] == "unmatched", "source_name_raw"
        ].tolist()
        match_rows.append(
            {
                "source": source,
                "spatial_grain": (
                    "meteorological subdivision (context-only)"
                    if coarse
                    else "district"
                ),
                "source_records": total_records,
                "distinct_names": len(source_rows),
                "exact_raw_matches_before": before_count,
                "before_match_rate_records_pct": round(
                    before_count / total_records * 100, 2
                )
                if total_records
                else 0,
                "accepted_exact_or_normalized_after": accepted_count,
                "after_match_rate_records_pct": round(
                    accepted_count / total_records * 100, 2
                )
                if total_records and not coarse
                else 0,
                "fuzzy_needs_review_records": fuzzy_count,
                "unmatched_records": unmatched_count,
                "unmatched_names": json_text(unmatched_names),
                "notes": (
                    "No downward allocation to districts; contextual series only."
                    if coarse
                    else "Before is byte-for-byte name equality; after accepts exact/normalized matches only. Fuzzy suggestions are excluded."
                ),
            }
        )
    match_report = pd.DataFrame(match_rows)
    write_csv(match_report, REPORTS / "geo_match_report.csv")
    log_step(
        log,
        "district_crosswalk",
        "district name rows in available sources",
        input_location_rows,
        len(crosswalk),
        0,
        "One crosswalk row per distinct source name; source_record_count preserves all grouped observations. No fuzzy matches were accepted.",
    )
    return crosswalk, match_report


def build_crop_outputs(
    frames: dict[str, pd.DataFrame], log: list[dict[str, Any]]
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    source_columns = {
        "india_rainfall_crop_yield_2014_2024.csv": "Crop_Type",
        "Crop_recommendation.csv": "label",
    }
    crop_records: list[dict[str, Any]] = []
    alias_records: list[dict[str, Any]] = []
    by_normalized: dict[str, dict[str, list[str]]] = defaultdict(
        lambda: defaultdict(list)
    )
    for source, column in source_columns.items():
        values = sorted(
            {str(value) for value in frames[source][column].dropna()},
            key=lambda value: (normalize_name(value), value),
        )
        for raw_label in values:
            normalized = normalize_name(raw_label)
            crop_id = stable_uuid("observed-crop", f"{source}|{normalized}")
            crop_records.append(
                {
                    "crop_id": crop_id,
                    "canonical_name": raw_label,
                    "scientific_name": "",
                    "source": source,
                    "record_kind": "source_label_pending_taxonomy",
                    "normalized_label_key": normalized,
                }
            )
            alias_records.append(
                {
                    "alias": raw_label,
                    "crop_id": crop_id,
                    "source": source,
                    "status": "observed",
                    "notes": "Raw source label; source-scoped ID prevents an unapproved cross-dataset merge.",
                }
            )
            by_normalized[normalized][source].append(raw_label)

    for alias, target in PROPOSED_CROP_ALIASES:
        target_norm = normalize_name(target)
        target_id = stable_uuid("proposed-crop-target", target_norm)
        if not any(record["crop_id"] == target_id for record in crop_records):
            crop_records.append(
                {
                    "crop_id": target_id,
                    "canonical_name": target,
                    "scientific_name": "",
                    "source": "user-provided example",
                    "record_kind": "proposed_alias_target_not_approved",
                    "normalized_label_key": target_norm,
                }
            )
        alias_records.append(
            {
                "alias": alias,
                "crop_id": target_id,
                "source": "user-provided example",
                "status": "proposed",
                "notes": f"Proposed mapping to {target}; not accepted pending user approval.",
            }
        )
    crop_table = pd.DataFrame(crop_records).sort_values(
        ["record_kind", "normalized_label_key", "source", "canonical_name"],
        kind="stable",
    )
    alias_table = pd.DataFrame(alias_records).sort_values(
        ["status", "source", "alias"], kind="stable"
    )
    write_csv(crop_table, CANONICAL / "crop.csv")
    write_csv(alias_table, CANONICAL / "crop_alias.csv")

    match_rows = []
    for normalized, source_map in sorted(by_normalized.items()):
        yield_labels = source_map.get(
            "india_rainfall_crop_yield_2014_2024.csv", []
        )
        recommendation_labels = source_map.get("Crop_recommendation.csv", [])
        match_rows.append(
            {
                "normalized_label": normalized,
                "yield_labels": json_text(yield_labels),
                "recommendation_labels": json_text(recommendation_labels),
                "appears_in_yield": bool(yield_labels),
                "appears_in_recommendation": bool(recommendation_labels),
                "exact_normalized_name_in_both": bool(
                    yield_labels and recommendation_labels
                ),
                "cross_source_match_status": (
                    "needs_review"
                    if yield_labels and recommendation_labels
                    else "source_only"
                ),
                "notes": "Exact normalized string overlap is a candidate only; source-specific crop IDs are not merged.",
            }
        )
    crop_match_report = pd.DataFrame(match_rows)
    write_csv(crop_match_report, REPORTS / "crop_match_report.csv")
    input_rows = sum(len(frames[source]) for source in source_columns)
    log_step(
        log,
        "crop_registry_and_aliases",
        "yield and crop recommendation labels",
        input_rows,
        len(crop_table) + len(alias_table),
        0,
        "Aggregated repeated labels to source-scoped crop IDs; exact overlaps remain separate; four user-requested aliases are proposed only.",
    )
    return crop_table, alias_table, crop_match_report


def build_crop_requirement_reference(
    frames: dict[str, pd.DataFrame], log: list[dict[str, Any]]
) -> pd.DataFrame:
    frame = frames["Crop_recommendation.csv"]
    numeric_features = [
        column
        for column in frame.columns
        if column != "label" and pd.api.types.is_numeric_dtype(frame[column])
    ]
    records: list[dict[str, Any]] = []
    for label, group in frame.groupby("label", sort=True, dropna=False):
        for feature in numeric_features:
            values = pd.to_numeric(group[feature], errors="coerce").dropna()
            records.append(
                {
                    "crop_label": str(label),
                    "feature": feature,
                    "n": int(len(values)),
                    "min": values.min(),
                    "p05": values.quantile(0.05),
                    "median": values.median(),
                    "p95": values.quantile(0.95),
                    "max": values.max(),
                    "source_quality": "unvalidated reference",
                    "unit_status": "unknown"
                    if feature.lower() not in ("ph",)
                    else "pH as named; method unverified",
                    "provenance_note": "Dataset origin and collection method are unverified. Preserve this as a reference signal, not scientifically validated suitability ground truth.",
                }
            )
    result = pd.DataFrame(records)
    write_csv(result, CANONICAL / "crop_requirement_reference.csv")
    log_step(
        log,
        "crop_requirement_reference",
        "Crop_recommendation.csv",
        len(frame),
        len(result),
        0,
        f"Aggregated by exact raw label and numeric feature ({len(frame)} input rows -> label/feature quantiles); labels and source values are not rewritten.",
    )
    return result


def meaning_for(source: str, column: str) -> str:
    lower = column.casefold()
    meanings = {
        "N": "Recommendation feature labelled N; analyte/basis undefined.",
        "P": "Recommendation feature labelled P; analyte/basis undefined.",
        "K": "Recommendation feature labelled K; analyte/basis undefined.",
        "temperature": "Recommendation dataset temperature feature.",
        "humidity": "Recommendation dataset humidity feature.",
        "ph": "Recommendation dataset pH feature.",
        "rainfall": "Recommendation dataset rainfall feature.",
        "year": "Source year field; calendar/crop-year semantics may be undefined.",
        "record_id": "Source row identifier.",
        "rainfall_mm": "Rainfall amount; source header states millimetres.",
        "avg_temperature_c": "Average temperature; source header states degrees Celsius.",
        "humidity_percent": "Humidity; source header states percent.",
        "cultivated_area_hectares": "Cultivated area; source header states hectares.",
        "yield_ton_per_hectare": "Yield per hectare; source header says ton, ton convention undefined.",
        "market_price_per_ton": "Market price per ton; currency and ton convention undefined.",
        "farmer_profit_inr": "Profit value; source header states INR, formula/period undefined.",
        "fertilizer_used_kg": "Fertilizer amount; source header says kg, application basis undefined.",
        "pesticide_used_kg": "Pesticide amount; source header says kg, application basis undefined.",
        "objectid": "DBF feature/row identifier.",
        "distarea": "District area field; unit/method undefined.",
        "st_areasha": "Shape area attribute; geometry and unit unavailable for validation.",
        "st_lengths": "Shape length attribute; geometry and unit unavailable for validation.",
        "totalpopul": "Total population count as named.",
        "totalhh": "Total household count as named.",
        "totpopmale": "Male population count as named.",
        "totpopfema": "Female population count as named.",
    }
    if column in meanings:
        return meanings[column]
    if "soilmoisture" in lower or "soil_moisture" in lower:
        return "Soil-moisture metric at 15 cm as named; measurement definition requires source documentation."
    if column in MONTH_COLUMNS or column in {
        "ANNUAL",
        "Jan-Feb",
        "Mar-May",
        "Jun-Sep",
        "Oct-Dec",
    }:
        return "Rainfall field in source table; unit/reference period not supplied."
    if source == "DATA_DICTIONARY (1).csv":
        return "Numeric dictionary statistic, not an observation from the agricultural source files."
    if "population" in lower or lower in ("totalpopul", "totpopmale", "totpopfema"):
        return "Population field as named in the DBF."
    return f"Numeric source field `{column}`; definition not independently documented."


def unit_details(source: str, column: str) -> dict[str, str]:
    lower = column.casefold()
    if source == "DATA_DICTIONARY (1).csv":
        return {
            "unit": "unknown",
            "evidence": "Numeric statistic column in a dictionary for a different dataset; not a measurement field.",
            "confidence": "high that it is metadata; no physical unit applies",
            "question": "Does this dictionary refer to a separate dataset not included here, and should these statistics be excluded from measurement-unit decisions?",
        }
    if lower in ("year", "crop_year"):
        return {
            "unit": "stated",
            "evidence": "Column is explicitly named Year/crop_year.",
            "confidence": "medium",
            "question": "For this source, does the year mean calendar year or agricultural/crop year?",
        }
    stated_headers = {
        "rainfall_mm": ("mm", "Header explicitly states `_mm`; period and aggregation method are absent."),
        "avg_temperature_c": ("degrees C", "Header explicitly states `_C`; averaging window is absent."),
        "humidity_percent": ("percent", "Header explicitly states `percent`; measurement method is absent."),
        "cultivated_area_hectares": ("hectares", "Header explicitly states `hectares`; area definition is absent."),
        "yield_ton_per_hectare": ("ton per hectare (ton convention unspecified)", "Header explicitly states `ton_per_hectare`; metric/short ton convention is not defined."),
        "market_price_per_ton": ("currency per ton (currency unspecified)", "Header explicitly states `per_ton`; currency and ton convention are not defined."),
        "farmer_profit_inr": ("INR", "Header explicitly states `INR`; formula and reporting period are absent."),
        "fertilizer_used_kg": ("kg (application basis unspecified)", "Header explicitly states `_kg`; per-record/per-area basis is not stated."),
        "pesticide_used_kg": ("kg (application basis unspecified)", "Header explicitly states `_kg`; per-record/per-area basis is not stated."),
    }
    if lower in stated_headers:
        unit, evidence = stated_headers[lower]
        return {
            "unit": "stated",
            "evidence": evidence,
            "confidence": "medium for header wording; low for measurement methodology",
            "question": (
                "Please confirm the source-defined observation period, basis, and unit convention before canonical use."
                if lower
                in (
                    "yield_ton_per_hectare",
                    "market_price_per_ton",
                    "fertilizer_used_kg",
                    "pesticide_used_kg",
                )
                else ""
            ),
        }
    if "percentage" in lower:
        return {
            "unit": "stated",
            "evidence": "The field name contains `Percentage`; denominator/definition is not supplied.",
            "confidence": "low",
            "question": "What quantity is the percentage relative to, and what measurement method produced it?",
        }
    if lower == "ph":
        return {
            "unit": "stated",
            "evidence": "Field name is `ph`; pH scale/method is not documented.",
            "confidence": "medium for field meaning; low for method",
            "question": "Which pH measurement protocol and source population produced this value?",
        }
    if lower in ("totalpopul", "totpopmale", "totpopfema", "totalhh"):
        return {
            "unit": "inferred",
            "evidence": "Population/household identifier in the DBF field name; no codebook supplied.",
            "confidence": "low",
            "question": "What reference year, counting definition, and source does this population/household count use?",
        }
    if lower == "objectid":
        return {
            "unit": "unknown",
            "evidence": "Identifier-like numeric DBF field; no field dictionary.",
            "confidence": "low",
            "question": "Is objectid a stable feature identifier, and what is its documented scope?",
        }
    return {
        "unit": "unknown",
        "evidence": "No applicable source dictionary or explicit unit declaration was found.",
        "confidence": "low",
        "question": f"What is the unit/scale, denominator or aggregation period for `{source}` column `{column}`?",
    }


def build_units_registry(
    frames: dict[str, pd.DataFrame], log: list[dict[str, Any]]
) -> tuple[pd.DataFrame, list[dict[str, Any]]]:
    records: list[dict[str, Any]] = []
    decisions: list[dict[str, Any]] = []
    for source, frame in sorted(frames.items()):
        for column in frame.columns:
            if not pd.api.types.is_numeric_dtype(frame[column]):
                continue
            detail = unit_details(source, str(column))
            record = {
                "source": source,
                "column": str(column),
                "meaning": meaning_for(source, str(column)),
                **detail,
            }
            records.append(record)
            if detail["unit"] == "unknown" or detail["question"]:
                decisions.append(
                    {
                        "decision_id": stable_uuid(
                            "unit-decision", f"{source}|{column}"
                        ),
                        "topic": "unit_or_measurement_definition",
                        "affected_source": source,
                        "affected_field": str(column),
                        "question": detail["question"],
                        "options": json_text(
                            [
                                "provide authoritative unit/method citation",
                                "confirm unit and observation basis",
                                "exclude field from canonical output until resolved",
                            ]
                        ),
                        "recommendation": "Do not convert or publish this field as a canonical measurement until the source definition is confirmed.",
                        "status": "needs_user_input",
                    }
                )
    result = pd.DataFrame(records).sort_values(
        ["source", "column"], kind="stable"
    )
    write_csv(result, REPORTS / "units_registry.csv")
    log_step(
        log,
        "units_registry",
        "numeric columns in all available source datasets",
        len(records),
        len(result),
        0,
        "One row per numeric source field; no unit conversions were applied.",
    )
    return result, decisions


def build_yield_duplicates(
    frame: pd.DataFrame, log: list[dict[str, Any]]
) -> tuple[pd.DataFrame, dict[str, Any]]:
    key = ["State", "District", "Crop_Type", "Season", "Year"]
    missing_columns = [column for column in key if column not in frame.columns]
    if missing_columns:
        raise RuntimeError(f"Yield candidate key fields missing: {missing_columns}")
    group_sizes = frame.groupby(key, dropna=False, sort=True).size()
    repeated_keys = group_sizes[group_sizes > 1]
    duplicate_rows: list[dict[str, Any]] = []
    groups_exact = 0
    groups_different = 0
    for values, size in repeated_keys.items():
        values_tuple = values if isinstance(values, tuple) else (values,)
        mask = pd.Series(True, index=frame.index)
        for column, value in zip(key, values_tuple):
            if pd.isna(value):
                mask &= frame[column].isna()
            else:
                mask &= frame[column].eq(value)
        group = frame.loc[mask].copy()
        compared = group.drop(columns=["Record_ID"], errors="ignore")
        varied = [
            column
            for column in compared.columns
            if compared[column].nunique(dropna=False) > 1
        ]
        classification = "exact duplicate" if not varied else "different values"
        if classification == "exact duplicate":
            groups_exact += 1
        else:
            groups_different += 1
        summary = {
            column: group[column].drop_duplicates().astype(str).tolist()[:10]
            for column in varied
        }
        for duplicate_index, (row_index, row) in enumerate(group.iterrows()):
            duplicate_rows.append(
                {
                    "source_row_number": int(row_index) + 2,
                    "source_record_id": row.get("Record_ID", ""),
                    "state_raw": row["State"],
                    "district_raw": row["District"],
                    "crop_raw": row["Crop_Type"],
                    "season_raw": row["Season"],
                    "year_raw": row["Year"],
                    "candidate_key_repeat_count": int(size),
                    "duplicate_excess_row": duplicate_index > 0,
                    "classification": classification,
                    "varying_columns": json_text(varied),
                    "differing_values": json_text(summary),
                    "note": (
                        "Record retained. Record_ID was excluded from value comparison because it is a row identifier."
                        " The candidate key includes season; no row-level unit field is present."
                    ),
                }
            )
    result = pd.DataFrame(duplicate_rows)
    if result.empty:
        result = pd.DataFrame(
            columns=[
                "source_row_number",
                "source_record_id",
                "state_raw",
                "district_raw",
                "crop_raw",
                "season_raw",
                "year_raw",
                "candidate_key_repeat_count",
                "duplicate_excess_row",
                "classification",
                "varying_columns",
                "differing_values",
                "note",
            ]
        )
    write_csv(result, REPORTS / "yield_duplicates.csv")
    stats = {
        "key": key,
        "repeated_key_groups": int(len(repeated_keys)),
        "duplicate_excess_rows": int((group_sizes - 1).clip(lower=0).sum()),
        "rows_in_repeated_groups": len(result),
        "exact_duplicate_groups": groups_exact,
        "different_value_groups": groups_different,
        "unknown_groups": 0,
        "duplicate_excess_rows_logged": int(result["duplicate_excess_row"].sum())
        if not result.empty
        else 0,
    }
    if stats["duplicate_excess_rows"] != stats["duplicate_excess_rows_logged"]:
        raise AssertionError("Yield duplicate audit did not retain every excess row.")
    log_step(
        log,
        "yield_duplicate_audit",
        "india_rainfall_crop_yield_2014_2024.csv",
        len(frame),
        len(result),
        0,
        "Output includes every row belonging to a repeated candidate-key group; source rows are not deleted.",
    )
    return result, stats


def source_grain_values(source: str, frame: pd.DataFrame | None) -> tuple[str, str, str]:
    if source == "Crop_recommendation.csv":
        return "unknown", "none stated", "not stated"
    if source == "DATA_DICTIONARY (1).csv":
        return "unknown; metadata references district fields", "not observations", "not established"
    if source == "district wise rainfall normal.csv":
        return "district", "monthly normals; reference period unknown", "not stated"
    if source == "india_rainfall_crop_yield_2014_2024.csv":
        return "district", "year + season", "2014-2024"
    if source == "rainfall in india 1901-2015.csv":
        return "meteorological subdivision", "annual (monthly columns/aggregates)", "1901-2015"
    if source in XLS_FILES and frame is not None:
        start, end, _ = date_period(frame["Date"])
        return "district", "Date field; cadence undocumented", f"{start} to {end}"
    if source == "output.dbf":
        return "district attributes", "none", "boundary vintage unknown"
    return "unknown", "unknown", "unknown"


def build_units_and_decisions(
    units: pd.DataFrame,
    geo_crosswalk: pd.DataFrame,
    crop_aliases: pd.DataFrame,
    duplicate_stats: dict[str, Any],
    recovery_reports: list[dict[str, Any]],
    frames: dict[str, pd.DataFrame],
) -> pd.DataFrame:
    decisions: list[dict[str, Any]] = []

    def add_decision(
        topic: str,
        source: str,
        subject: str,
        question: str,
        options: list[str],
        recommendation: str,
    ) -> None:
        value = f"{topic}|{source}|{subject}|{question}"
        decisions.append(
            {
                "decision_id": stable_uuid("decision", value),
                "topic": topic,
                "affected_source": source,
                "affected_field_or_name": subject,
                "question": question,
                "options": json_text(options),
                "recommendation": recommendation,
                "status": "needs_user_input",
            }
        )

    for _, row in units.iterrows():
        if row["unit"] == "unknown" or row["question"]:
            add_decision(
                "unit_or_measurement_definition",
                row["source"],
                row["column"],
                row["question"],
                [
                    "provide authoritative definition and units",
                    "confirm the source header is sufficient",
                    "exclude from canonical transformation",
                ],
                "Leave the field unconverted; do not assign canonical units until confirmed.",
            )

    for _, row in geo_crosswalk.iterrows():
        if row["status"] not in ("needs_review", "unmatched"):
            continue
        if row["match_method"] == "fuzzy":
            question = (
                f"Should `{row['source_name_raw']}` be matched to the suggested DBF name "
                f"`{row['canonical_state']} | {row['canonical_district']}` "
                f"(RapidFuzz score {row['match_score']})?"
            )
            options = [
                "approve the proposed name match",
                "reject it and provide the correct official code/name",
                "leave unmatched",
            ]
            recommendation = "Keep as needs_review; do not join until approved against an authoritative code or source."
        else:
            question = (
                f"What is the authoritative state/district crosswalk for `{row['source_name_raw']}`?"
            )
            options = [
                "provide LGD/state/district code",
                "provide an approved name crosswalk",
                "leave unmatched",
            ]
            recommendation = "Do not fuzzy-match across states or push coarse observations to districts."
        add_decision(
            "geographic_match",
            row["source"],
            row["source_name_raw"],
            question,
            options,
            recommendation,
        )

    for source in [
        "district wise rainfall normal.csv",
        "india_rainfall_crop_yield_2014_2024.csv",
        *XLS_FILES,
        "output.dbf",
        "rainfall in india 1901-2015.csv",
    ]:
        add_decision(
            "boundary_vintage",
            source,
            "state/district boundary vintage",
            f"What administrative boundary vintage and official code system apply to `{source}`?",
            [
                "provide source boundary vintage and LGD/Census codebook",
                "provide another authoritative boundary/code reference",
                "keep locations source-scoped and unmatched",
            ],
            "Keep vintage unknown and do not resolve renamed/split districts without a vintage-specific crosswalk.",
        )

    states_present: dict[str, set[str]] = defaultdict(set)
    for source, (state_col, _) in {
        "district wise rainfall normal.csv": ("STATE_UT_NAME", "DISTRICT"),
        "india_rainfall_crop_yield_2014_2024.csv": ("State", "District"),
        **{name: ("State Name", "DistrictName") for name in XLS_FILES},
    }.items():
        if source in frames:
            states_present[source].update(
                str(value)
                for value in frames[source][state_col].dropna().unique()
            )
    reorg_cases = [
        (
            "Telangana/Andhra Pradesh reorganization",
            "Were records around the Telangana/Andhra Pradesh state reorganization assigned using the source-year boundary or current boundaries?",
        ),
        (
            "Ladakh/Jammu and Kashmir reorganization",
            "Do any source districts use pre/post Ladakh and Jammu and Kashmir boundaries, and which vintage governs them?",
        ),
        (
            "renamed or split districts",
            "Which vintage-specific LGD/Census crosswalk resolves renamed or split districts in these datasets?",
        ),
    ]
    for subject, question in reorg_cases:
        relevant = [
            source
            for source, state_values in states_present.items()
            if any(
                any(
                    token in normalize_name(state)
                    for token in ("telangana", "andhra pradesh", "jammu", "ladakh")
                )
                for state in state_values
            )
        ]
        add_decision(
            "administrative_reorganization",
            "|".join(sorted(relevant)) or "all geography sources",
            subject,
            question,
            [
                "provide the source boundary vintage and approved historical crosswalk",
                "confirm no affected records exist",
                "leave affected records unmatched",
            ],
            "Do not merge old/new state or district boundaries; retain raw names pending dated code crosswalk.",
        )

    add_decision(
        "official_geography_codes",
        "output.dbf",
        "statecode/distcode",
        "Are the DBF `statecode` and `distcode` Census/LGD identifiers, and what codebook/vintage defines them?",
        [
            "confirm exact code authority and vintage",
            "provide a different official code field/crosswalk",
            "do not populate official_code",
        ],
        "Leave `official_code` blank; DBF `distcode` is not verified as LGD.",
    )
    add_decision(
        "dictionary_identity",
        "DATA_DICTIONARY (1).csv",
        "34,903-row derived dataset",
        "Which actual file/version is documented by this dictionary? It has partial field-name/meaning similarities but no single supplied source matches all 48 definitions.",
        [
            "provide the referenced derived district-year-season dataset",
            "confirm the dictionary is unrelated to supplied files",
            "provide a replacement dictionary for each source",
        ],
        "Do not use the dictionary to assign units or meanings to other files.",
    )
    add_decision(
        "crop_taxonomy",
        "yield and Crop_recommendation.csv",
        "scientific names and cross-source crop identity",
        "Which authoritative crop taxonomy and scientific names should be used? Are exact case-folded overlaps intended to represent the same crop?",
        [
            "approve exact-label matches and provide taxonomy",
            "keep all source labels separate",
            "provide source-specific aliases",
        ],
        "Keep source-scoped crop IDs and scientific names blank until approved.",
    )
    for alias, target in PROPOSED_CROP_ALIASES:
        add_decision(
            "proposed_crop_alias",
            "user-provided examples",
            f"{alias} -> {target}",
            f"Approve or reject the proposed crop alias `{alias}` -> `{target}`?",
            ["approve", "reject", "provide a different target"],
            "Keep status proposed; no alias is accepted without approval.",
        )
    add_decision(
        "yield_duplicates",
        "india_rainfall_crop_yield_2014_2024.csv",
        "candidate key (state, district, crop, season, year)",
        f"How should {duplicate_stats['repeated_key_groups']} repeated candidate-key groups ({duplicate_stats['duplicate_excess_rows']} excess rows) be interpreted?",
        [
            "retain all as distinct records",
            "provide a missing replicate/source/unit key",
            "identify only confirmed exact duplicates for exclusion",
        ],
        "Retain every source record; duplicate report excludes none from source data.",
    )
    for report in recovery_reports:
        if report["rows_lost_vs_earlier"] or report["rows_added_vs_earlier"]:
            add_decision(
                "workbook_recovery",
                report["source"],
                "recovered row-count comparison",
                f"Does the recovered row count {report['recovered_row_count']} reconcile with the previous read {report['earlier_row_count']}?",
                ["confirm recovered version", "provide clean original workbook", "defer use"],
                "Do not transform workbook data until row differences are resolved.",
            )
    add_decision(
        "workbook_integrity",
        "|".join(XLS_FILES),
        "OLE/BIFF workbook corruption",
        "Can the three OLE/BIFF workbooks be confirmed as complete originals even though strict xlrd parsing fails?",
        [
            "provide clean source workbooks",
            "confirm salvage result against source owner row counts",
            "exclude workbooks from canonical import",
        ],
        "Keep recovered copies interim-only; row counts match the earlier tolerant read but workbook integrity remains unverified.",
    )
    add_decision(
        "gis_geometry",
        "gis/output.shp",
        "missing shapefile geometry",
        "Can you provide the missing output.shp corresponding to output.dbf/output.shx/output.prj/output.cpg?",
        ["provide matching output.shp", "provide a complete replacement GIS bundle"],
        "Do not generate GeoJSON or claim geometry validity until the complete bundle is present.",
    )
    add_decision(
        "recommendation_provenance",
        "Crop_recommendation.csv",
        "dataset origin and collection method",
        "What is the authoritative origin, collection method, feature units, and validation status for Crop_recommendation.csv?",
        [
            "provide source citation/data card and collection methodology",
            "confirm it is reference-only and unvalidated",
            "exclude it from platform recommendations",
        ],
        "Keep crop_requirement_reference as an unvalidated reference only.",
    )

    result = pd.DataFrame(decisions).drop_duplicates(
        subset=["topic", "affected_source", "affected_field_or_name", "question"]
    )
    result = result.sort_values(
        ["topic", "affected_source", "affected_field_or_name", "decision_id"],
        kind="stable",
    ).reset_index(drop=True)
    return result


def dictionary_assessment(
    frames: dict[str, pd.DataFrame], log: list[dict[str, Any]]
) -> tuple[pd.DataFrame, str]:
    dictionary = frames.get("DATA_DICTIONARY (1).csv")
    if dictionary is None:
        raise RuntimeError("DATA_DICTIONARY (1).csv is required for its assessment.")
    other_fields: list[tuple[str, str]] = []
    for source, frame in sorted(frames.items()):
        if source == "DATA_DICTIONARY (1).csv":
            continue
        other_fields.extend((source, str(column)) for column in frame.columns)
    exact_casefold: dict[str, list[tuple[str, str]]] = defaultdict(list)
    exact_normalized: dict[str, list[tuple[str, str]]] = defaultdict(list)
    for source, column in other_fields:
        exact_casefold[column.casefold()].append((source, column))
        exact_normalized[normalize_name(column)].append((source, column))

    semantic_synonyms = {
        "temp": "temperature",
        "avg": "average",
        "pct": "percent",
        "hectares": "hectare",
        "tonnes": "ton",
        "districts": "district",
        "crops": "crop",
        "rainfalls": "rainfall",
    }
    semantic_terms = {
        "area",
        "crop",
        "district",
        "fertilizer",
        "humidity",
        "household",
        "irrigation",
        "latitude",
        "longitude",
        "moisture",
        "pesticide",
        "population",
        "price",
        "profit",
        "rainfall",
        "season",
        "soil",
        "state",
        "temperature",
        "year",
        "yield",
    }

    def semantic_tokens(value: str) -> set[str]:
        tokens = set(normalize_name(value).split())
        return {
            semantic_synonyms.get(token, token)
            for token in tokens
            if semantic_synonyms.get(token, token) in semantic_terms
        }

    fields = []
    for _, row in dictionary.iterrows():
        dictionary_field = str(row.get("column", ""))
        exact = exact_casefold.get(dictionary_field.casefold(), [])
        normalized = exact_normalized.get(normalize_name(dictionary_field), [])
        scored = []
        dict_tokens = semantic_tokens(
            dictionary_field + " " + str(row.get("description", ""))
        )
        for source, source_column in other_fields:
            score = fuzz.WRatio(
                dictionary_field,
                source_column,
                processor=normalize_name,
            )
            source_tokens = semantic_tokens(source_column)
            overlap = sorted(dict_tokens & source_tokens)
            scored.append(
                (
                    len(overlap),
                    score,
                    source,
                    source_column,
                    overlap,
                )
            )
        scored.sort(key=lambda item: (-item[0], -item[1], item[2], item[3]))
        fields.append(
            {
                "dictionary_field": dictionary_field,
                "dictionary_type": row.get("type", ""),
                "dictionary_unit": row.get("unit", ""),
                "dictionary_source": row.get("source", ""),
                "dictionary_description": row.get("description", ""),
                "exact_casefold_matches": json_text(
                    [{"source": source, "column": col} for source, col in exact]
                ),
                "normalized_matches": json_text(
                    [{"source": source, "column": col} for source, col in normalized]
                ),
                "best_fuzzy_source": scored[0][2] if scored else "",
                "best_fuzzy_column": scored[0][3] if scored else "",
                "best_fuzzy_score": round(scored[0][1], 2) if scored else 0,
                "best_semantic_token_overlap": json_text(scored[0][4] if scored else []),
                "top_candidates": json_text(
                    [
                        {
                            "source": item[2],
                            "column": item[3],
                            "fuzzy_score": round(item[1], 2),
                            "semantic_token_overlap": item[4],
                        }
                        for item in scored[:5]
                    ]
                ),
                "match_is_accepted": False,
            }
        )
    result = pd.DataFrame(fields)
    write_csv(result, REPORTS / "dictionary_assessment.csv")
    casefold_exact_count = sum(
        bool(exact_casefold.get(str(row["dictionary_field"]).casefold(), []))
        for row in fields
    )
    normalized_count = sum(
        bool(exact_normalized.get(normalize_name(row["dictionary_field"]), []))
        for row in fields
    )
    distinct_sources = {
        source
        for row in fields
        for source, _ in exact_casefold.get(row["dictionary_field"].casefold(), [])
    }
    coverage_rows = []
    for source, frame in sorted(frames.items()):
        if source == "DATA_DICTIONARY (1).csv":
            continue
        columns = [str(column) for column in frame.columns]
        exact_fields = 0
        fuzzy_candidate_fields = 0
        semantic_candidate_fields = 0
        for _, row in dictionary.iterrows():
            dictionary_field = str(row.get("column", ""))
            if any(
                dictionary_field.casefold() == column.casefold()
                or normalize_name(dictionary_field) == normalize_name(column)
                for column in columns
            ):
                exact_fields += 1
            best_score = max(
                (
                    fuzz.WRatio(
                        dictionary_field,
                        column,
                        processor=normalize_name,
                    )
                    for column in columns
                ),
                default=0,
            )
            if best_score >= 85:
                fuzzy_candidate_fields += 1
            description_tokens = semantic_tokens(
                dictionary_field + " " + str(row.get("description", ""))
            )
            if any(description_tokens & semantic_tokens(column) for column in columns):
                semantic_candidate_fields += 1
        coverage_rows.append(
            {
                "source": source,
                "source_column_count": len(columns),
                "dictionary_field_count": len(dictionary),
                "normalized_exact_field_matches": exact_fields,
                "best_fuzzy_score_at_least_85_candidates": fuzzy_candidate_fields,
                "semantic_term_overlap_candidates": semantic_candidate_fields,
                "assessment": (
                    "partial candidate only; not a dictionary assignment"
                    if exact_fields or fuzzy_candidate_fields or semantic_candidate_fields
                    else "no field-name/semantic evidence"
                ),
            }
        )
    coverage = pd.DataFrame(coverage_rows).sort_values(
        ["normalized_exact_field_matches", "best_fuzzy_score_at_least_85_candidates", "source"],
        ascending=[False, False, True],
        kind="stable",
    )
    write_csv(coverage, REPORTS / "dictionary_source_coverage.csv")
    coverage_summary = "; ".join(
        f"{row.source}: {row.normalized_exact_field_matches} exact, "
        f"{row.best_fuzzy_score_at_least_85_candidates} fuzzy-name candidates"
        for row in coverage.itertuples(index=False)
        if row.normalized_exact_field_matches
        or row.best_fuzzy_score_at_least_85_candidates
    )
    report = (
        "# Data Dictionary Assessment\n\n"
        f"- Dictionary rows assessed: {len(dictionary)}.\n"
        f"- Case-insensitive exact field matches to provided data: {casefold_exact_count} dictionary fields.\n"
        f"- Unicode/punctuation-normalized exact matches: {normalized_count} dictionary fields.\n"
        f"- These partial matches occur in: {', '.join(sorted(distinct_sources)) or 'no single source'}.\n"
        f"- Per-source field-name evidence: {coverage_summary or 'no exact or high-scoring fuzzy candidates'} (fuzzy candidate threshold >=85 is diagnostic only; semantic evidence is in `dictionary_source_coverage.csv`).\n"
        "- RapidFuzz field-name scores and semantic keyword candidates are recorded in `dictionary_assessment.csv`; they are suggestions only and are not accepted mappings.\n"
        "- No single supplied dataset contains the dictionary's full 48-field schema or its stated 34,903 non-null records. Its `source` values refer to India boundary, agriculture, NASA POWER and SoilGrids inputs, suggesting a separately assembled district/year/season feature panel that is not present as a file here.\n"
        "- The dictionary may have partial similarities to several files (for example state/district/season/rainfall/year/yield concepts), but this does not establish that it defines those files. It was not used to assign their field meanings, units, years or bounds.\n"
    )
    (REPORTS / "dictionary_assessment.md").write_text(report, encoding="utf-8")
    log_step(
        log,
        "dictionary_assessment",
        "DATA_DICTIONARY (1).csv",
        len(dictionary),
        len(result),
        0,
        "One output row per dictionary field; exact/fuzzy/semantic candidates are review-only.",
    )
    return result, report


def build_source_grain(
    frames: dict[str, pd.DataFrame],
    recovery_reports: list[dict[str, Any]],
    log: list[dict[str, Any]],
) -> pd.DataFrame:
    recovery = {row["source"]: row["method"] for row in recovery_reports}
    results = []
    for source in EXPECTED_FILES:
        source_frame = frames.get(source)
        if source_frame is None and source.startswith("gis/"):
            source_frame = frames.get(Path(source).name)
        if source_frame is not None:
            spatial, time_unit, period = source_grain_values(
                Path(source).name, source_frame
            )
        elif source == "gis/output.shp":
            spatial, time_unit, period = "unknown (missing geometry source)", "unknown", "unknown"
        elif source.startswith("gis/"):
            spatial, time_unit, period = "GIS metadata/index component", "not applicable", "not applicable"
        else:
            spatial, time_unit, period = "unknown", "unknown", "unknown"
        coarse = (
            "yes"
            if spatial == "meteorological subdivision"
            else "unknown"
            if spatial.startswith("unknown")
            else "not_applicable"
            if spatial.startswith("GIS")
            else "no"
        )
        context = (
            "context_only"
            if coarse == "yes"
            else "not_observation"
            if source == "DATA_DICTIONARY (1).csv"
            else "geography_reference_only"
            if source == "gis/output.dbf"
            else "not_applicable"
            if source.startswith("gis/")
            else "district_level_candidate"
            if spatial == "district"
            else "spatial_grain_unverified"
        )
        if source == "rainfall in india 1901-2015.csv":
            note = "Meteorological subdivision is coarser than district; keep at source grain."
        elif source == "gis/output.shp":
            note = "Missing source; no feature grain can be verified."
        elif source == "gis/output.dbf":
            note = "District-like names/codes; associated geometry and boundary vintage unverified."
        elif source.startswith("gis/"):
            note = "GIS bundle component, not an observation dataset."
        elif source == "DATA_DICTIONARY (1).csv":
            note = "Metadata describes a separate dataset; not source observations."
        else:
            note = ""
        results.append(
            {
                "source": source,
                "spatial_unit": spatial,
                "time_unit": time_unit,
                "period_covered": period,
                "coarser_than_district": coarse,
                "handling": context,
                "recovery_method": recovery.get(source, ""),
                "notes": note,
            }
        )
    result = pd.DataFrame(results)
    write_csv(result, REPORTS / "source_grain.csv")
    log_step(
        log,
        "source_grain_audit",
        "expected raw file inventory",
        len(EXPECTED_FILES),
        len(result),
        0,
        "All sources classified; meteorological subdivisions flagged context-only.",
    )
    return result


def build_gis_report(log: list[dict[str, Any]]) -> pd.DataFrame:
    dbf, prj = dbf_reference()
    component_rows = []
    for name in ("output.shp", "output.shx", "output.dbf", "output.prj", "output.cpg"):
        path = RAW / "gis" / name
        component_rows.append(
            {
                "component": name,
                "present": path.is_file(),
                "bytes": path.stat().st_size if path.is_file() else "",
            }
        )
    columns = list(dbf.columns) if not dbf.empty else []
    identifiers = [name for name in ("objectid", "statecode", "distcode") if name in columns]
    name_fields = [name for name in ("statename", "distname", "state_ut") if name in columns]
    verification_list = [
        "Confirm .shp/.shx/.dbf feature counts align.",
        "Parse .prj CRS and compare with geometry coordinate ranges.",
        "Report geometry type and feature count.",
        "Count null/empty geometries.",
        "Count invalid geometries and validate/correct only with approval.",
        "Check duplicate statecode+distcode and duplicate district names.",
        "Check null state/district identifiers and names.",
        "Compare feature/district count to authoritative source vintage.",
    ]
    report = pd.DataFrame(
        [
            {
                "dbf_rows": len(dbf),
                "dbf_columns": json_text(columns),
                "bundle_components": json_text(component_rows),
                "likely_identifier_fields": json_text(identifiers),
                "name_fields": json_text(name_fields),
                "candidate_code_fields": "statecode, distcode (definitions/code system unverified; not assumed LGD)",
                "prj_text": prj,
                "crs_interpretation": "WGS 84 geographic coordinate system text appears in .prj; cannot validate application without .shp",
                "supports_crosswalk": "partial name reference only; not authoritative",
                "geometry_status": "blocked: output.shp missing",
                "verification_when_shp_added": json_text(verification_list),
            }
        ]
    )
    write_csv(report, REPORTS / "gis_inspection.csv")
    log_step(
        log,
        "gis_bundle_inspection",
        "output GIS bundle",
        len(dbf),
        len(report),
        0,
        "DBF attributes inspected; geometry validation withheld because output.shp is missing.",
    )
    return report


def build_decisions(
    units: pd.DataFrame,
    geo_crosswalk: pd.DataFrame,
    crop_aliases: pd.DataFrame,
    duplicate_stats: dict[str, Any],
    recovery_reports: list[dict[str, Any]],
    frames: dict[str, pd.DataFrame],
    log: list[dict[str, Any]],
) -> pd.DataFrame:
    decisions: list[dict[str, Any]] = []

    def add_decision(
        topic: str,
        source: str,
        subject: str,
        question: str,
        options: list[str],
        recommendation: str,
    ) -> None:
        decision_id = stable_uuid(
            "decision", f"{topic}|{source}|{subject}|{question}"
        )
        decisions.append(
            {
                "decision_id": decision_id,
                "topic": topic,
                "affected_source": source,
                "affected_field_or_name": subject,
                "question": question,
                "options": json_text(options),
                "recommendation": recommendation,
                "status": "needs_user_input",
            }
        )

    for _, row in units.iterrows():
        if row["unit"] == "unknown" or row["question"]:
            add_decision(
                "unit_or_measurement_definition",
                row["source"],
                row["column"],
                row["question"],
                [
                    "provide authoritative definition and units",
                    "confirm source header/methodology",
                    "exclude from canonical transformation",
                ],
                "Do not convert or publish this as a canonical measurement until confirmed.",
            )

    for _, row in geo_crosswalk.iterrows():
        if row["status"] not in ("needs_review", "unmatched"):
            continue
        if row["source"] == "rainfall in india 1901-2015.csv":
            continue
        name = row["source_name_raw"]
        if row["match_method"] == "fuzzy":
            question = (
                f"Approve `{name}` -> `{row['canonical_state']} | {row['canonical_district']}` "
                f"(RapidFuzz {row['match_score']}; same-state restriction applied for district suggestions)?"
            )
            options = ["approve", "reject and supply official code/name", "leave unmatched"]
        else:
            question = f"What official state/district mapping applies to `{name}`?"
            options = ["provide LGD/Census code", "provide approved crosswalk", "leave unmatched"]
        add_decision(
            "geographic_match",
            row["source"],
            name,
            question,
            options,
            "Keep needs_review/unmatched; no fuzzy suggestion is auto-accepted.",
        )

    for source in [
        "district wise rainfall normal.csv",
        "india_rainfall_crop_yield_2014_2024.csv",
        *XLS_FILES,
        "output.dbf",
        "rainfall in india 1901-2015.csv",
    ]:
        add_decision(
            "boundary_vintage",
            source,
            "source boundary vintage and code system",
            f"What administrative boundary vintage and official code system apply to `{source}`?",
            [
                "provide boundary vintage and LGD/Census codebook",
                "provide another authoritative vintage-specific crosswalk",
                "keep source locations unmatched",
            ],
            "Keep vintage unknown; do not resolve renamed or split districts without dated code evidence.",
        )

    add_decision(
        "state_reorganization",
        "state/district sources",
        "Telangana and Andhra Pradesh",
        "For observations around the Telangana/Andhra Pradesh reorganization, which source-year boundary and official crosswalk should govern?",
        ["use vintage-specific historic codes", "use current codes with approved crosswalk", "leave affected rows unmatched"],
        "Do not merge state records or rewrite historical names without an approved vintage-specific crosswalk.",
    )
    add_decision(
        "state_reorganization",
        "state/district sources",
        "Ladakh and Jammu and Kashmir",
        "Do any sources contain districts affected by the Ladakh/Jammu and Kashmir reorganization, and which boundary vintage applies?",
        ["provide affected districts and vintage crosswalk", "confirm no affected records", "leave affected rows unmatched"],
        "Keep possible affected records unresolved until source vintages are documented.",
    )
    add_decision(
        "district_renames_and_splits",
        "all district sources",
        "renamed/split districts",
        "What official vintage-specific crosswalk should resolve district renames and splits?",
        ["provide LGD codes and effective dates", "provide Census crosswalk", "leave unmatched"],
        "Do not match solely by similar names.",
    )
    add_decision(
        "official_code",
        "output.dbf",
        "statecode/distcode",
        "Are DBF statecode/distcode official LGD or Census codes? Provide the codebook and boundary vintage.",
        ["confirm LGD and vintage", "confirm another authority", "leave official_code blank"],
        "Keep official_code blank; the DBF fields are not verified as LGD.",
    )
    add_decision(
        "dictionary_scope",
        "DATA_DICTIONARY (1).csv",
        "dictionary target dataset",
        "Which source file/version does this 48-field, 34,903-record dictionary describe?",
        ["provide its referenced derived dataset", "confirm it is separate/unrelated", "provide source-specific dictionaries"],
        "Do not transfer its definitions to supplied sources.",
    )
    add_decision(
        "crop_taxonomy",
        "crop sources",
        "cross-source crop identity",
        "Should source labels that are exact after case-folding be merged, and what taxonomy/scientific names should define crop.csv?",
        ["approve exact-text identity and provide taxonomy", "keep source-scoped crop IDs", "provide source-specific mapping"],
        "Keep source labels separate and scientific names blank until approved.",
    )
    for alias, target in PROPOSED_CROP_ALIASES:
        add_decision(
            "crop_alias",
            "user-provided examples",
            f"{alias} -> {target}",
            f"Approve the proposed alias `{alias}` -> `{target}`?",
            ["approve", "reject", "provide a different canonical target"],
            "Alias remains proposed; no alias is marked accepted.",
        )
    add_decision(
        "yield_duplicates",
        "india_rainfall_crop_yield_2014_2024.csv",
        "candidate key (state,district,crop,season,year)",
        f"How should {duplicate_stats['repeated_key_groups']} repeated key groups ({duplicate_stats['duplicate_excess_rows']} excess rows) be interpreted?",
        ["retain all rows as distinct", "provide a missing replicate/unit key", "identify confirmed duplicates for later approval"],
        "Retain all records; the duplicate report is diagnostic only.",
    )
    add_decision(
        "workbook_integrity",
        "|".join(XLS_FILES),
        "OLE/BIFF workbook salvage",
        "Can the tolerant-read copies be confirmed as complete source workbooks even though strict xlrd fails?",
        ["provide clean original workbooks", "confirm salvage row counts with source owner", "exclude from canonical import"],
        "Interim copies match prior salvage row counts; do not canonicalize until integrity is confirmed.",
    )
    add_decision(
        "gis_bundle",
        "gis/output.shp",
        "missing geometry component",
        "Can you provide output.shp that corresponds to output.dbf/output.shx/output.prj/output.cpg?",
        ["provide matching output.shp", "provide complete replacement bundle"],
        "Do not create GeoJSON or claim geometry validity until the complete bundle is present.",
    )
    add_decision(
        "recommendation_provenance",
        "Crop_recommendation.csv",
        "origin and collection methodology",
        "What is the authoritative source, collection method, feature-unit specification, and validation status?",
        ["provide source citation/data card", "confirm reference-only unvalidated status", "exclude from recommendation use"],
        "Keep crop requirement statistics as an unvalidated reference, not ground truth.",
    )
    result = pd.DataFrame(decisions).drop_duplicates(
        subset=["topic", "affected_source", "affected_field_or_name", "question"]
    )
    result = result.sort_values(
        ["topic", "affected_source", "affected_field_or_name", "decision_id"],
        kind="stable",
    ).reset_index(drop=True)
    write_csv(result, REPORTS / "decisions_needed.csv")
    log_step(
        log,
        "human_decision_register",
        "unit/geography/crop/GIS/recovery audits",
        len(units) + len(geo_crosswalk),
        len(result),
        0,
        "Every unknown unit and unresolved geography/crop/recovery topic has options and a recommendation.",
    )
    return result


def build_import_readiness(
    recovery_reports: list[dict[str, Any]],
    geo_crosswalk: pd.DataFrame,
    units: pd.DataFrame,
    duplicate_stats: dict[str, Any],
    decisions: pd.DataFrame,
    frames: dict[str, pd.DataFrame],
) -> str:
    missing_unit_count = int((units["unit"] == "unknown").sum())
    fuzzy_count = int((geo_crosswalk["status"] == "needs_review").sum())
    unmatched_count = int((geo_crosswalk["status"] == "unmatched").sum())
    shp_present = (RAW / "gis" / "output.shp").is_file()
    recovery_delta = sum(
        abs(int(item["row_count_delta_vs_earlier"])) for item in recovery_reports
    )
    crop_labels = {
        "yield": sorted(
            set(frames["india_rainfall_crop_yield_2014_2024.csv"]["Crop_Type"].astype(str))
        ),
        "recommendation": sorted(
            set(frames["Crop_recommendation.csv"]["label"].astype(str))
        ),
    }
    report = f"""# Import Readiness

**Verdict: NO — not ready for database import.**

## What is resolved

- The expected raw files are hash-checked against the previous ingestion baseline; no raw files are written.
- Three OLE/BIFF `.xls` sources were recovered with xlrd tolerant mode after `pandas.read_html` failed and LibreOffice was unavailable. Recovered row counts equal the earlier reads (total row-count delta: {recovery_delta}); all interim copies retain source column names.
- State/district names are Unicode/case/punctuation/whitespace normalized for comparison. Exact and normalized matches to the DBF reference are accepted with score 100; RapidFuzz suggestions are review-only and same-state constrained for district names.
- Crop IDs remain source-scoped. No alias is accepted; the four requested example aliases are proposals only.
- Crop recommendation quantiles are computed with labels intact and marked `unvalidated reference`.
- The 2,244 excess repeated yield candidate-key rows are listed for review and none are deleted.
- No Supabase or other database was written.

## Blocking items

- `output.shp` is absent, so geometry, CRS application, invalid/null geometries, duplicate codes and feature count cannot be verified.
- {missing_unit_count} numeric fields have unknown units/definitions; no conversions were applied. See `units_registry.csv` and `decisions_needed.csv`.
- Geography has {fuzzy_count} fuzzy suggestions requiring review and {unmatched_count} unmatched entries. No LGD codebook or boundary vintages were provided.
- The district/season/year dictionary has partial semantic similarities but no single provided dataset matches its full 48-field schema; source-specific definitions remain needed.
- Crop taxonomy/scientific names and all proposed aliases require approval.
- Repeated yield keys have {duplicate_stats['repeated_key_groups']} groups; {duplicate_stats['different_value_groups']} show differing values and require interpretation.
- Source provenance and methodology are missing for several sources; the recommendation dataset is not validated ground truth.

## Exact conditions to change verdict to YES

1. Provide the matching `output.shp` bundle and source CRS/boundary-vintage documentation; run the listed geometry/code checks successfully.
2. Provide source-specific data dictionaries/methodology and confirm every unknown unit, denominator, temporal period, yield convention, and area basis in `units_registry.csv`.
3. Supply an authoritative LGD/Census crosswalk with effective dates; approve or reject every needs-review match and resolve every unmatched name, including state reorganizations and renamed/split districts.
4. Approve a crop taxonomy/scientific names and each proposed alias; maintain separate labels where equivalence is not approved.
5. Resolve workbook integrity with the source owner and classify repeated yield keys; retain or remove nothing without an explicit decision and row-loss log.
6. Rerun this pipeline, confirm raw hashes unchanged, zero unexplained row loss, complete accepted-match method/score fields, and all validation/foreign-key checks pass.
7. Obtain explicit import approval. This pipeline does not connect to or write to Supabase.

Open decisions: {len(decisions)}. Crop labels observed: {len(crop_labels['yield'])} yield labels and {len(crop_labels['recommendation'])} recommendation labels.
"""
    (REPORTS / "import_readiness.md").write_text(report, encoding="utf-8")
    return report


def build_final_quality_report(
    frames: dict[str, pd.DataFrame],
    profile: pd.DataFrame,
    geo_crosswalk: pd.DataFrame,
    crop_match_report: pd.DataFrame,
    duplicate_stats: dict[str, Any],
    log: list[dict[str, Any]],
) -> pd.DataFrame:
    source_checks = []
    total_cells = 0
    total_nulls = 0
    total_input_rows = 0
    total_input_columns = 0
    total_exact_duplicates = 0
    total_invalid_dates = 0
    for source, frame in sorted(frames.items()):
        cell_count = len(frame) * len(frame.columns)
        null_count = int(frame.isna().sum().sum())
        duplicate_count = int(frame.duplicated().sum())
        source_profile = profile[profile["source"] == source]
        invalid_dates = int(source_profile["invalid_date_count"].sum())
        total_cells += cell_count
        total_nulls += null_count
        total_input_rows += len(frame)
        total_input_columns += len(frame.columns)
        total_exact_duplicates += duplicate_count
        total_invalid_dates += invalid_dates
        source_checks.append(
            {
                "source": source,
                "rows": len(frame),
                "columns": len(frame.columns),
                "total_cells": cell_count,
                "null_cells": null_count,
                "missing_value_rate_pct": round(
                    null_count / cell_count * 100, 6
                )
                if cell_count
                else 0,
                "exact_duplicate_rows": duplicate_count,
                "invalid_date_values_in_date_fields": invalid_dates,
                "notes": (
                    "Attribute table only; spatial validity not tested."
                    if source == "output.dbf"
                    else "Dictionary metadata, not observation records."
                    if source == "DATA_DICTIONARY (1).csv"
                    else ""
                ),
            }
        )
    checks = pd.DataFrame(source_checks)
    write_csv(checks, REPORTS / "source_quality_checks.csv")

    district_rows = geo_crosswalk[
        ~geo_crosswalk["source"].isin(
            ["output.dbf", "rainfall in india 1901-2015.csv"]
        )
    ]
    district_input_rows = int(district_rows["source_record_count"].sum())
    geo_accepted_rows = int(
        district_rows.loc[
            district_rows["status"] == "accepted", "source_record_count"
        ].sum()
    )
    yield_label_count = int(
        crop_match_report["appears_in_yield"].sum()
    )
    shared_crop_count = int(
        crop_match_report["exact_normalized_name_in_both"].sum()
    )
    union_crop_count = len(crop_match_report)
    shp_present = (RAW / "gis" / "output.shp").is_file()
    missing_value_rate = (
        total_nulls / total_cells * 100 if total_cells else 0
    )
    quality_report = f"""# Source and Canonical Quality Report

## Input integrity and row handling

- Readable tabular input rows: {total_input_rows:,}; profiled source columns: {total_input_columns:,}.
- Null cells: {total_nulls:,} / {total_cells:,} ({missing_value_rate:.4f}% overall). Per-source rates are in `source_quality_checks.csv`.
- Exact full-row duplicate records found: {total_exact_duplicates:,}; none were removed.
- Invalid values in fields named as dates: {total_invalid_dates:,}; date coverage and field-level counts are in `source_profile.csv`.
- Candidate yield key: `{", ".join(duplicate_stats["key"])}`. There are {duplicate_stats["repeated_key_groups"]:,} repeated key groups, {duplicate_stats["duplicate_excess_rows"]:,} excess rows, and {duplicate_stats["rows_in_repeated_groups"]:,} rows in those groups. All are reported; none were removed.
- Pipeline-rejected rows: 0. No transformations silently discard source rows; grouped outputs retain source row counts and purpose in `pipeline_steps.csv`.

## Matching and measurement quality

- District-level input records audited against DBF names: {district_input_rows:,}; accepted exact/normalized matches: {geo_accepted_rows:,} ({geo_accepted_rows / district_input_rows * 100:.2f}% weighted by source rows) where the denominator includes every district-grain source row in the crosswalk. Fuzzy suggestions are not accepted; details and unmatched/coarse names are in `geo_match_report.csv`.
- Yield crop labels: {yield_label_count}; exact normalized overlaps with recommendation labels: {shared_crop_count}; overlap is {shared_crop_count / yield_label_count * 100:.2f}% of yield labels and {shared_crop_count / union_crop_count * 100:.2f}% of the combined label set. This is not an approved taxonomy mapping.
- Units remain unconverted. Unknown measurement meanings, field bases and ranges are listed in `units_registry.csv`; numeric min/max from the data itself are in `source_profile.csv`.
- No numeric threshold was invented to label a value impossible. Each numeric range is visible in the profile; interpretation is blocked wherever source units or methodology are unknown.

## Geometry and relational checks

- `output.shp` present: {str(shp_present).lower()}. Invalid/null geometries, coordinate validity and shape/DBF alignment are **not verified** because the geometry component is absent.
- Orphan foreign keys: not applicable; no normalized observation table with foreign keys was emitted.
- Coarse meteorological-subdivision rainfall remains context-only and is not allocated to districts.
- No source observation tables were emitted to a database. Canonical outputs are limited to source-scoped crop labels, proposed aliases, the geography crosswalk, and unvalidated crop-recommendation reference quantiles.

## Verdict

**Not ready for import.** Resolve the blockers in `import_readiness.md` and `decisions_needed.csv`, then rerun the pipeline and validate against approved geographic/crop keys and documented units.
"""
    (REPORTS / "final_quality_report.md").write_text(
        quality_report, encoding="utf-8"
    )
    log_step(
        log,
        "source_quality_summary",
        "all readable tabular inputs",
        total_input_rows,
        len(checks),
        0,
        "Summarized nulls, exact duplicates, date parsing, matching, and validation blockers; no rows removed.",
    )
    return checks


def run_pipeline() -> None:
    for directory in (INTERIM, CANONICAL, REPORTS):
        directory.mkdir(parents=True, exist_ok=True)
    log: list[dict[str, Any]] = []

    raw_before, hash_report = verify_raw_hashes()
    write_csv(hash_report, REPORTS / "raw_hashes.csv")
    found = int((hash_report["exists"] == "true").sum())
    log_step(
        log,
        "raw_hash_verification",
        "data/raw",
        found,
        len(hash_report),
        0,
        "Verified previous SHA-256 baselines; missing output.shp remains explicitly recorded.",
    )

    recovery_frames: dict[str, pd.DataFrame] = {}
    recovery_reports: list[dict[str, Any]] = []
    for name in XLS_FILES:
        frame, report = recover_xls(RAW / name)
        recovery_frames[name] = frame
        recovery_reports.append(report)
        log_step(
            log,
            "recover_xls",
            name,
            len(frame),
            len(pd.read_csv(ROOT / report["output_path"])),
            0,
            f"Method={report['method']}; rows vs earlier={report['row_count_delta_vs_earlier']}; {report['loss_note']}",
        )
    recovery_table = pd.DataFrame(recovery_reports)
    write_csv(recovery_table, INTERIM / "xls_recovery_manifest.csv")

    frames = read_sources(recovery_frames)
    profile = profile_sources(frames, log)
    grain_report = build_source_grain(frames, recovery_reports, log)
    geo_crosswalk, geo_report = build_geo_crosswalk(frames, log)
    crop_table, crop_aliases, crop_match_report = build_crop_outputs(frames, log)
    crop_requirements = build_crop_requirement_reference(frames, log)
    units, unit_decisions = build_units_registry(frames, log)
    yield_duplicates, duplicate_stats = build_yield_duplicates(
        frames["india_rainfall_crop_yield_2014_2024.csv"], log
    )
    dictionary_rows, _ = dictionary_assessment(frames, log)
    gis_report = build_gis_report(log)
    decisions = build_decisions(
        units,
        geo_crosswalk,
        crop_aliases,
        duplicate_stats,
        recovery_reports,
        frames,
        log,
    )
    source_quality = build_final_quality_report(
        frames,
        profile,
        geo_crosswalk,
        crop_match_report,
        duplicate_stats,
        log,
    )
    build_import_readiness(
        recovery_reports,
        geo_crosswalk,
        units,
        duplicate_stats,
        decisions,
        frames,
    )

    log_step(
        log,
        "decision_file_integrity",
        "unknown-unit rows plus geography/crop/GIS/recovery reviews",
        len(units) + len(geo_crosswalk),
        len(decisions),
        0,
        "All review items are explicitly recorded with options and recommendations.",
    )
    steps = pd.DataFrame(log)
    write_csv(steps, REPORTS / "pipeline_steps.csv")

    raw_after, _ = verify_raw_hashes()
    if raw_before != raw_after:
        raise RuntimeError("Raw files changed during the pipeline; refusing success.")
    if len(profile) == 0 or len(grain_report) != len(EXPECTED_FILES):
        raise AssertionError("Source profiling/grain audit is incomplete.")
    if (crop_aliases["status"] == "accepted").any():
        raise AssertionError("A crop alias was accepted without user approval.")
    accepted = geo_crosswalk[geo_crosswalk["status"] == "accepted"]
    if not accepted["match_method"].isin(["exact", "normalized"]).all():
        raise AssertionError("A non-exact/non-normalized geography match was accepted.")
    if accepted["match_score"].isna().any():
        raise AssertionError("An accepted geography match has no score.")
    if int((yield_duplicates["duplicate_excess_row"]).sum()) != duplicate_stats["duplicate_excess_rows"]:
        raise AssertionError("Yield duplicate rows were silently omitted.")

    print(
        "Pipeline complete. "
        f"Raw files unchanged; {found} expected files present; "
        f"{len(recovery_reports)} workbook recovery records; "
        f"{len(geo_crosswalk)} geography rows; "
        f"{len(decisions)} review decisions."
    )
    print(
        "Canonical outputs: geo_crosswalk.csv, crop.csv, crop_alias.csv, "
        "crop_requirement_reference.csv. No database was written."
    )


if __name__ == "__main__":
    run_pipeline()
