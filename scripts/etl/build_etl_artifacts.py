from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import geopandas as gpd
import pandas as pd
import xlrd


ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw"
METADATA = ROOT / "data" / "metadata"
VALIDATION = ROOT / "data" / "validation"
FINAL = ROOT / "data" / "final"

MONTHS = {
    "JAN": "January",
    "FEB": "February",
    "MAR": "March",
    "APR": "April",
    "MAY": "May",
    "JUN": "June",
    "JUL": "July",
    "AUG": "August",
    "SEP": "September",
    "OCT": "October",
    "NOV": "November",
    "DEC": "December",
}


def safe_text(value: Any) -> str:
    if pd.isna(value):
        return ""
    return str(value)


def normalize_name(value: Any) -> str:
    return re.sub(r"\s+", " ", safe_text(value).strip()).casefold()


def mappings_for(dataset: str, column: str) -> dict[str, str]:
    dataset_key = dataset.casefold()
    column_key = column.strip()
    result = {
        "canonical_table": "",
        "canonical_column": "",
        "transformation": "none",
        "unit_conversion": "none",
        "confidence": "low",
        "notes": "No verified canonical mapping; preserve source field without changing its value.",
    }

    def set_mapping(
        table: str,
        target: str,
        confidence: str,
        notes: str,
        transformation: str = "none",
        unit_conversion: str = "none",
    ) -> None:
        result.update(
            canonical_table=table,
            canonical_column=target,
            transformation=transformation,
            unit_conversion=unit_conversion,
            confidence=confidence,
            notes=notes,
        )

    if dataset_key == "data_dictionary (1).csv":
        set_mapping(
            "source_dictionary",
            column_key,
            "high",
            "Dictionary metadata field; these definitions describe its own 48 records and do not match any other provided dataset column.",
        )
        return result

    if dataset_key == "crop_recommendation.csv":
        direct = {
            "N": ("nitrogen_source_value", "Nitrogen units are undocumented."),
            "P": ("phosphorus_source_value", "Phosphorus units are undocumented."),
            "K": ("potassium_source_value", "Potassium units are undocumented."),
            "temperature": ("temperature_source_value", "Temperature unit is undocumented; do not assume Celsius."),
            "humidity": ("humidity_source_value", "Humidity unit/scale is undocumented."),
            "ph": ("ph_source_value", "pH is not defined by the accompanying source dictionary."),
            "rainfall": ("rainfall_source_value", "Rainfall unit and accumulation period are undocumented."),
            "label": ("raw_label", "Preserve exact recommendation label; not validated ground truth and no crop taxonomy was supplied."),
        }
        target, note = direct.get(
            column_key,
            ("", "No target mapping."),
        )
        set_mapping(
            "crop_recommendation_observations",
            target,
            "low",
            note,
            transformation="direct value copy only; blocked from unit normalization",
            unit_conversion="unresolved",
        )
        return result

    if dataset_key == "district wise rainfall normal.csv":
        if column_key == "STATE_UT_NAME":
            set_mapping("locations", "state", "low", "Candidate text match only; source names differ from the DBF reference and no official crosswalk is provided.")
        elif column_key == "DISTRICT":
            set_mapping("locations", "district", "low", "Candidate text match only; 232 of 641 state/district pairs do not match the DBF names exactly after case/whitespace normalization.")
        elif column_key in MONTHS:
            set_mapping(
                "rainfall_normals",
                "normal_rainfall_mm",
                "low",
                f"{MONTHS[column_key]} normal candidate. Source file does not state units, reference period, or method; retain the raw month and value until documented.",
                transformation="wide-to-long candidate; not executed",
                unit_conversion="unresolved",
            )
        elif column_key == "ANNUAL" or column_key in ("Jan-Feb", "Mar-May", "Jun-Sep", "Oct-Dec"):
            set_mapping("rainfall_normals", "", "low", "Aggregate column overlaps the monthly totals; methodology and inclusion rules are undocumented, so do not sum it with monthly values.")
        return result

    if dataset_key == "rainfall in india 1901-2015.csv":
        if column_key == "SUBDIVISION":
            set_mapping("locations", "geographic_unit", "low", "Meteorological subdivision, not district; no verified subdivision-to-location crosswalk was supplied.")
        elif column_key == "YEAR":
            set_mapping("climate", "year", "medium", "Direct year field; source does not define whether this is calendar or agricultural year.")
        elif column_key in MONTHS:
            set_mapping("climate", "rainfall_mm", "low", f"{MONTHS[column_key]} rainfall candidate; unit absent from source and the provided dictionary does not cover this dataset.", "wide-to-long candidate; not executed", "unresolved")
        elif column_key == "ANNUAL" or column_key in ("Jan-Feb", "Mar-May", "Jun-Sep", "Oct-Dec"):
            set_mapping("climate", "", "low", "Annual/season aggregate. Unit, method, and relation to monthly values need source documentation; avoid double counting.")
        return result

    if dataset_key == "india_rainfall_crop_yield_2014_2024.csv":
        targets = {
            "Record_ID": ("source_record_id", "medium", "Source row identifier; retain as supplied."),
            "State": ("state", "low", "Text candidate only; unmatched source geography must remain unresolved."),
            "District": ("district", "low", "Text candidate only; 12 of 40 distinct state/district pairs lack an exact DBF name match."),
            "Year": ("year", "high", "Year is explicitly present. Crop-year/calendar-year methodology is not stated."),
            "Season": ("season", "medium", "Preserve source season labels; no calendar boundaries are supplied."),
            "Crop_Type": ("raw_crop_name", "low", "Preserve source crop label. Do not equate aggregate labels such as Pulses/Millets with named crops."),
            "Rainfall_mm": ("rainfall_mm", "medium", "Unit is declared by the source column name; reference period/method is not documented."),
            "Avg_Temperature_C": ("temperature_c", "medium", "Unit is declared by source column name; averaging period/method is not documented."),
            "Humidity_percent": ("humidity_pct", "medium", "Unit is declared by source column name; measurement method is not documented."),
            "Soil_Type": ("soil_type_source", "low", "Categorical source text; no soil taxonomy or crosswalk."),
            "Irrigation_Type": ("irrigation_type_source", "low", "Categorical source text; no controlled-vocabulary definition."),
            "Fertilizer_Used_kg": ("fertilizer_source_value", "low", "Column names kilograms, but per-record/per-area basis and fertilizer definition are absent."),
            "Pesticide_Used_kg": ("pesticide_source_value", "low", "Column names kilograms, but per-record/per-area basis and pesticide definition are absent."),
            "Cultivated_Area_hectares": ("area_hectare", "medium", "Unit is declared by source column name; surveyed area methodology is not documented."),
            "Yield_ton_per_hectare": ("yield_source_value", "low", "Source says ton/ha but does not define ton; cannot map to canonical tonnes/ha without clarification."),
            "Market_Price_per_ton": ("market_price_source_value", "low", "Currency is absent and ton basis, reference date, and price methodology are undefined."),
            "Farmer_Profit_INR": ("profit_inr_source_value", "low", "Currency is named, but profit formula, period, and cost coverage are undocumented."),
        }
        target, confidence, note = targets.get(
            column_key, ("", "low", "No verified mapping.")
        )
        set_mapping(
            "crop_yield",
            target,
            confidence,
            note,
            transformation="direct copy only; canonical import blocked pending methodology",
            unit_conversion="none" if confidence == "medium" and column_key in ("Rainfall_mm", "Avg_Temperature_C", "Humidity_percent", "Cultivated_Area_hectares") else "unresolved",
        )
        return result

    if dataset_key.startswith("datafile") and dataset_key.endswith(".xls"):
        targets = {
            "Date": ("observed_on", "low", "Date is present as a string and parseable; measurement cadence and source period are undocumented."),
            "State Name": ("state", "low", "Text candidate only; no authoritative crosswalk; source names are not consistently formatted."),
            "DistrictName": ("district", "low", "Text candidate only; exact DBF matches are incomplete; preserve raw spelling."),
            "Average Soilmoisture Level (at 15cm)": ("soil_moisture_level_source_value", "low", "Unit, scale, and definition are undocumented; depth label preserved."),
            "Average SoilMoisture Volume (at 15cm)": ("soil_moisture_volume_source_value", "low", "Unit and calculation are undocumented; do not infer volume units from values."),
            "Aggregate Soilmoisture Percentage (at 15cm)": ("soil_moisture_percentage_source_value", "low", "Percentage definition and denominator are undocumented."),
            "Volume Soilmoisture percentage (at 15cm)": ("soil_moisture_volume_percentage_source_value", "low", "Percentage definition and denominator are undocumented."),
        }
        target, confidence, note = targets.get(
            column_key, ("", "low", "No verified mapping.")
        )
        set_mapping(
            "soil_observations",
            target,
            confidence,
            note + " XLS integrity warning: xlrd strict parse reports workbook corruption; values were read only using its salvage option.",
            transformation="direct copy only; canonical import blocked pending source definitions",
            unit_conversion="unresolved",
        )
        return result

    if dataset_key == "output.dbf":
        targets = {
            "objectid": ("source_feature_id", "medium", "DBF attribute key; retain as supplied."),
            "statecode": ("state_code_source", "low", "Code field lacks an accompanying field definition/codebook."),
            "statename": ("state", "medium", "Direct DBF state text; geography cross-source matches are exact normalized text only."),
            "state_ut": ("state_or_ut_type", "low", "Source category; no controlled-vocabulary definition."),
            "distcode": ("district_code_source", "low", "Code field lacks an accompanying field definition/codebook."),
            "distname": ("district", "medium", "Direct DBF district text; do not treat as verified geometry while output.shp is absent."),
            "distarea": ("district_area_source_value", "low", "Area unit and measurement method are undocumented."),
            "totalpopul": ("population_source_value", "low", "Population reference year/method are undocumented."),
            "totalhh": ("households_source_value", "low", "Household definition and reference year are undocumented."),
            "totpopmale": ("male_population_source_value", "low", "Population reference year/method are undocumented."),
            "totpopfema": ("female_population_source_value", "low", "Population reference year/method are undocumented."),
            "st_areasha": ("shape_area_source_value", "low", "Geometry-derived area cannot be validated without the missing .shp; unit/CRS method is not independently verified."),
            "st_lengths": ("shape_length_source_value", "low", "Geometry-derived perimeter cannot be validated without the missing .shp; unit/CRS method is not independently verified."),
        }
        target, confidence, note = targets.get(
            column_key, ("", "low", "No verified mapping.")
        )
        set_mapping("locations", target, confidence, note, unit_conversion="unresolved")
        return result

    return result


