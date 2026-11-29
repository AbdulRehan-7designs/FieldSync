from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any

import geopandas as gpd
import pandas as pd
import xlrd


ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw"
VALIDATION = ROOT / "data" / "validation"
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
NULL_TOKENS = {"", "na", "n/a", "null", "none"}


def json_value(value: Any) -> Any:
    if pd.isna(value):
        return None
    if hasattr(value, "item"):
        return value.item()
    return value


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def load_xls(path: Path) -> tuple[list[tuple[str, pd.DataFrame]], str]:
    warning = ""
    try:
        book = xlrd.open_workbook(str(path), on_demand=True)
    except Exception as error:
        warning = f"Strict XLS read failed ({type(error).__name__}: {error}); salvaged with ignore_workbook_corruption."
        book = xlrd.open_workbook(
            str(path), on_demand=True, ignore_workbook_corruption=True
        )

    sheets: list[tuple[str, pd.DataFrame]] = []
    for sheet in book.sheets():
        if sheet.nrows == 0:
            sheets.append((sheet.name, pd.DataFrame()))
            continue
        headers = [str(value).strip() for value in sheet.row_values(0)]
        rows: list[list[Any]] = []
        for row_index in range(1, sheet.nrows):
            values = []
            for cell in sheet.row(row_index):
                if cell.ctype == xlrd.XL_CELL_DATE:
                    values.append(
                        xlrd.xldate_as_datetime(cell.value, book.datemode).isoformat()
                    )
                elif cell.ctype in (xlrd.XL_CELL_EMPTY, xlrd.XL_CELL_BLANK):
                    values.append(None)
                else:
                    values.append(cell.value)
            rows.append(values)
        sheets.append((sheet.name, pd.DataFrame(rows, columns=headers)))
    book.release_resources()
    return sheets, warning


def read_dataset(path: Path) -> tuple[list[tuple[str, pd.DataFrame]], str]:
    if path.suffix.lower() == ".csv":
        return [("", pd.read_csv(path, low_memory=False))], ""
    if path.suffix.lower() == ".xls":
        return load_xls(path)
    if path.suffix.lower() == ".shp":
        frame = gpd.read_file(path)
        return [("", pd.DataFrame(frame))], ""
    if path.suffix.lower() == ".dbf":
        return [("", pd.DataFrame(gpd.read_file(path)))], "Attribute table only; no geometry is present in a DBF."
    raise ValueError(f"Unsupported tabular source type: {path.suffix}")


def missing_mask(series: pd.Series) -> pd.Series:
    strings = series.astype("string").str.strip().str.lower()
    return series.isna() | strings.isin(NULL_TOKENS)


def classify_fields(columns: list[str]) -> tuple[list[str], list[str]]:
    geography: list[str] = []
    crops: list[str] = []
    for column in columns:
        name = column.lower()
        if any(token in name for token in ("state", "district", "subdivision", "latitude", "longitude", "location", "coord", "geo", "distcode", "statecode")):
            geography.append(column)
        if any(token in name for token in ("crop", "variet", "label", "dominant")):
            crops.append(column)
    return geography, crops


def unit_hint(column: str, dictionary: dict[str, dict[str, str]]) -> tuple[str, str]:
    if column in dictionary and dictionary[column].get("unit", "").strip() not in ("", "-"):
        return dictionary[column]["unit"], "data dictionary"
    lower = column.lower()
    hints = [
        (("mm", "rainfall_mm", "precipitation_mm"), "mm"),
        (("temperature_c", "temp_mean_c", "temp_max_c", "temp_min_c", "avg_temperature_c"), "degC"),
        (("humidity_percent", "humidity_pct", "percentage", "_pct", "%"), "%"),
        (("hectares", "area_ha", "total_area_ha"), "hectare"),
        (("ton_per_hectare", "tonnes_per_hectare", "t/ha"), "tonne/hectare"),
        (("year", "date"), "year/date field"),
    ]
    for tokens, unit in hints:
        if any(token in lower for token in tokens):
            return unit, "column name only; unverified"
    return "", ""


