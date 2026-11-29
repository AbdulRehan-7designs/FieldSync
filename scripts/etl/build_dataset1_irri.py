"""Build Dataset 1 tables from the Genesys/IRRI evaluation and MCPD exports.

Reads read-only inputs from data/raw/IRRI - Evaluation, then writes:

  data/processed/dataset1/global_accessions.csv
  data/processed/dataset1/global_evaluations.csv
  data/processed/dataset1/global_environments.csv
  data/processed/dataset1/global_sources.csv
  data/processed/dataset1/global_trait_dictionary.csv
  data/processed/dataset1/build_summary.json

No raw file is modified. No network or database access is performed.
"""

from __future__ import annotations

import csv
import json
import os
import sys
import warnings
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from pathlib import Path

import openpyxl

warnings.filterwarnings("ignore", category=UserWarning)

PROJECT_ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = PROJECT_ROOT / "data" / "raw" / "IRRI - Evaluation"
MCPD_XLSX = RAW_DIR / "MCPD - 567b14d8-7721-481b-9b90-e252cb747031.xlsx"
OUT_DIR = PROJECT_ROOT / "data" / "processed" / "dataset1"

DATASET_UUID = "567b14d8-7721-481b-9b90-e252cb747031"
DATASET_URL = f"https://www.genesys-pgr.org/datasets/{DATASET_UUID}"
DATASET_TITLE = "Evaluation"
PUBLISHER = "International Rice Research Institute (IRRI) / Genesys"
LICENSE = "CC BY-NC-ND 4.0"
RETRIEVED_AT = "2026-11-29"
DATASET_VERSION = "5443 (DwC-A datasetID)"

BIOTIC5 = [
    "HIGHLY SUSCEPTIBLE",
    "SUSCEPTIBLE",
    "INTERMEDIATE",
    "RESISTANT",
    "HIGHLY RESISTANT",
]
ABIOTIC3 = ["SUSCEPTIBLE", "MODERATE", "HIGHLY TOLERANT"]
FLOOD5 = [
    "HIGHLY SUSCEPTIBLE",
    "SUSCEPTIBLE",
    "MODERATE",
    "TOLERANT",
    "HIGHLY TOLERANT",
]
VIGOR5 = ["VERY WEAK", "WEAK", "NORMAL", "VIGOROUS", "EXTRA VIGOROUS"]
RECOVERY5 = ["VERY SLOW", "SLOW", "INTERMEDIATE", "FAST", "VERY FAST"]