def field_profiles() -> pd.DataFrame:
    path = VALIDATION / "source_data_profile.csv"
    if not path.exists():
        raise FileNotFoundError("Run profile_sources.py before building mappings.")
    return pd.read_csv(path, keep_default_na=False)


def dataset_metrics() -> tuple[dict[str, dict[str, Any]], list[dict[str, str]]]:
    profiles = field_profiles()
    summaries: dict[str, dict[str, Any]] = {}
    for dataset, frame in profiles.groupby("source_dataset"):
        summaries[dataset] = {
            "rows": int(frame["rows"].iloc[0]),
            "columns": int(frame["columns"].iloc[0]),
            "missing_cells": int(pd.to_numeric(frame["null_count"]).sum()),
            "duplicate_rows": int(pd.to_numeric(frame["duplicate_rows_dataset"]).iloc[0]),
            "flagged_cells": int(pd.to_numeric(frame["suspicious_count"]).sum()),
        }

    dbf_path = RAW / "gis" / "output.dbf"
    if not dbf_path.exists():
        return summaries, []
    boundary = pd.DataFrame(gpd.read_file(dbf_path))
    reference = {
        (normalize_name(row["statename"]), normalize_name(row["distname"]))
        for _, row in boundary.iterrows()
    }
    district_references: dict[str, set[tuple[str, str]]] = {}
    for pair in reference:
        district_references.setdefault(pair[1], set()).add(pair)
    tests: list[tuple[str, pd.DataFrame, str, str]] = [
        (
            "district wise rainfall normal.csv",
            pd.read_csv(RAW / "district wise rainfall normal.csv", keep_default_na=False),
            "STATE_UT_NAME",
            "DISTRICT",
        )
    ]
    for path in sorted(RAW.glob("*.xls")):
        workbook = xlrd.open_workbook(
            str(path), on_demand=True, ignore_workbook_corruption=True
        )
        sheet = workbook.sheet_by_index(0)
        frame = pd.DataFrame(
            [sheet.row_values(index) for index in range(1, sheet.nrows)],
            columns=sheet.row_values(0),
        )
        workbook.release_resources()
        tests.append((path.name, frame, "State Name", "DistrictName"))
    tests.append(
        (
            "india_rainfall_crop_yield_2014_2024.csv",
            pd.read_csv(RAW / "india_rainfall_crop_yield_2014_2024.csv", keep_default_na=False),
            "State",
            "District",
        )
    )
    match_rows: list[dict[str, str]] = []
    audit_rows: list[dict[str, Any]] = []
    for filename, frame, state_column, district_column in tests:
        pairs = [
            (normalize_name(state), normalize_name(district))
            for state, district in zip(frame[state_column], frame[district_column])
        ]
        matched = [pair in reference for pair in pairs]
        unique_pairs = set(pairs)
        matched_unique = sum(pair in reference for pair in unique_pairs)
        pair_counts = pd.Series(pairs).value_counts().to_dict()
        raw_names: dict[tuple[str, str], tuple[str, str]] = {}
        for state, district in zip(frame[state_column], frame[district_column]):
            pair = (normalize_name(state), normalize_name(district))
            raw_names.setdefault(pair, (safe_text(state), safe_text(district)))
        for pair in sorted(unique_pairs):
            is_matched = pair in reference
            possible_same_district = sorted(
                f"{state} / {district}"
                for state, district in district_references.get(pair[1], set())
                if state != pair[0]
            )
            raw_state, raw_district = raw_names[pair]
            audit_rows.append(
                {
                    "source_dataset": filename,
                    "source_state_raw": raw_state,
                    "source_district_raw": raw_district,
                    "normalized_state": pair[0],
                    "normalized_district": pair[1],
                    "source_record_count": int(pair_counts[pair]),
                    "exact_state_district_match": is_matched,
                    "same_district_other_state_candidates": json.dumps(
                        possible_same_district, ensure_ascii=False
                    ),
                    "join_performed": False,
                }
            )
        match_rows.append(
            {
                "dataset": filename,
                "rows": str(len(frame)),
                "matched_rows": str(sum(matched)),
                "row_match_pct": f"{(sum(matched) / len(frame) * 100):.2f}" if frame.shape[0] else "0",
                "distinct_state_district_pairs": str(len(unique_pairs)),
                "matched_distinct_pairs": str(matched_unique),
                "pair_match_pct": f"{(matched_unique / len(unique_pairs) * 100):.2f}" if unique_pairs else "0",
            }
        )
    pd.DataFrame(audit_rows).to_csv(
        VALIDATION / "geography_match_audit.csv", index=False
    )
    return summaries, match_rows