def suspicious_values(
    series: pd.Series, column: str, dataset: str
) -> tuple[int, list[str], str]:
    numeric = pd.to_numeric(series, errors="coerce")
    valid = numeric.notna()
    name = column.lower()
    dataset_name = dataset.lower()
    if (
        "rainfall" in name
        or dataset_name
        in ("district wise rainfall normal.csv", "rainfall in india 1901-2015.csv")
    ) and "year" not in name:
        bad = valid & (numeric < 0)
        rule = "negative value in a rainfall source field"
    elif any(token in name for token in ("latitude", "centroid_lat", "lat")):
        bad = valid & ~numeric.between(-90, 90)
        rule = "outside latitude bounds [-90, 90]"
    elif any(token in name for token in ("longitude", "centroid_lon", "lon")):
        bad = valid & ~numeric.between(-180, 180)
        rule = "outside longitude bounds [-180, 180]"
    elif any(token in name for token in ("rainfall", "precipitation")):
        bad = valid & (numeric < 0)
        rule = "negative rainfall/precipitation"
    elif "humidity" in name or "percentage" in name or name.endswith("_pct"):
        bad = valid & ~numeric.between(0, 100)
        rule = "percentage outside [0, 100]"
    elif re.search(r"\bph\b", name) or name == "ph":
        bad = valid & ~numeric.between(0, 14)
        rule = "pH outside [0, 14]"
    elif any(
        token in name
        for token in (
            "yield",
            "area",
            "production",
            "fertilizer",
            "pesticide",
            "market_price",
            "totalpopul",
            "totpopmale",
            "totpopfema",
            "totalhh",
            "distarea",
            "st_areasha",
            "st_lengths",
        )
    ):
        bad = valid & (numeric < 0)
        rule = "negative value in a nonnegative quantity field"
    else:
        return 0, [], ""
    examples = series[bad].astype(str).drop_duplicates().head(5).tolist()
    return int(bad.sum()), examples, rule


def date_coverage(series: pd.Series, column: str) -> tuple[str, str, int]:
    name = column.lower()
    if "year" in name:
        numeric = pd.to_numeric(series, errors="coerce").dropna()
        if not numeric.empty:
            return str(numeric.min()), str(numeric.max()), 0
    if not any(token in name for token in ("date", "time", "year")):
        return "", "", 0
    parsed = pd.to_datetime(series, errors="coerce", format="mixed")
    nonmissing = ~missing_mask(series)
    invalid = int((nonmissing & parsed.isna()).sum())
    parsed = parsed.dropna()
    if parsed.empty:
        return "", "", invalid
    return parsed.min().isoformat(), parsed.max().isoformat(), invalid


def profile_frame(
    dataset: str,
    sheet: str,
    frame: pd.DataFrame,
    dictionary: dict[str, dict[str, str]],
    warning: str,
) -> list[dict[str, Any]]:
    columns = [str(column) for column in frame.columns]
    geography, crops = classify_fields(columns)
    duplicate_count = int(frame.duplicated().sum()) if not frame.empty else 0
    rows: list[dict[str, Any]] = []

    for column in frame.columns:
        series = frame[column]
        missing = missing_mask(series)
        nonmissing = series[~missing]
        unique_count = int(nonmissing.nunique(dropna=True))
        categorical = pd.api.types.is_object_dtype(series.dtype) or isinstance(
            series.dtype, pd.CategoricalDtype
        )
        unique_values: list[Any] = []
        if categorical and unique_count <= 2000:
            unique_values = [json_value(value) for value in nonmissing.drop_duplicates().tolist()]
        numeric = pd.to_numeric(nonmissing, errors="coerce")
        is_numeric = not nonmissing.empty and numeric.notna().all()
        date_min, date_max, invalid_dates = date_coverage(series, str(column))
        flag_count, examples, rule = suspicious_values(
            series, str(column), dataset
        )
        dictionary_entry = dictionary.get(str(column), {})
        unit, unit_source = unit_hint(str(column), dictionary)
        notes = []
        if dictionary_entry:
            notes.append(dictionary_entry.get("description", ""))
        if warning:
            notes.append(warning)
        if categorical and unique_count > 2000:
            notes.append("Categorical unique-value list omitted because cardinality exceeds 2,000.")
        if invalid_dates:
            notes.append(f"{invalid_dates} nonblank date/time values could not be parsed.")
        if rule:
            notes.append(f"Schema/name-derived check: {rule}.")

        rows.append(
            {
                "source_dataset": dataset,
                "sheet_name": sheet,
                "rows": len(frame),
                "columns": len(frame.columns),
                "column_name": str(column),
                "data_type": str(series.dtype),
                "null_count": int(missing.sum()),
                "null_pct": round(float(missing.mean() * 100), 4) if len(frame) else 0.0,
                "duplicate_rows_dataset": duplicate_count,
                "unique_non_null": unique_count,
                "categorical_unique_values": json.dumps(unique_values, ensure_ascii=False, default=str),
                "numeric_min": numeric.min() if is_numeric else "",
                "numeric_max": numeric.max() if is_numeric else "",
                "date_min": date_min,
                "date_max": date_max,
                "invalid_date_count": invalid_dates,
                "geographic_fields": json.dumps(geography, ensure_ascii=False),
                "crop_fields": json.dumps(crops, ensure_ascii=False),
                "unit_hint": unit,
                "unit_hint_source": unit_source,
                "suspicious_count": flag_count,
                "suspicious_examples": json.dumps(examples, ensure_ascii=False),
                "notes": " ".join(note for note in notes if note),
            }
        )
    return rows