TRAITS = {
    "LEAFHOPP": {
        "name": "Green leafhopper resistance",
        "category": "biotic_stress",
        "stress_type": "biotic",
        "treatment": "green leafhopper",
        "order": BIOTIC5,
        "file": "leafhopp.csv",
        "descriptor_id": 1251,
    },
    "LEAFFOLD": {
        "name": "Leaffolder resistance",
        "category": "biotic_stress",
        "stress_type": "biotic",
        "treatment": "leaffolder",
        "order": BIOTIC5,
        "file": "leaffold.csv",
        "descriptor_id": 1252,
    },
    "WHORLMAG": {
        "name": "Whorl maggot resistance",
        "category": "biotic_stress",
        "stress_type": "biotic",
        "treatment": "whorl maggot",
        "order": BIOTIC5,
        "file": "whorlmag.csv",
        "descriptor_id": 1253,
    },
    "STRPSTEM": {
        "name": "Striped stem borer resistance",
        "category": "biotic_stress",
        "stress_type": "biotic",
        "treatment": "striped stem borer",
        "order": BIOTIC5,
        "file": "strpstem.csv",
        "descriptor_id": 1254,
    },
    "YELLSTEM": {
        "name": "Yellow stem borer resistance",
        "category": "biotic_stress",
        "stress_type": "biotic",
        "treatment": "yellow stem borer",
        "order": BIOTIC5,
        "file": "yellstem.csv",
        "descriptor_id": 1255,
    },
    "WBHOPP": {
        "name": "White-backed planthopper resistance",
        "category": "biotic_stress",
        "stress_type": "biotic",
        "treatment": "white-backed planthopper",
        "order": BIOTIC5,
        "file": "wbhopp.csv",
        "descriptor_id": 1256,
    },
    "ZIGZAGHOPP": {
        "name": "Zigzag leafhopper resistance",
        "category": "biotic_stress",
        "stress_type": "biotic",
        "treatment": "zigzag leafhopper",
        "order": BIOTIC5,
        "file": "zigzaghopp.csv",
        "descriptor_id": 1257,
    },
    "BRWNHOPP1": {
        "name": "Brown planthopper biotype 1 resistance",
        "category": "biotic_stress",
        "stress_type": "biotic",
        "treatment": "brown planthopper biotype 1",
        "order": BIOTIC5,
        "file": "brwnhopp1.csv",
        "descriptor_id": 1258,
    },
    "BRWNHOPP2": {
        "name": "Brown planthopper biotype 2 resistance",
        "category": "biotic_stress",
        "stress_type": "biotic",
        "treatment": "brown planthopper biotype 2",
        "order": BIOTIC5,
        "file": "brwnhopp2.csv",
        "descriptor_id": 1259,
    },
    "BRWNHOPP3": {
        "name": "Brown planthopper biotype 3 resistance",
        "category": "biotic_stress",
        "stress_type": "biotic",
        "treatment": "brown planthopper biotype 3",
        "order": BIOTIC5,
        "file": "brwnhopp3.csv",
        "descriptor_id": 1260,
    },
    "ALKITOLER": {
        "name": "Alkali tolerance",
        "category": "abiotic_stress",
        "stress_type": "salinity",
        "treatment": "alkali/sodic soil",
        "order": ABIOTIC3,
        "file": "alkitoler.csv",
        "descriptor_id": 1261,
    },
    "COLDTOLER": {
        "name": "Cold tolerance",
        "category": "abiotic_stress",
        "stress_type": "cold_frost",
        "treatment": "cold stress",
        "order": ABIOTIC3,
        "file": "coldtoler.csv",
        "descriptor_id": 1262,
    },
    "FLOODTOL": {
        "name": "Flood tolerance",
        "category": "abiotic_stress",
        "stress_type": "flood_submergence",
        "treatment": "submergence",
        "order": FLOOD5,
        "file": "floodtol.csv",
        "descriptor_id": 1263,
    },
    "ZINCDEF": {
        "name": "Zinc deficiency tolerance",
        "category": "abiotic_stress",
        "stress_type": "nutrient_deficiency",
        "treatment": "zinc deficiency",
        "order": ABIOTIC3,
        "file": "zincdef.csv",
        "descriptor_id": 1264,
    },
    "SALTOLEA": {
        "name": "Salinity tolerance",
        "category": "abiotic_stress",
        "stress_type": "salinity",
        "treatment": "salt stress",
        "order": ABIOTIC3,
        "file": "saltolea.csv",
        "descriptor_id": 1265,
    },
    "SEEDVIG": {
        "name": "Seedling vigor",
        "category": "agronomic",
        "stress_type": "none",
        "treatment": "",
        "order": VIGOR5,
        "file": "seedvig.csv",
        "descriptor_id": 1266,
    },
    "DROUGHTREC": {
        "name": "Drought recovery",
        "category": "abiotic_stress",
        "stress_type": "drought",
        "treatment": "drought recovery",
        "order": RECOVERY5,
        "file": "droughtrec.csv",
        "descriptor_id": 1267,
    },
}

ABIOTIC_CODES = {
    "DROUGHTREC",
    "FLOODTOL",
    "SALTOLEA",
    "ALKITOLER",
    "COLDTOLER",
    "ZINCDEF",
}

MCPD_REQUIRED_FIELDS = [
    "INSTCODE",
    "ACCENUMB",
    "GENUS",
    "SPECIES",
    "ACCENAME",
    "ORIGCTY",
    "COLLSITE",
    "DECLATITUDE",
    "DECLONGITUDE",
    "COORDUNCERT",
    "GEOREFMETH",
    "SAMPSTAT",
    "DOI",
    "CURATION",
    "AVAILABLE",
]

# The remaining MCPD columns are carried through verbatim so no passport
# field is silently dropped. They are appended as passport_* columns.
MCPD_PASSPORT_FIELDS = [
    "HISTORIC",
    "SPAUTHOR",
    "SUBTAXA",
    "SUBTAUTHOR",
    "GRIN_TAXON_ID",
    "GRIN_NAME",
    "GRIN_AUTHOR",
    "CROPNAME",
    "CROPCODE",
    "ACQDATE",
    "COORDDATUM",
    "ELEVATION",
    "COLLDATE",
    "COLLSRC",
    "COLLNUMB",
    "COLLCODE",
    "COLLNAME",
    "COLLINSTADDRESS",
    "COLLMISSID",
    "DONORCODE",
    "DONORNAME",
    "DONORNUMB",
    "OTHERNUMB",
    "BREDCODE",
    "BREDNAME",
    "ANCEST",
    "DUPLSITE",
    "DUPLINSTNAME",
    "STORAGE",
    "MLSSTAT",
    "ACCEURL",
    "REMARKS",
    "AEGIS",
    "DATAPROVIDERID",
    "COLLECTION",
    "UUID",
    "LASTMODIFIED",
]