def crop_diagnostics() -> dict[str, Any]:
    recommendations = pd.read_csv(RAW / "Crop_recommendation.csv")
    yield_data = pd.read_csv(RAW / "india_rainfall_crop_yield_2014_2024.csv")
    labels = sorted(set(recommendations["label"].astype(str)))
    types = sorted(set(yield_data["Crop_Type"].astype(str)))
    rec_norm = {normalize_name(value) for value in labels}
    yield_norm = {normalize_name(value) for value in types}
    exact_overlap = sorted(rec_norm & yield_norm)
    duplicates = int(
        yield_data.duplicated(
            ["State", "District", "Year", "Season", "Crop_Type"]
        ).sum()
    )
    return {
        "recommendation_labels": labels,
        "yield_crop_labels": types,
        "exact_casefold_crop_overlap": exact_overlap,
        "yield_duplicate_observation_keys": duplicates,
    }


def write_mapping() -> pd.DataFrame:
    profiles = field_profiles()
    mappings = []
    for _, row in profiles.iterrows():
        mapping = mappings_for(row["source_dataset"], row["column_name"])
        mappings.append(
            {
                "source_dataset": row["source_dataset"],
                "source_column": row["column_name"],
                **mapping,
            }
        )
    result = pd.DataFrame(
        mappings,
        columns=[
            "source_dataset",
            "source_column",
            "canonical_table",
            "canonical_column",
            "transformation",
            "unit_conversion",
            "confidence",
            "notes",
        ],
    )
    METADATA.mkdir(parents=True, exist_ok=True)
    result.to_csv(METADATA / "dataset_mapping.csv", index=False)
    return result


