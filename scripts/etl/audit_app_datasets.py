"""Audit the four application tables for completeness and referential integrity."""

from __future__ import annotations

import csv
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "modeled"
OUT = ROOT / "data" / "validation" / "app_dataset_audit.json"

SCHEMA = {
    "crop_varieties": [
        "id", "name", "local_names", "crop_type", "category", "origin_state",
        "origin_district", "description", "drought_tolerance", "flood_tolerance",
        "salinity_tolerance", "heat_tolerance", "cold_tolerance", "pest_resistance",
        "yield_potential", "maturity_days", "water_requirement", "soil_type_preference",
        "altitude_range", "season", "nutritional_highlights", "source_reference",
        "data_confidence", "image_url", "provenance", "modeled_basis",
    ],
    "climate_regions": [
        "id", "name", "state", "district", "latitude", "longitude", "climate_zone",
        "primary_stress", "secondary_stresses", "avg_rainfall_mm", "avg_temperature_c",
        "soil_types", "current_crops", "vulnerability_score", "population_affected",
        "provenance", "modeled_basis",
    ],
    "variety_region_matches": [
        "id", "variety_id", "region_id", "suitability_score", "match_reasoning",
        "evidence_sources", "data_gaps", "recommended_by", "provenance", "modeled_basis",
    ],
    "seed_banks": [
        "id", "name", "organization", "state", "district", "latitude", "longitude",
        "varieties_count", "contact_info", "website", "provenance", "modeled_basis",
    ],
}


def read(name: str) -> list[dict[str, str]]:
    with open(DATA / f"{name}.csv", encoding="utf-8-sig", newline="") as fh:
        return list(csv.DictReader(fh))


def main() -> int:
    varieties = read("crop_varieties")
    regions = read("climate_regions")
    matches = read("variety_region_matches")
    banks = read("seed_banks")

    variety_ids = {row["id"] for row in varieties}
    region_ids = {row["id"] for row in regions}
    pairs = [(row["variety_id"], row["region_id"]) for row in matches]

    audit = {
        "files": {},
        "referential_integrity": {
            "matches_with_unknown_variety": sum(1 for v, _ in pairs if v not in variety_ids),
            "matches_with_unknown_region": sum(1 for _, r in pairs if r not in region_ids),
            "duplicate_match_pairs": len(pairs) - len(set(pairs)),
            "regions_without_matches": len(region_ids - {r for _, r in pairs}),
            "varieties_without_matches": len(variety_ids - {v for v, _ in pairs}),
        },
        "coverage": {
            "regions": len(regions),
            "regions_with_matches": len({r for _, r in pairs}),
            "varieties": len(varieties),
            "varieties_with_matches": len({v for v, _ in pairs}),
        },
    }

    for name, rows in [
        ("crop_varieties", varieties),
        ("climate_regions", regions),
        ("variety_region_matches", matches),
        ("seed_banks", banks),
    ]:
        header = list(rows[0].keys()) if rows else []
        missing_columns = [column for column in SCHEMA[name] if column not in header]
        extra_columns = [column for column in header if column not in SCHEMA[name]]
        nulls = {
            column: sum(1 for row in rows if not str(row.get(column, "")).strip())
            for column in SCHEMA[name]
            if column not in {"id", "name", "crop_type", "state", "variety_id", "region_id"}
        }
        audit["files"][name] = {
            "rows": len(rows),
            "columns": len(header),
            "missing_schema_columns": missing_columns,
            "extra_columns": extra_columns,
            "duplicate_ids": len(rows) - len({row["id"] for row in rows}),
            "null_counts": nulls,
            "provenance": dict(Counter(row.get("provenance", "") for row in rows)),
        }

    audit["files"]["crop_varieties"]["category"] = dict(
        Counter(row["category"] for row in varieties)
    )
    audit["files"]["crop_varieties"]["crop_type"] = dict(
        Counter(row["crop_type"] for row in varieties)
    )
    audit["files"]["crop_varieties"]["data_confidence"] = dict(
        Counter(row["data_confidence"] for row in varieties)
    )
    audit["files"]["climate_regions"]["climate_zone"] = dict(
        Counter(row["climate_zone"] for row in regions)
    )
    audit["files"]["climate_regions"]["primary_stress"] = dict(
        Counter(row["primary_stress"] for row in regions)
    )
    audit["files"]["variety_region_matches"]["score"] = {
        "min": min(float(row["suitability_score"]) for row in matches),
        "max": max(float(row["suitability_score"]) for row in matches),
        "below_threshold": sum(
            1 for row in matches if float(row["suitability_score"]) < 55.0
        ),
    }
    audit["files"]["variety_region_matches"]["empty_evidence"] = sum(
        1 for row in matches if not row["evidence_sources"].strip()
    )
    audit["files"]["variety_region_matches"]["empty_gaps"] = sum(
        1 for row in matches if not row["data_gaps"].strip()
    )
    audit["files"]["seed_banks"]["with_contact"] = sum(
        1 for row in banks if row["contact_info"].strip()
    )
    audit["files"]["seed_banks"]["with_website"] = sum(
        1 for row in banks if row["website"].strip()
    )

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(audit, fh, indent=2)
        fh.write("\n")
    print(json.dumps(audit, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())