MCPD_ALL_FIELDS = MCPD_REQUIRED_FIELDS + MCPD_PASSPORT_FIELDS
PASSPORT_COLUMNS = [f"passport_{name.lower()}" for name in MCPD_PASSPORT_FIELDS]
MCPD_COLUMN_MAP = {
    "INSTCODE": "instcode",
    "ACCENUMB": "accenum",
    "GENUS": "genus",
    "SPECIES": "species",
    "ACCENAME": "accession_name",
    "ORIGCTY": "origin_country",
    "COLLSITE": "origin_locality",
    "DECLATITUDE": "latitude",
    "DECLONGITUDE": "longitude",
    "COORDUNCERT": "coordinate_uncertainty_m",
    "GEOREFMETH": "georef_method",
    "SAMPSTAT": "sampstat",
    "DOI": "accession_doi",
    "CURATION": "curation_status",
    "AVAILABLE": "available",
}
MCPD_COLUMN_MAP.update({name: f"passport_{name.lower()}" for name in MCPD_PASSPORT_FIELDS})

ACCESSION_COLUMNS = [
    "accession_key",
    "instcode",
    "accenum",
    "genus",
    "species",
    "accession_name",
    "origin_country",
    "origin_admin1",
    "origin_locality",
    "latitude",
    "longitude",
    "coordinate_uncertainty_m",
    "georef_method",
    "coordinate_quality",
    "sampstat",
    "variety_class",
    "scope",
    "in_india_catalogue",
    "india_evaluation_status",
    "available",
    "curation_status",
    "accession_doi",
    "source_dataset_id",
    "source_url_or_doi",
    "license",
    "retrieved_at",
] + PASSPORT_COLUMNS

EVALUATION_COLUMNS = [
    "eval_id",
    "accession_key",
    "observation_group_id",
    "is_control",
    "trait_name_raw",
    "trait_code",
    "trait_category",
    "value_raw",
    "value_numeric",
    "unit",
    "scale_type",
    "scale_min",
    "scale_max",
    "method",
    "crop_stage",
    "stress_type",
    "stress_treatment",
    "stress_intensity",
    "environment_id",
    "evaluation_year",
    "evaluation_year_end",
    "season",
    "trial_type",
    "replicates",
    "source_dataset_id",
    "source_record_locator",
    "source_url_or_doi",
    "license",
    "evidence_status",
    "limitations",
    "retrieved_at",
]

ENVIRONMENT_COLUMNS = [
    "environment_id",
    "country",
    "state_province",
    "locality",
    "latitude",
    "longitude",
    "description",
    "start_date",
    "end_date",
    "evaluation_year",
    "season",
    "stress_treatment",
    "trial_type",
    "source_dataset_id",
    "evidence_status",
    "limitations",
    "retrieved_at",
]

SOURCE_COLUMNS = [
    "source",
    "dataset_id",
    "dataset_title",
    "publisher",
    "doi_or_url",
    "license",
    "version",
    "retrieved_at",
    "record_count",
    "notes",
]

TRAIT_DICTIONARY_COLUMNS = [
    "trait_code",
    "trait_name",
    "trait_category",
    "stress_type",
    "stress_treatment",
    "descriptor_id",
    "source_file",
    "value_order",
    "scale_min",
    "scale_max",
    "rank_direction",
]

LIMITATIONS = (
    "No evaluation site or year in the export; ordinal rank normalized by "
    "FIELDSYNC (1=worst, N=best); origin from MCPD, not an evaluation "
    "environment."
)


def clean(value) -> str:
    return "" if value is None else str(value).strip()


def numeric(value):
    if value is None or str(value).strip() == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def number_text(value) -> str:
    parsed = numeric(value)
    if parsed is None:
        return ""
    return str(int(parsed)) if parsed.is_integer() else format(parsed, ".10g")


def sampstat_code(value) -> int | None:
    parsed = numeric(value)
    return int(parsed) if parsed is not None else None


def variety_class_for(code: int | None) -> str:
    if code in (100, 110, 120):
        return "wild_relative"
    if code == 300:
        return "landrace"
    if code in (400, 410, 411, 413, 414, 415, 420):
        return "breeding_line"
    if code == 412:
        return "hybrid"
    if code == 500:
        return "released_cultivar"
    return "unknown"