def write_dictionary_review() -> None:
    path = RAW / "DATA_DICTIONARY (1).csv"
    dictionary = pd.read_csv(path, keep_default_na=False)
    profiles = field_profiles()
    other_columns = {
        row["column_name"]
        for _, row in profiles.iterrows()
        if row["source_dataset"] != path.name
    }
    defined = set(dictionary["column"].astype(str))
    overlap = sorted(defined & other_columns)
    lines = [
        "# Source Data Dictionary Review",
        "",
        f"- Dictionary file: `data/raw/{path.name}`",
        f"- Definition records: {len(dictionary)}",
        f"- Dictionary metadata columns: {', '.join(dictionary.columns)}",
        f"- Exact source-field overlap with the other supplied tabular files: {len(overlap)}",
        f"- Dictionary-stated source record count: {dictionary['non_null'].iloc[0] if not dictionary.empty else 'unknown'} (describes its referenced source, which is not among the supplied files)",
        "",
        "The dictionary describes fields such as `district_key`, `Dist_LGD`, `crop_year`, district centroids, soil properties, NASA POWER seasonal weather, and dominant crop/yield labels. None of those field names occurs in the other supplied datasets. The file therefore does not define units or semantics for the recommendation CSV, yield CSV, rainfall files, Excel soil-moisture files, or DBF fields. Its definitions and expected ranges are preserved, not transferred to unrelated columns.",
        "",
        "Documented examples retained as written:",
        "",
        "- `district_key`: Census-2011 state code plus district code; example `09_146`.",
        "- `crop_year`: agricultural year Y means Y/Y+1 for the dictionary's own dataset.",
        "- SoilGrids variables specify depth intervals and units in their field definitions.",
        "- NASA POWER weather variables specify seasonal or June-to-May annual windows.",
        "- `dominant_yield` is explicitly marked as mixed source units with 45 blanks in the dictionary's own dataset.",
        "",
        "These statements are not used to impute missing units, years, location codes, or crop mappings in other files.",
    ]
    (METADATA / "source_dictionary_review.md").write_text(
        "\n".join(lines) + "\n", encoding="utf-8"
    )