def gis_metadata() -> dict[str, Any]:
    gis = RAW / "gis"
    components = {suffix: gis / f"output.{suffix}" for suffix in ("shp", "shx", "dbf", "prj", "cpg")}
    present = {suffix: path.exists() for suffix, path in components.items()}
    result: dict[str, Any] = {
        "components_present": present,
        "complete_shapefile_set": all(present.values()),
        "geometry_inspection_status": "blocked: output.shp is missing",
        "crs_wkt": "",
        "geometry_type": "",
        "feature_count": "",
        "identifier_fields": [],
        "invalid_geometries": "",
    }
    if components["prj"].exists():
        result["crs_wkt"] = components["prj"].read_text(encoding="utf-8", errors="replace").strip()
    if components["shp"].exists():
        frame = gpd.read_file(components["shp"])
        result.update(
            geometry_inspection_status="complete",
            crs_wkt=str(frame.crs),
            geometry_type=json.dumps(frame.geom_type.value_counts(dropna=False).to_dict()),
            feature_count=len(frame),
            identifier_fields=[
                column
                for column in frame.columns
                if any(token in column.lower() for token in ("id", "code", "district", "state"))
            ],
            invalid_geometries=int((~frame.geometry.is_valid).sum()),
        )
    elif components["dbf"].exists():
        attributes = gpd.read_file(components["dbf"])
        result["dbf_attribute_rows"] = len(attributes)
        result["identifier_fields"] = [
            column
            for column in attributes.columns
            if any(token in column.lower() for token in ("id", "code", "district", "state"))
        ]
    return result


def main() -> int:
    VALIDATION.mkdir(parents=True, exist_ok=True)
    dictionary_path = RAW / "DATA_DICTIONARY (1).csv"
    dictionary_frame = pd.read_csv(dictionary_path) if dictionary_path.exists() else pd.DataFrame()
    dictionary = (
        {str(row["column"]): row for row in dictionary_frame.to_dict(orient="records")}
        if "column" in dictionary_frame.columns
        else {}
    )

    inventory: list[dict[str, Any]] = []
    profiles: list[dict[str, Any]] = []
    errors: list[str] = []
    warnings: list[str] = []
    for relative in EXPECTED_FILES:
        path = RAW / relative
        row: dict[str, Any] = {
            "expected_path": relative,
            "found": path.exists(),
            "bytes": path.stat().st_size if path.exists() else "",
            "sha256": sha256(path) if path.is_file() else "",
            "status": "present" if path.exists() else "missing",
            "rows": "",
            "columns": "",
            "column_names": "",
            "notes": "",
        }
        if not path.exists():
            inventory.append(row)
            continue
        if path.suffix.lower() in (".prj", ".cpg", ".shx"):
            row["notes"] = "GIS component; profiled as a bundle rather than a tabular dataset."
            inventory.append(row)
            continue
        try:
            datasets, warning = read_dataset(path)
            row["notes"] = warning
            if warning:
                warnings.append(f"{relative}: {warning}")
            total_rows = 0
            column_sets = []
            for sheet, frame in datasets:
                total_rows += len(frame)
                column_sets.append(list(frame.columns))
                profiles.extend(
                    profile_frame(path.name, sheet, frame, dictionary, warning)
                )
            row["rows"] = total_rows
            row["columns"] = json.dumps(column_sets, ensure_ascii=False)
            row["column_names"] = json.dumps(column_sets, ensure_ascii=False)
            if warning.startswith("Strict XLS read failed"):
                row["status"] = "present_salvaged_with_warning"
            elif warning:
                row["status"] = "present_with_note"
        except Exception as error:
            row["status"] = "read_error"
            row["notes"] = f"{type(error).__name__}: {error}"
            errors.append(f"{relative}: {row['notes']}")
        inventory.append(row)

    pd.DataFrame(inventory).to_csv(VALIDATION / "source_inventory.csv", index=False)
    pd.DataFrame(profiles).to_csv(VALIDATION / "source_data_profile.csv", index=False)
    gis_result = gis_metadata()
    (VALIDATION / "gis_profile.json").write_text(
        json.dumps(gis_result, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    missing = [row["expected_path"] for row in inventory if not row["found"]]
    summary = [
        "# Source Profile Summary",
        "",
        f"- Sources expected: {len(EXPECTED_FILES)}",
        f"- Sources found: {sum(bool(row['found']) for row in inventory)}",
        f"- Sources missing: {len(missing)}",
        f"- Tabular field profiles: {len(profiles)}",
        f"- GIS complete shapefile set: {gis_result['complete_shapefile_set']}",
        "",
        "## Missing files",
        "",
        *(f"- `{name}`" for name in missing),
        "",
        "Unrecoverable read errors:",
        "",
        *(f"- {error}" for error in errors),
        "",
        "Read warnings:",
        "",
        *(f"- {warning}" for warning in warnings),
        "",
        "The raw files were read only; this script does not write into `data/raw/`.",
    ]
    (VALIDATION / "source_profile_summary.md").write_text(
        "\n".join(summary) + "\n", encoding="utf-8"
    )
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print(f"Profiled {len(profiles)} fields from {len(inventory)} expected source files.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