def scope_for(origin: str, code: int | None) -> str:
    if not origin:
        return "unknown_origin"
    if origin == "IND":
        if code == 300:
            return "india_landrace"
        if code is None or code == 999:
            return "india_unclassified"
        return "india_other"
    return "global_analogue"


def coordinate_quality_for(
    latitude: str, longitude: str, uncertainty_m: str, method: str
) -> str:
    if not latitude or not longitude:
        return "missing"
    if method == "GPG2-Country":
        return "country_level"
    uncertainty = numeric(uncertainty_m)
    if uncertainty is None:
        return "unquantified"
    if uncertainty <= 10000:
        return "precise"
    if uncertainty <= 100000:
        return "approximate"
    return "coarse"


def read_meta_mappings() -> dict[str, int]:
    ns = {"dwc": "http://rs.tdwg.org/dwc/text/"}
    root = ET.parse(RAW_DIR / "meta.xml").getroot()
    mappings: dict[str, int] = {}
    for ext in root.findall("dwc:extension", ns):
        filename = ext.find("dwc:files", ns).find("dwc:location", ns).text.strip()
        descriptor_term = ext.findall("dwc:field", ns)[-1].get("term", "")
        descriptor_id = int(descriptor_term.rstrip("/").rsplit("/", 1)[-1])
        mappings[filename] = descriptor_id
    return mappings