def update_project_inventory() -> None:
    inventory_path = METADATA / "dataset_inventory.csv"
    classification_path = METADATA / "dataset_classification.csv"
    existing_inventory = pd.read_csv(inventory_path, keep_default_na=False)
    existing_classification = pd.read_csv(
        classification_path, keep_default_na=False
    )
    existing_inventory = existing_inventory[
        ~existing_inventory["dataset_id"].astype(str).str.startswith("source_")
    ]
    existing_classification = existing_classification[
        ~existing_classification["dataset_id"].astype(str).str.startswith("source_")
    ]
    source_inventory = pd.read_csv(
        VALIDATION / "source_inventory.csv", keep_default_na=False
    )
    profiles = field_profiles()

    previous_raw_directory = existing_inventory[
        existing_inventory["dataset_id"] == "local_raw_datasets_none"
    ]
    if not previous_raw_directory.empty:
        replacement = previous_raw_directory.iloc[0].to_dict()
        replacement.update(
            dataset_id="local_raw_datasets",
            filename="data/raw/",
            file_type="Directory",
            file_size=int(
                pd.to_numeric(source_inventory["bytes"], errors="coerce").fillna(0).sum()
            ),
            row_count="",
            column_count="",
            columns="",
            geographic_level="Multiple; see individual sources",
            time_period="Multiple/undocumented; see individual sources",
            likely_purpose="Immutable copies of project-provided agricultural sources",
            source="Project workspace",
            status="INGESTED",
            notes="Source files copied byte-for-byte; see per-file inventory. output.shp is missing.",
        )
        existing_inventory = existing_inventory[
            existing_inventory["dataset_id"] != "local_raw_datasets_none"
        ]
        existing_inventory = pd.concat(
            [existing_inventory, pd.DataFrame([replacement])],
            ignore_index=True,
        )

    inventory_rows = []
    classification_rows = []
    existing_ids = set(existing_inventory["dataset_id"].astype(str))
    classified_ids = set(existing_classification["dataset_id"].astype(str))
    for _, source in source_inventory.iterrows():
        relative = str(source["expected_path"])
        slug = re.sub(r"[^a-z0-9]+", "_", relative.lower()).strip("_")
        dataset_id = f"source_{slug}"
        if dataset_id not in existing_ids:
            tabular = profiles[profiles["source_dataset"] == Path(relative).name]
            row_count = source["rows"]
            column_count = source["columns"]
            columns = source["column_names"]
            time_period = "Not documented"
            if relative == "rainfall in india 1901-2015.csv":
                time_period = "1901-2015 (YEAR; calendar/observation basis not defined)"
            elif relative == "india_rainfall_crop_yield_2014_2024.csv":
                time_period = "2014-2024 (Year; crop-year basis not defined)"
            elif relative.startswith("datafile") and relative.endswith(".xls"):
                time_period = "2020 dates; strict workbook parse fails, read through salvage option"
            elif relative == "district wise rainfall normal.csv":
                time_period = "Rainfall normal reference period not stated"
            elif relative == "Crop_recommendation.csv":
                time_period = "No date/time field"
            elif relative == "DATA_DICTIONARY (1).csv":
                time_period = "Dictionary describes another dataset; source time coverage not applicable"
            elif relative == "gis/output.dbf":
                time_period = "No observation year identified"
            if relative == "Crop_recommendation.csv":
                geographic_level = "None stated"
                purpose = "Crop recommendation features and raw labels; not validated ground truth"
                category = "CROP_RECOMMENDATION; REFERENCE"
            elif relative == "DATA_DICTIONARY (1).csv":
                geographic_level = "District in separate documented source"
                purpose = "48-field dictionary for a dataset not supplied in this source bundle"
                category = "METADATA; DATA_DICTIONARY"
            elif relative.startswith("datafile") and relative.endswith(".xls"):
                geographic_level = "State/district text"
                purpose = "15 cm soil-moisture attributes; units/methodology unresolved"
                category = "SOIL; TIME_SERIES"
            elif relative == "district wise rainfall normal.csv":
                geographic_level = "State/district text"
                purpose = "Monthly, seasonal, and annual rainfall normal values"
                category = "RAINFALL; NORMALS"
            elif relative == "india_rainfall_crop_yield_2014_2024.csv":
                geographic_level = "State/district text"
                purpose = "Year/season/crop rainfall, yield, and farm metrics"
                category = "CROP_YIELD; CLIMATE; AGRICULTURE"
            elif relative == "rainfall in india 1901-2015.csv":
                geographic_level = "Meteorological subdivision"
                purpose = "Monthly, seasonal, and annual rainfall series"
                category = "RAINFALL; TIME_SERIES"
            elif relative == "gis/output.dbf":
                geographic_level = "District attributes; geometry missing"
                purpose = "District codes/names and demographic/area attributes"
                category = "GEOGRAPHY; ATTRIBUTE_TABLE"
            else:
                geographic_level = "GIS sidecar component"
                purpose = "Incomplete shapefile bundle component"
                category = "GIS; METADATA"
            inventory_rows.append(
                {
                    "dataset_id": dataset_id,
                    "filename": relative,
                    "file_type": Path(relative).suffix.lstrip(".").upper() or "GIS",
                    "file_size": source["bytes"],
                    "row_count": row_count,
                    "column_count": column_count,
                    "columns": columns,
                    "geographic_level": geographic_level,
                    "time_period": time_period,
                    "likely_purpose": purpose,
                    "source": f"Project-provided file; original located at backend/{relative.removeprefix('gis/') if relative.startswith('gis/') else relative}; publisher/source citation not supplied.",
                    "status": "MISSING" if str(source["found"]).lower() == "false" else "PROFILED",
                    "notes": source["notes"],
                }
            )
            existing_ids.add(dataset_id)
        else:
            category = ""
        if dataset_id not in classified_ids:
            if not category:
                if relative == "output.shp":
                    category = "GIS; MISSING_REQUIRED_COMPONENT"
                else:
                    category = "GIS; METADATA"
            classification_rows.append(
                {
                    "dataset_id": dataset_id,
                    "category": category,
                    "rationale": f"Classification based on source filename and observed columns only; semantics and provenance remain subject to the issue register. Source path: data/raw/{relative}.",
                }
            )
            classified_ids.add(dataset_id)

    if inventory_rows:
        existing_inventory = pd.concat(
            [existing_inventory, pd.DataFrame(inventory_rows)],
            ignore_index=True,
        )
    if classification_rows:
        existing_classification = pd.concat(
            [existing_classification, pd.DataFrame(classification_rows)],
            ignore_index=True,
        )
    existing_inventory.to_csv(inventory_path, index=False)
    existing_classification.to_csv(classification_path, index=False)


def write_issues(
    summaries: dict[str, dict[str, Any]],
    matches: list[dict[str, str]],
    crop_info: dict[str, Any],
) -> list[dict[str, str]]:
    rainfall_match = next(m for m in matches if m["dataset"].startswith("district wise"))
    yield_match = next(m for m in matches if m["dataset"].startswith("india_"))
    issues = [
        ("ISS-001", "workspace", "source_files", "The requested GIS shapefile `output.shp` is missing. The .dbf, .shx, .prj, and .cpg sidecars are present, but without .shp geometry, CRS assignment to features, geometry type, feature count from shapes, and geometry validity cannot be verified.", "BLOCKER", "OPEN", "Obtain the original output.shp that corresponds to these sidecars; do not fabricate GeoJSON."),
        ("ISS-002", "datafile.xls|datafile (1).xls|datafile (2).xls", "workbook_integrity", "All three files fail xlrd strict parsing with a workbook corruption error. Their sheets/rows were readable only with ignore_workbook_corruption=True; raw files remain untouched.", "HIGH", "OPEN", "Obtain clean original workbooks or confirm their provenance and validate row counts against the producer before canonical use."),
        ("ISS-003", "DATA_DICTIONARY (1).csv", "dictionary_scope", "The dictionary has 48 definitions but zero exact column-name overlap with all other supplied datasets; it describes a separate model-input dataset.", "BLOCKER", "OPEN", "Provide data dictionaries and methodology for each supplied dataset; do not transfer the existing dictionary's units or definitions."),
        ("ISS-004", "district wise rainfall normal.csv", "rainfall_units_period", "Monthly and aggregate rainfall values have no stated unit, normal/reference period, or calculation methodology in the file or applicable dictionary.", "BLOCKER", "OPEN", "Obtain the source metadata before assigning mm, time period, or producing canonical rainfall normals."),
        ("ISS-005", "rainfall in india 1901-2015.csv", "rainfall_units_geography", "The file has annual/monthly values by meteorological subdivision, but no unit documentation or crosswalk to district locations; 134 cells are blank.", "BLOCKER", "OPEN", "Obtain source units and an authoritative subdivision crosswalk; retain missing values and do not infer district-level rainfall."),
        ("ISS-006", "india_rainfall_crop_yield_2014_2024.csv", "geographic_match", f"After case/whitespace-only comparison against DBF state/district names, {yield_match['matched_distinct_pairs']} of {yield_match['distinct_state_district_pairs']} distinct pairs match ({yield_match['pair_match_pct']}%); do not use fuzzy district joins.", "HIGH", "OPEN", "Provide authoritative state/district codes or approved crosswalk for unmatched locations."),
        ("ISS-007", "district wise rainfall normal.csv", "geographic_match", f"After case/whitespace-only comparison against DBF state/district names, {rainfall_match['matched_distinct_pairs']} of {rainfall_match['distinct_state_district_pairs']} pairs match ({rainfall_match['pair_match_pct']}%); remaining names are unresolved.", "HIGH", "OPEN", "Provide an authoritative geography crosswalk; preserve source spellings until reviewed."),
        ("ISS-008", "datafile.xls|datafile (1).xls|datafile (2).xls", "soil_moisture_units", "The Excel headers provide 15 cm depth labels but no units, denominator/method for the percentage fields, sensor/model definition, or full date coverage documentation.", "BLOCKER", "OPEN", "Obtain the measurement specification and provenance before unit normalization or combining workbook rows."),
        ("ISS-009", "Crop_recommendation.csv", "recommendation_methodology", "The dataset contains 2,200 feature rows and 22 recommendation labels, but no field units, sample provenance, geographic/time context, or validation methodology. Labels are not scientific suitability ground truth.", "BLOCKER", "OPEN", "Keep labels verbatim as a reference signal; request original dataset documentation and validation evidence."),
        ("ISS-010", "Crop_recommendation.csv|india_rainfall_crop_yield_2014_2024.csv", "crop_aliases", f"The files contain {len(crop_info['recommendation_labels'])} and {len(crop_info['yield_crop_labels'])} distinct raw crop labels respectively, with only {len(crop_info['exact_casefold_crop_overlap'])} exact case-folded overlaps ({', '.join(crop_info['exact_casefold_crop_overlap']) or 'none'}). Similar labels such as aggregate crop groups are not merged.", "HIGH", "OPEN", "Supply an authoritative crop taxonomy and source-specific alias decisions; preserve raw labels."),
        ("ISS-011", "india_rainfall_crop_yield_2014_2024.csv", "yield_definition", "Yield_ton_per_hectare does not define whether ton is metric or another unit; market price has no currency, reference date, or price methodology, while profit formula is undocumented.", "BLOCKER", "OPEN", "Provide unit conventions and yield/price/profit calculation methodology before mapping to canonical units."),
        ("ISS-012", "india_rainfall_crop_yield_2014_2024.csv", "duplicate_observation_key", f"{crop_info['yield_duplicate_observation_keys']} rows repeat the (State, District, Year, Season, Crop_Type) key although Record_ID differs; this is not an exact-row duplicate.", "HIGH", "OPEN", "Confirm whether repeated keys represent legitimate separate observations or data duplication; do not deduplicate automatically."),
        ("ISS-013", "rainfall in india 1901-2015.csv|india_rainfall_crop_yield_2014_2024.csv|datafile*.xls", "geographic_level", "Sources use meteorological subdivisions, districts, and state/district labels at different temporal/administrative levels. No complete authoritative crosswalk is available.", "HIGH", "OPEN", "Retain geographic level and source identifiers; join only through an approved crosswalk."),
        ("ISS-014", "datafile.xls|datafile (1).xls|datafile (2).xls|rainfall in india 1901-2015.csv|india_rainfall_crop_yield_2014_2024.csv", "time_semantics", "Sources use parsed daily-looking soil dates in 2020, calendar YEAR values 1901-2015 and 2014-2024, and no shared observation-window definitions. The dictionary's crop_year Y/Y+1 definition applies to a different dataset.", "HIGH", "OPEN", "Obtain each source's temporal definitions; do not reinterpret calendar years as crop years."),
        ("ISS-015", "output.dbf", "gis_geometry", "The DBF contains 693 district attribute rows and code/name/area fields; the missing .shp prevents checking feature count, geometry type, geometry validity, and spatial alignment. The .prj text declares a WGS 84 geographic coordinate system but cannot be verified against shapes.", "BLOCKER", "OPEN", "Restore the complete shapefile set and its source documentation before generating GeoJSON or coordinates."),
        ("ISS-016", "district wise rainfall normal.csv|rainfall in india 1901-2015.csv", "rainfall_aggregates", "Both files contain monthly values and precomputed annual/season aggregates; relationships, leap-year handling, and aggregate methodology are undocumented.", "HIGH", "OPEN", "Do not sum or combine monthly and aggregate columns until definitions are documented."),
        ("ISS-017", "data/processed|data/final", "canonical_outputs", "Only the source-file registry and explicitly unvalidated crop-recommendation reference copy are emitted. No canonical climate, rainfall, soil, yield, crops, locations, or GIS observation datasets are created because source definitions, units, geography crosswalks, crop taxonomy, and GIS geometry remain unresolved.", "BLOCKER", "OPEN", "Resolve the listed source issues, rerun mapping review, then enable only validated transformations."),
    ]
    return [
        dict(
            zip(
                ("issue_id", "dataset_id", "field", "issue", "severity", "status", "recommended_action"),
                row,
            )
        )
        for row in issues
    ]