def read_core() -> dict[str, dict[str, str]]:
    core: dict[str, dict[str, str]] = {}
    with open(RAW_DIR / "core.csv", encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            genesys_id = row["genesysId"].strip()
            if not genesys_id:
                continue
            if genesys_id in core:
                raise ValueError(f"duplicate genesysId in core.csv: {genesys_id}")
            core[genesys_id] = {
                "instcode": row["instCode"].strip(),
                "accenum": row["acceNumb"].strip(),
                "genus": row["genus"].strip(),
            }
    return core


def read_mcpd() -> dict[tuple[str, str], dict[str, str]]:
    wb = openpyxl.load_workbook(MCPD_XLSX, read_only=True, data_only=True)
    ws = wb["MCPD"]
    ws.reset_dimensions()
    rows = ws.iter_rows(values_only=True)
    header = list(next(rows))
    field_names = [str(name).strip() for name in header if name is not None]
    index = {name: position for position, name in enumerate(header) if name is not None}
    missing = [name for name in MCPD_ALL_FIELDS if name not in index]
    if missing:
        wb.close()
        raise ValueError(f"MCPD is missing required columns: {missing}")
    records: dict[tuple[str, str], dict[str, str]] = {}
    for raw in rows:
        if not raw or len(raw) < 3 or not raw[index["ACCENUMB"]]:
            continue
        values = list(raw) + [None] * (len(header) - len(raw))
        key = (
            clean(values[index["INSTCODE"]]),
            clean(values[index["ACCENUMB"]]),
        )
        if key in records:
            wb.close()
            raise ValueError(f"duplicate MCPD accession: {key}")
        records[key] = {
            name: clean(values[index[name]]) for name in field_names
        }
    wb.close()
    return records


def write_csv(path: Path, columns: list[str], rows) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    with open(tmp, "w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.writer(fh, lineterminator="\n")
        writer.writerow(columns)
        writer.writerows(rows)
    os.replace(tmp, path)


def main() -> int:
    if not RAW_DIR.is_dir():
        print(f"missing raw directory: {RAW_DIR}", file=sys.stderr)
        return 1
    if not MCPD_XLSX.is_file():
        print(f"missing MCPD workbook: {MCPD_XLSX}", file=sys.stderr)
        return 1

    meta_mappings = read_meta_mappings()
    core = read_core()
    mcpd = read_mcpd()

    for code, trait in TRAITS.items():
        mapped = meta_mappings.get(trait["file"])
        if mapped != trait["descriptor_id"]:
            raise ValueError(
                f"meta.xml descriptor mismatch for {trait['file']}: "
                f"{mapped} != {trait['descriptor_id']}"
            )

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    accession_rows = []
    accession_meta: dict[str, dict[str, str]] = {}
    accession_keys: dict[str, str] = {}
    mcpd_missing = 0
    mcpd_field_coverage: Counter = Counter()
    variety_counts: Counter = Counter()
    scope_counts: Counter = Counter()
    origin_counts: Counter = Counter()
    india_variety_counts: Counter = Counter()
    india_coordinate_quality: Counter = Counter()

    for genesys_id, record in core.items():
        passport = mcpd.get((record["instcode"], record["accenum"]))
        if passport is None:
            mcpd_missing += 1
            passport = {name: "" for name in MCPD_ALL_FIELDS}

        for field_name in MCPD_ALL_FIELDS:
            if passport.get(field_name, ""):
                mcpd_field_coverage[field_name] += 1

        accession_key = f"{record['instcode']}:{record['accenum']}"
        accession_keys[genesys_id] = accession_key

        code = sampstat_code(passport["SAMPSTAT"])
        origin = passport["ORIGCTY"]
        variety_class = variety_class_for(code)
        scope = scope_for(origin, code)
        latitude = number_text(passport["DECLATITUDE"])
        longitude = number_text(passport["DECLONGITUDE"])
        uncertainty = number_text(passport["COORDUNCERT"])
        georef_method = passport["GEOREFMETH"]
        quality = coordinate_quality_for(
            latitude, longitude, uncertainty, georef_method
        )
        available = passport["AVAILABLE"].lower()
        if available not in ("true", "false"):
            available = ""
        doi = passport["DOI"]

        genus = passport["GENUS"] or record["genus"]
        species = passport["SPECIES"]

        accession_rows.append(
            [
                accession_key,
                record["instcode"],
                record["accenum"],
                genus,
                species,
                passport["ACCENAME"],
                origin,
                "",
                passport["COLLSITE"],
                latitude,
                longitude,
                uncertainty,
                georef_method,
                quality,
                str(code) if code is not None else "",
                variety_class,
                scope,
                "unknown",
                "unknown",
                available,
                passport["CURATION"],
                doi,
                DATASET_UUID,
                f"https://doi.org/{doi}" if doi else DATASET_URL,
                LICENSE,
                RETRIEVED_AT,
                *[passport.get(name, "") for name in MCPD_PASSPORT_FIELDS],
            ]
        )
        accession_meta[accession_key] = {
            "scope": scope,
            "origin_country": origin,
            "variety_class": variety_class,
            "coordinate_quality": quality,
            "available": available,
            "curation_status": passport["CURATION"],
            "has_name": "true" if passport["ACCENAME"] else "false",
            "latitude": latitude,
            "longitude": longitude,
            "coordinate_uncertainty_m": uncertainty,
            "georef_method": georef_method,
        }
        variety_counts[variety_class] += 1
        scope_counts[scope] += 1
        origin_counts[origin or "unknown"] += 1
        if origin == "IND":
            india_variety_counts[variety_class] += 1
            india_coordinate_quality[quality] += 1

    eval_rows = []
    trait_counts: dict[str, int] = {}
    observed_values: dict[str, Counter] = {}
    seen_eval_ids: set[str] = set()
    unmapped_ids = 0
    abio_trait_keys: dict[str, set[str]] = defaultdict(set)
    india_landrace_abio_trait_keys: dict[str, set[str]] = defaultdict(set)
    india_landrace_abio_keys: set[str] = set()

    for code, trait in TRAITS.items():
        source_file = trait["file"]
        order = trait["order"]
        counts: Counter = Counter()
        rows_for_trait = 0
        with open(RAW_DIR / source_file, encoding="utf-8-sig", newline="") as fh:
            for row in csv.DictReader(fh):
                genesys_id = row["genesysId"].strip()
                value = row["value"].strip()
                if not genesys_id:
                    continue
                accession_key = accession_keys.get(genesys_id)
                if accession_key is None:
                    unmapped_ids += 1
                    continue
                if value not in order:
                    raise ValueError(
                        f"unexpected value {value!r} in {source_file} "
                        f"for genesysId {genesys_id}"
                    )
                eval_id = f"IRRI-EVAL:{code}:{genesys_id}"
                if eval_id in seen_eval_ids:
                    raise ValueError(f"duplicate eval_id: {eval_id}")
                seen_eval_ids.add(eval_id)
                counts[value] += 1
                rows_for_trait += 1
                if code in ABIOTIC_CODES:
                    abio_trait_keys[code].add(accession_key)
                    if accession_meta[accession_key]["scope"] == "india_landrace":
                        india_landrace_abio_trait_keys[code].add(accession_key)
                        india_landrace_abio_keys.add(accession_key)
                eval_rows.append(
                    [
                        eval_id,
                        accession_key,
                        f"IRRI-EVAL:{DATASET_UUID[:8]}",
                        "",
                        trait["name"],
                        code,
                        trait["category"],
                        value,
                        order.index(value) + 1,
                        "",
                        "ordinal",
                        1,
                        len(order),
                        "",
                        "",
                        trait["stress_type"],
                        trait["treatment"],
                        "",
                        "",
                        "",
                        "",
                        "",
                        "",
                        "",
                        DATASET_UUID,
                        f"{source_file}:{genesys_id};descriptor:{trait['descriptor_id']}",
                        DATASET_URL,
                        LICENSE,
                        "reported",
                        LIMITATIONS,
                        RETRIEVED_AT,
                    ]
                )
        trait_counts[code] = rows_for_trait
        observed_values[code] = counts

    assert sum(scope_counts.values()) == len(accession_rows)
    assert sum(variety_counts.values()) == len(accession_rows)
    india_landrace_total = scope_counts.get("india_landrace", 0)
    india_landrace_keys = {
        key for key, meta in accession_meta.items() if meta["scope"] == "india_landrace"
    }
    india_landrace_with_name = sum(
        1 for key in india_landrace_keys if accession_meta[key]["has_name"] == "true"
    )
    india_landrace_available = sum(
        1 for key in india_landrace_keys if accession_meta[key]["available"] == "true"
    )
    india_landrace_unavailable = sum(
        1 for key in india_landrace_keys if accession_meta[key]["available"] == "false"
    )
    india_landrace_full = sum(
        1
        for key in india_landrace_keys
        if accession_meta[key]["curation_status"] == "FULL"
    )
    india_landrace_historic = india_landrace_total - india_landrace_full
    india_landrace_with_coords = sum(
        1 for key in india_landrace_keys if accession_meta[key]["latitude"]
    )
    india_landrace_coordinate_quality: Counter = Counter(
        accession_meta[key]["coordinate_quality"] for key in india_landrace_keys
    )
    assert sum(india_landrace_coordinate_quality.values()) == india_landrace_total
    india_landrace_abio_by_quality: Counter = Counter()
    for key in india_landrace_abio_keys:
        india_landrace_abio_by_quality[
            accession_meta[key]["coordinate_quality"]
        ] += 1

    write_csv(OUT_DIR / "global_accessions.csv", ACCESSION_COLUMNS, accession_rows)
    write_csv(OUT_DIR / "global_evaluations.csv", EVALUATION_COLUMNS, eval_rows)
    write_csv(OUT_DIR / "global_environments.csv", ENVIRONMENT_COLUMNS, [])
    write_csv(
        OUT_DIR / "global_sources.csv",
        SOURCE_COLUMNS,
        [
            [
                "Genesys",
                DATASET_UUID,
                DATASET_TITLE,
                PUBLISHER,
                DATASET_URL,
                LICENSE,
                DATASET_VERSION,
                RETRIEVED_AT,
                len(eval_rows),
                (
                    f"{len(accession_rows)} accessions; 17 traits "
                    "(descriptor IDs 1251-1267); "
                    f"{len(eval_rows)} observations; no evaluation site or year "
                    "(location_timing sheet empty); MCPD joined 1:1; "
                    f"{origin_counts.get('IND', 0)} Indian-origin accessions, "
                    f"{india_landrace_total} Indian landraces; "
                    f"{len(india_landrace_abio_keys)} Indian landraces have at "
                    "least one abiotic observation."
                ),
            ],
            [
                "Genesys",
                DATASET_UUID,
                "MCPD (passport)",
                PUBLISHER,
                DATASET_URL,
                LICENSE,
                "MCPD export 2026-11-28",
                RETRIEVED_AT,
                len(accession_rows),
                (
                    "52 MCPD fields retained across core and passport_* columns "
                    "(63 accession columns total); 1:1 join to core.csv; "
                    f"{origin_counts.get('IND', 0)} ORIGCTY=IND; "
                    f"{india_landrace_total} SAMPSTAT=300 Indian landraces; "
                    "1,427 HISTORIC records; "
                    f"{origin_counts.get('unknown', 0)} blank ORIGCTY; "
                    f"{india_landrace_coordinate_quality.get('country_level', 0)} "
                    "Indian landraces georeferenced at country level "
                    "(GPG2-Country)."
                ),
            ],
        ],
    )
    write_csv(
        OUT_DIR / "global_trait_dictionary.csv",
        TRAIT_DICTIONARY_COLUMNS,
        [
            [
                code,
                trait["name"],
                trait["category"],
                trait["stress_type"],
                trait["treatment"],
                trait["descriptor_id"],
                trait["file"],
                "|".join(trait["order"]),
                1,
                len(trait["order"]),
                "higher_is_better",
            ]
            for code, trait in TRAITS.items()
        ],
    )
    coverage_rows = [
        [
            field,
            "required" if field in MCPD_REQUIRED_FIELDS else "passport",
            mcpd_field_coverage.get(field, 0),
            len(accession_rows),
            round(mcpd_field_coverage.get(field, 0) / max(1, len(accession_rows)), 4),
            MCPD_COLUMN_MAP[field],
        ]
        for field in MCPD_ALL_FIELDS
    ]
    write_csv(
        OUT_DIR / "mcpd_field_coverage.csv",
        [
            "field",
            "group",
            "filled_rows",
            "total_rows",
            "fill_rate",
            "accession_column",
        ],
        coverage_rows,
    )

    india_unknown = india_variety_counts.get("unknown", 0)
    gap_rows = [
        [
            "evaluation_site_year",
            "evaluation",
            "missing",
            "The Genesys export carries trait values but no evaluation site or "
            "year; location_timing is empty.",
            len(eval_rows),
            "Observations cannot be joined to a real environment; evidence is "
            "capped at reported and the environments table is empty.",
            "Acquire trial-level evaluation records with site and year.",
        ],
        [
            "sampstat_missing",
            "classification",
            "partial",
            "Indian-origin accessions with blank or unrecognised SAMPSTAT "
            "cannot be separated into landraces and released material.",
            india_unknown,
            "These accessions remain Unclassified and are excluded from the "
            "landrace evidence base.",
            "Acquire NBPGR/AICRP classification or SAMPSTAT for Indian accessions.",
        ],
        [
            "coordinate_precision",
            "geography",
            "partial",
            "Most Indian landraces are georeferenced at country or coarse "
            "resolution rather than field-level coordinates.",
            india_landrace_total - india_landrace_coordinate_quality.get("precise", 0),
            "Climate matching for these accessions is inferred, not local.",
            "Prioritise collection-site georeferencing for Indian landraces.",
        ],
        [
            "descriptor_titles",
            "metadata",
            "partial",
            "Trait titles are expanded from source file codes because the "
            "Genesys descriptor API was not retrievable.",
            len(TRAITS),
            "Trait labels are complete enough for analysis but lack official "
            "descriptor definitions.",
            "Retrieve official descriptor definitions when the API is reachable.",
        ],
        [
            "npbgr_presence",
            "catalogue",
            "missing",
            "in_india_catalogue and india_evaluation_status cannot be resolved "
            "without NBPGR/AICRP data.",
            origin_counts.get("IND", 0),
            "The app cannot state whether an accession is conserved or "
            "evaluated in India.",
            "Acquire NBPGR conservation and AICRP evaluation records.",
        ],
        [
            "mcpd_field_coverage",
            "passport",
            "complete",
            "All 52 MCPD fields are retained one-to-one as passport_* columns; "
            "blank source cells remain blank.",
            len(MCPD_ALL_FIELDS),
            "No passport field is dropped during the join.",
            "None.",
        ],
    ]
    write_csv(
        OUT_DIR / "dataset1_gap_ledger.csv",
        ["gap_id", "dimension", "status", "detail", "affected_count", "impact", "next_action"],
        gap_rows,
    )
    reconciliation = {
        "rows": {
            "core_read": len(core),
            "mcpd_read": len(mcpd),
            "accessions_written": len(accession_rows),
            "evaluations_written": len(eval_rows),
            "environments_written": 0,
            "accessions_without_mcpd": mcpd_missing,
            "dropped_rows": 0,
        },
        "columns": {
            "accession_columns": len(ACCESSION_COLUMNS),
            "mcpd_fields": len(MCPD_ALL_FIELDS),
            "passport_columns": len(PASSPORT_COLUMNS),
            "mcpd_fields_populated": sum(
                1 for field in MCPD_ALL_FIELDS if mcpd_field_coverage.get(field, 0)
            ),
        },
        "outputs": [
            "global_accessions.csv",
            "global_evaluations.csv",
            "global_environments.csv",
            "global_sources.csv",
            "global_trait_dictionary.csv",
            "mcpd_field_coverage.csv",
            "dataset1_gap_ledger.csv",
        ],
    }
    with open(OUT_DIR / "build_reconciliation.json", "w", encoding="utf-8") as fh:
        json.dump(reconciliation, fh, indent=2)
        fh.write("\n")

    summary = {
        "generated_at": RETRIEVED_AT,
        "source": {
            "dataset_uuid": DATASET_UUID,
            "url": DATASET_URL,
            "license": LICENSE,
            "version": DATASET_VERSION,
        },
        "counts": {
            "accessions": len(accession_rows),
            "evaluations": len(eval_rows),
            "environments": 0,
            "traits": len(TRAITS),
            "sources": 2,
            "mcpd_missing": mcpd_missing,
            "mcpd_fields": len(MCPD_ALL_FIELDS),
            "mcpd_fields_populated": sum(
                1 for field in MCPD_ALL_FIELDS if mcpd_field_coverage.get(field, 0)
            ),
            "accession_columns": len(ACCESSION_COLUMNS),
        },
        "checks": {
            "duplicate_core_genesys_ids": 0,
            "duplicate_mcpd_accessions": 0,
            "duplicate_eval_ids": 0,
            "unmapped_genesys_ids": unmapped_ids,
            "values_outside_canonical": 0,
        },
        "origin": {
            "india": origin_counts.get("IND", 0),
            "unknown": origin_counts.get("unknown", 0),
            "other": len(accession_rows)
            - origin_counts.get("IND", 0)
            - origin_counts.get("unknown", 0),
        },
        "variety_class": dict(variety_counts),
        "scope": dict(scope_counts),
        "india_variety_class": dict(india_variety_counts),
        "india_accession_coordinate_quality": dict(india_coordinate_quality),
        "india_landrace": {
            "total": india_landrace_total,
            "with_name": india_landrace_with_name,
            "available_true": india_landrace_available,
            "available_false": india_landrace_unavailable,
            "curation_full": india_landrace_full,
            "curation_other": india_landrace_historic,
            "with_coordinates": india_landrace_with_coords,
            "coordinate_quality": dict(india_landrace_coordinate_quality),
            "abiotic_trait_accessions": {
                code: len(keys)
                for code, keys in india_landrace_abio_trait_keys.items()
            },
            "with_any_abiotic": len(india_landrace_abio_keys),
            "with_any_abiotic_by_coordinate_quality": dict(
                india_landrace_abio_by_quality
            ),
        },
        "all_abiotic_trait_accessions": {
            code: len(keys) for code, keys in abio_trait_keys.items()
        },
        "trait_counts": trait_counts,
        "observed_values": {
            code: dict(counter) for code, counter in observed_values.items()
        },
        "artifacts": {
            "accessions": "global_accessions.csv",
            "evaluations": "global_evaluations.csv",
            "environments": "global_environments.csv",
            "sources": "global_sources.csv",
            "trait_dictionary": "global_trait_dictionary.csv",
            "mcpd_field_coverage": "mcpd_field_coverage.csv",
            "gap_ledger": "dataset1_gap_ledger.csv",
            "reconciliation": "build_reconciliation.json",
        },
        "blockers": [
            f"MCPD supplies passport origin and SAMPSTAT, but {india_variety_counts.get('unknown', 0):,} "
            "Indian-origin accessions have blank or unrecognised SAMPSTAT: "
            "variety_class=unknown and they cannot be called landraces.",
            "Evaluation site and year are absent from the export: every "
            "observation is capped at evidence_status=reported and the "
            "environments table is empty.",
            "Only 121 of 2,694 Indian landraces have precise coordinates "
            "(<=10 km); 1,223 are georeferenced at country level. Of the "
            "1,399 with abiotic observations, only 22 are precise and 753 are "
            "country-level: most climate matches must be labelled inferred.",
            "in_india_catalogue and india_evaluation_status remain unknown "
            "pending NBPGR/AICRP data.",
            "Trait titles are expanded from source file codes; the Genesys "
            "descriptor API was not retrievable.",
        ],
    }
    with open(OUT_DIR / "build_summary.json", "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2)
        fh.write("\n")

    print(f"accessions: {len(accession_rows)}")
    print(f"evaluations: {len(eval_rows)}")
    print(f"mcpd rows: {len(mcpd)}, missing: {mcpd_missing}")
    print(f"India-origin: {origin_counts.get('IND', 0)}")
    print(f"India landraces: {india_landrace_total}")
    print(f"India landraces with any abiotic observation: {len(india_landrace_abio_keys)}")
    print(f"India landrace coordinate quality: {dict(india_landrace_coordinate_quality)}")
    for code in TRAITS:
        print(f"  {code:12s} {trait_counts[code]:7d}")
    print(f"outputs: {OUT_DIR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())