def write_mapping_diagnostics(mapping: pd.DataFrame, matches: list[dict[str, str]]) -> None:
    (VALIDATION / "geographic_match_summary.json").write_text(
        json.dumps(matches, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    crop_info = crop_diagnostics()
    (VALIDATION / "crop_label_comparison.json").write_text(
        json.dumps(crop_info, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    issues = write_issues({}, matches, crop_info)
    pd.DataFrame(issues).to_csv(VALIDATION / "unresolved_issues.csv", index=False)
    mapping_summary = mapping.groupby("confidence").size().to_dict()
    (VALIDATION / "etl_mapping_summary.json").write_text(
        json.dumps(
            {
                "field_mapping_rows": len(mapping),
                "confidence_counts": mapping_summary,
                "source_columns_without_a_canonical_table": int(
                    (mapping["canonical_table"] == "").sum()
                ),
                "unit_conversions_left_unresolved": int(
                    (mapping["unit_conversion"] == "unresolved").sum()
                ),
                "final_datasets_created": ["sources.csv"],
                "processed_datasets_created": [
                    "crop_recommendation_reference.csv"
                ],
                "final_import_blocked": True,
            },
            indent=2,
            ensure_ascii=False,
        )
        + "\n",
        encoding="utf-8",
    )
    write_quality_report(mapping, issues, matches, crop_info)


def write_quality_report(
    mapping: pd.DataFrame,
    issues: list[dict[str, str]],
    matches: list[dict[str, str]],
    crop_info: dict[str, Any],
) -> None:
    inventory = pd.read_csv(
        VALIDATION / "source_inventory.csv", keep_default_na=False
    )
    profiles = field_profiles()
    data_profiles = profiles[
        profiles["source_dataset"] != "DATA_DICTIONARY (1).csv"
    ]
    summaries = list(data_profiles.groupby("source_dataset"))
    total_cells = 0
    total_rows = 0
    total_nulls = 0
    total_duplicates = 0
    total_flagged = 0
    rows_by_source: list[str] = []
    for dataset, frame in summaries:
        row_count = int(frame["rows"].iloc[0])
        column_count = int(frame["columns"].iloc[0])
        missing = int(pd.to_numeric(frame["null_count"]).sum())
        duplicate_count = int(pd.to_numeric(frame["duplicate_rows_dataset"]).iloc[0])
        flagged_count = int(pd.to_numeric(frame["suspicious_count"]).sum())
        total_rows += row_count
        total_cells += row_count * column_count
        total_nulls += missing
        total_duplicates += duplicate_count
        total_flagged += flagged_count
        rows_by_source.append(
            f"| `{dataset}` | {row_count} | {column_count} | {missing} | {duplicate_count} | {flagged_count} |"
        )

    missing_files = inventory.loc[~inventory["found"].astype(bool), "expected_path"].tolist()
    found_files = inventory.loc[inventory["found"].astype(bool), "expected_path"].tolist()
    issues_open = sum(issue["status"] == "OPEN" for issue in issues)
    geo_lines = [
        "| `{dataset}` | {matched_rows}/{rows} ({row_match_pct}%) rows; {matched_distinct_pairs}/{distinct_state_district_pairs} ({pair_match_pct}%) distinct state/district pairs |".format(**row)
        for row in matches
    ]
    missing_pct = total_nulls / total_cells * 100 if total_cells else 0
    missing_text = ", ".join(f"`{path}`" for path in missing_files) or "None"
    found_text = ", ".join(f"`{path}`" for path in found_files) or "None"
    lines = [
        "# Final Data Quality Report",
        "",
        "## Scope and ingestion status",
        "",
        "Source files were copied from the pre-existing `backend/` directory into `data/raw/` without renaming or editing. SHA-256 parity is recorded in `data/validation/source_inventory.csv` and `raw_copy_verification.csv`. No Supabase connection, schema execution, write, or data import was performed.",
        "",
        f"- **Source files found:** {len(found_files)} — {found_text}.",
        f"- **Source files missing:** {len(missing_files)} — {missing_text}.",
        "- **Missing required GIS component:** `data/raw/gis/output.shp`; the shapefile set is incomplete.",
        "- **Available GIS attributes:** 693 records from `output.dbf`; `output.prj` declares WGS 84 geographic coordinates, but no geometry is available to verify.",
        "- **Excel integrity:** all three `.xls` workbooks fail strict xlrd parsing and were read only with its corruption-tolerant salvage option. Source bytes are unchanged.",
        "",
        "## Rows per source",
        "",
        "| Source dataset | Rows | Columns | Null cells | Exact duplicate rows | Schema/name-check flags |",
        "|---|---:|---:|---:|---:|---:|",
        *rows_by_source,
        f"| **Total observed data (excluding dictionary metadata)** | **{total_rows:,}** | — | **{total_nulls}** | **{total_duplicates}** | **{total_flagged}** |",
        "",
        "The separate dictionary has 48 definition records and 24 blank metadata statistics; those are not data observations. It states a non-null record count of 34,903 for its own referenced dataset, which is not among the supplied files.",
        "",
        "## Profiling and dictionary review",
        "",
        f"- Per-field profile: `{len(profiles)}` field rows in `data/validation/source_data_profile.csv`, including dtypes, null counts/rates, categorical values, numeric min/max, date coverage, geographic/crop indicators, unit hints, and conservative anomaly checks.",
        f"- Source-field mapping: `{len(mapping)}` rows in `data/metadata/dataset_mapping.csv`; each profiled field is listed. No unit conversions were applied.",
        "- Dictionary review: `data/metadata/source_dictionary_review.md`; its 48 field definitions have **0 exact column-name overlaps** with the other supplied tabular sources, so its units/definitions were not transferred.",
        "- Date/year ranges: see `source_data_profile.csv`. The rain series uses 1901–2015, yield file uses 2014–2024, and soil workbooks contain dates in 2020; those periods are not treated as a shared time basis.",
        "- District/state mismatch audit: `data/validation/geography_match_audit.csv` lists every unique state/district pair, exact normalized match result, occurrence count, and any same-district/different-state candidate. Candidates are diagnostic only; no joins were made.",
        "",
        "## Geography and crop reconciliation",
        "",
        "Only case-insensitive exact text matches after trimming/collapsing whitespace were counted; no alias, punctuation, transliteration, or fuzzy matching was applied. Match rates are not validation of the source geography.",
        "",
        "| Source | Exact matches against DBF names |",
        "|---|---|",
        *geo_lines,
        "",
        f"- Crop recommendation raw labels: {len(crop_info['recommendation_labels'])}; yield raw crop labels: {len(crop_info['yield_crop_labels'])}; exact case-folded overlap: {len(crop_info['exact_casefold_crop_overlap'])} ({', '.join(crop_info['exact_casefold_crop_overlap']) or 'none'}). See `data/validation/crop_label_comparison.json`.",
        f"- The yield source has {crop_info['yield_duplicate_observation_keys']} repeated `(State, District, Year, Season, Crop_Type)` keys despite unique Record_ID values; these are unresolved, not automatically deduplicated.",
        "",
        "## Missingness and row disposition",
        "",
        f"- **Data-cell missingness (excluding dictionary metadata):** {total_nulls:,}/{total_cells:,} = {missing_pct:.4f}%. Most missing cells are in DBF population attributes and historical rainfall; consult per-field profiles.",
        "- **Rows rejected:** 0. No observations were filtered or discarded. The recommendation reference copy only adds source-row provenance and a caution note; no feature values or labels are transformed.",
        f"- **Rows flagged by generic schema/name-derived numeric checks:** {total_flagged}. Separately, repeated yield observation keys and workbook integrity warnings remain unresolved issues; no arbitrary plausibility thresholds were applied.",
        f"- **Open unresolved issues:** {issues_open}, listed in `data/validation/unresolved_issues.csv`.",
        "",
        "## Canonical outputs and import decision",
        "",
        f"- **Canonical dataset created:** `data/final/sources.csv` contains {len(pd.read_csv(FINAL / 'sources.csv'))} provenance registry rows. It records local paths and source-file hashes; unknown publisher, license, URL, and publication year remain blank.",
        "- **Processed dataset created:** `data/processed/crop_recommendation_reference.csv` contains 2,200 rows with labels preserved verbatim, source IDs/row numbers, and an explicit unvalidated-reference notice. It is not imported as validated suitability ground truth.",
        "- **Other final observation datasets:** none. No fabricated or empty placeholders were emitted. No `geography.geojson` was produced because `output.shp` is absent.",
        "- **Safe to import:** **NO**.",
        "- **Why not:** missing shapefile geometry; three corrupt workbooks only salvage-readable; missing or inapplicable field dictionaries; undocumented rainfall and soil-moisture units/methodology; incomplete district crosswalks; distinct crop vocabularies; ambiguous yield ton definition and repeated observation keys; missing recommendation-dataset provenance/validation.",
        "",
        "Resolve the open issues, supply the missing source documentation and shapefile, review `data/metadata/dataset_mapping.csv`, and rerun `python scripts/etl/run_pipeline.py`. Raw sources remain preserved under `data/raw/`.",
    ]
    (VALIDATION / "final_quality_report.md").write_text(
        "\n".join(lines) + "\n", encoding="utf-8"
    )


def main() -> None:
    VALIDATION.mkdir(parents=True, exist_ok=True)
    METADATA.mkdir(parents=True, exist_ok=True)
    mapping = write_mapping()
    write_dictionary_review()
    update_project_inventory()
    summaries, matches = dataset_metrics()
    write_mapping_diagnostics(mapping, matches)
    print(f"Wrote {len(mapping)} source-field mappings.")
    print(f"Detected {len(matches)} exact geography match summaries.")
    print(f"Profile summaries: {json.dumps(summaries, sort_keys=True)}")


if __name__ == "__main__":
    main()
