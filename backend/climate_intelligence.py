"""Regional climate intelligence from catalogued region profiles and bundled IMD data.

Two bundled IMD datasets are used:

* ``district wise rainfall normal.csv`` — long-period district rainfall normals.
* ``rainfall in india 1901-2015.csv`` — annual subdivision rainfall series.

Everything is derived at request time and every derived value is labelled with
its source. When a district cannot be matched, the section is reported as
unavailable instead of being estimated.
"""

from __future__ import annotations

import csv
import math
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

DATA_DIR = Path(__file__).resolve().parent
NORMALS_FILE = DATA_DIR / "district wise rainfall normal.csv"
HISTORY_FILE = DATA_DIR / "rainfall in india 1901-2015.csv"

MONTHS = ("JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC")
MONTH_LABELS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
SEASON_FIELDS = (
    ("Jan-Feb", "Winter (Jan-Feb)"),
    ("Mar-May", "Pre-monsoon (Mar-May)"),
    ("Jun-Sep", "Monsoon (Jun-Sep)"),
    ("Oct-Dec", "Post-monsoon (Oct-Dec)"),
)

STATE_ALIASES = {
    "chhattisgarh": "chatisgarh",
    "himachal pradesh": "himachal",
    "odisha": "orissa",
    "uttarakhand": "uttaranchal",
}

# The bundled IMD normals CSV predates the 2014 bifurcation of Andhra Pradesh,
# so Telangana's erstwhile districts are recorded under Andhra Pradesh.
TELANGANA_DISTRICTS = {
    "adilabad",
    "hyderabad",
    "karimnagar",
    "khammam",
    "mahabubnagar",
    "medak",
    "nalgonda",
    "nizamabad",
    "rangareddy",
    "warangal",
}

DISTRICT_ALIASES = {
    "kalaburagi": "gulbarga",
    "gulbarga": "gulbarga",
    "bengaluru": "bangalore",
    "bengaluru rural": "bangalore rural",
    "mysuru": "mysore",
    "tumakuru": "tumkur",
    "shivamogga": "shimoga",
    "chikkamagaluru": "chikmagalur",
    "dakshina kannada": "south kanara",
}

# District -> IMD meteorological subdivision used for the annual rainfall series.
# Only confident assignments are listed; anything else is reported as unavailable.
SUBDIVISION_BY_DISTRICT: dict[str, tuple[str, str]] = {
    "barmer": ("WEST RAJASTHAN", "Barmer lies in IMD West Rajasthan."),
    "jaisalmer": ("WEST RAJASTHAN", "Jaisalmer lies in IMD West Rajasthan."),
    "bikaner": ("WEST RAJASTHAN", "Bikaner lies in IMD West Rajasthan."),
    "churu": ("WEST RAJASTHAN", "Churu lies in IMD West Rajasthan."),
    "anantapur": ("RAYALSEEMA", "Anantapur lies in IMD Rayalaseema."),
    "latur": ("MATATHWADA", "Latur lies in the Marathwada subdivision (spelled MATATHWADA in the source file)."),
    "kalaburagi": ("NORTH INTERIOR KARNATAKA", "Kalaburagi (Gulbarga) lies in IMD North Interior Karnataka."),
    "gulbarga": ("NORTH INTERIOR KARNATAKA", "Gulbarga lies in IMD North Interior Karnataka."),
    "dhemaji": ("ASSAM & MEGHALAYA", "Dhemaji lies in the IMD Assam & Meghalaya subdivision."),
    "morigaon": ("ASSAM & MEGHALAYA", "Morigaon lies in the IMD Assam & Meghalaya subdivision."),
    "darbhanga": ("BIHAR", "Darbhanga lies in the IMD Bihar subdivision."),
    "east champaran": ("BIHAR", "East Champaran lies in the IMD Bihar subdivision."),
    "alappuzha": ("KERALA", "Alappuzha lies in the IMD Kerala subdivision."),
    "bhavnagar": ("SAURASHTRA & KUTCH", "Bhavnagar lies in IMD Saurashtra & Kutch."),
    "south 24 parganas": ("GANGETIC WEST BENGAL", "South 24 Parganas lies in IMD Gangetic West Bengal."),
    "krishna": ("COASTAL ANDHRA PRADESH", "Krishna district lies in IMD Coastal Andhra Pradesh."),
    "ramanathapuram": ("TAMIL NADU", "Ramanathapuram lies in the IMD Tamil Nadu subdivision."),
    "banda": ("EAST UTTAR PRADESH", "Banda lies in the Bundelkhand tract, mapped to IMD East Uttar Pradesh; assignment approximate."),
    "wardha": ("VIDARBHA", "Wardha lies in the IMD Vidarbha subdivision."),
    "leh": ("JAMMU & KASHMIR", "The source series predates the 2019 Ladakh reorganisation; Leh appears under undivided Jammu & Kashmir."),
    "shimla": ("HIMACHAL PRADESH", "Shimla lies in the IMD Himachal Pradesh subdivision."),
    "srinagar": ("JAMMU & KASHMIR", "Srinagar lies in the IMD Jammu & Kashmir subdivision."),
}

NON_INDIA_DISTRICTS = {"khulna"}


def _norm(value: Any) -> str:
    text = str(value or "").lower().replace("&", " and ")
    text = re.sub(r"[^a-z0-9 ]+", " ", text)
    return " ".join(text.split())


def _to_float(value: Any) -> float | None:
    if value is None:
        return None
    text = str(value).strip().replace(",", "")
    if not text:
        return None
    try:
        return float(text)
    except ValueError:
        return None


def _round(value: float | None, digits: int = 1) -> float | None:
    return round(value, digits) if value is not None else None


@lru_cache(maxsize=1)
def _load_normals() -> dict[tuple[str, str], dict[str, Any]]:
    normals: dict[tuple[str, str], dict[str, Any]] = {}
    with NORMALS_FILE.open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            state = _norm(row.get("STATE_UT_NAME"))
            district = _norm(row.get("DISTRICT"))
            if state and district:
                normals[(state, district)] = row
                if state == "andhra pradesh" and district in TELANGANA_DISTRICTS:
                    normals[("telangana", district)] = row
    return normals


def districts_for_state(state: str) -> list[str]:
    """Return district names in the bundled IMD normals for a state/UT."""
    state_key = STATE_ALIASES.get(_norm(state), _norm(state))
    if not state_key:
        return []
    districts = {
        str(row["DISTRICT"]).strip().title()
        for (row_state, _), row in _load_normals().items()
        if row_state == state_key and str(row.get("DISTRICT") or "").strip()
    }
    return sorted(districts, key=str.casefold)


@lru_cache(maxsize=1)
def _load_history() -> dict[str, list[tuple[int, float]]]:
    series: dict[str, list[tuple[int, float]]] = {}
    with HISTORY_FILE.open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            subdivision = _norm(row.get("SUBDIVISION"))
            year = _to_float(row.get("YEAR"))
            annual = _to_float(row.get("ANNUAL"))
            if subdivision and year is not None and annual is not None:
                series.setdefault(subdivision, []).append((int(year), annual))
    for values in series.values():
        values.sort(key=lambda item: item[0])
    return series


def _district_matches(query: str, candidate: str) -> bool:
    if query == candidate:
        return True
    if query.replace(" ", "") == candidate.replace(" ", ""):
        return True
    if candidate.startswith(query) or query.startswith(candidate):
        return True
    query_tokens = [token for token in query.split() if not token.isdigit()]
    candidate_tokens = candidate.split()
    if not query_tokens:
        return False
    return all(
        any(token == item or item.startswith(token) or token.startswith(item) for item in candidate_tokens)
        for token in query_tokens
    )


def _find_normal(
    state: Any, district: Any
) -> tuple[dict[str, Any] | None, str]:
    """Locate an IMD district normal, returning the row and a provenance note."""
    district_key = _norm(district)
    state_key = STATE_ALIASES.get(_norm(state), _norm(state))
    if not district_key:
        return None, "No district name is catalogued for this region, so rainfall normals cannot be joined."
    district_key = DISTRICT_ALIASES.get(district_key, district_key)

    normals = _load_normals()
    exact = normals.get((state_key, district_key))
    if exact is not None:
        return exact, f"Matched IMD district normal for {exact['STATE_UT_NAME']} / {exact['DISTRICT']}."

    state_rows = [
        (key, row) for key, row in normals.items() if key[0] == state_key and _district_matches(district_key, key[1])
    ]
    if len(state_rows) == 1:
        row = state_rows[0][1]
        return row, f"Matched IMD district normal '{row['DISTRICT']}' in {row['STATE_UT_NAME']} by name similarity."

    national_rows = [(key, row) for key, row in normals.items() if _district_matches(district_key, key[1])]
    if len(national_rows) == 1:
        row = national_rows[0][1]
        return (
            row,
            f"Matched IMD normal '{row['DISTRICT']}' in {row['STATE_UT_NAME']} nationally; "
            "the catalogued state label did not match the source file.",
        )

    return (
        None,
        f"No IMD district rainfall normal matched '{district}' in {state or 'the requested state'}; "
        "the rainfall profile is withheld rather than estimated.",
    )


def _category_for_anomaly(z: float | None) -> str:
    if z is None:
        return "unavailable"
    if z <= -1.5:
        return "Severely dry"
    if z <= -1.0:
        return "Moderately dry"
    if z <= -0.5:
        return "Mildly dry"
    if z < 0.5:
        return "Near normal"
    return "Wetter than normal"


def _history_summary(district: Any) -> tuple[dict[str, Any] | None, str]:
    key = _norm(district)
    assignment = SUBDIVISION_BY_DISTRICT.get(key)
    if assignment is None:
        return None, "No IMD subdivision mapping is available for this district, so the drought indicator is not shown."
    subdivision, note = assignment

    series = _load_history().get(_norm(subdivision))
    if not series:
        return None, f"The IMD history file has no series for '{subdivision}'."

    years = [year for year, _ in series]
    values = [value for _, value in series]
    count = len(values)
    mean = sum(values) / count
    variance = sum((value - mean) ** 2 for value in values) / (count - 1) if count > 1 else 0.0
    stdev = math.sqrt(variance)
    if stdev <= 0:
        return None, f"The IMD series for '{subdivision}' has no usable variance."

    latest_year, latest_value = series[-1]
    latest_z = (latest_value - mean) / stdev

    driest = sorted(
        (
            {
                "year": year,
                "annual_mm": round(value, 1),
                "standardized_anomaly": round((value - mean) / stdev, 2),
                "category": _category_for_anomaly((value - mean) / stdev),
            }
            for year, value in series
        ),
        key=lambda item: item["standardized_anomaly"],
    )[:5]

    recent = [value for year, value in series if year >= latest_year - 29]
    recent_mean = sum(recent) / len(recent) if recent else None

    # Least-squares slope per decade.
    n = count
    mean_year = sum(years) / n
    numerator = sum((year - mean_year) * (value - mean) for year, value in series)
    denominator = sum((year - mean_year) ** 2 for year in years)
    trend_per_decade = (numerator / denominator) * 10.0 if denominator else 0.0

    summary = {
        "status": "available",
        "indicator": "Standardized annual rainfall anomaly (SPI-12 style, normal approximation)",
        "subdivision": subdivision,
        "available_years": f"{years[0]}–{years[-1]}",
        "year_count": count,
        "long_term_mean_mm": round(mean, 1),
        "variability_cv_pct": round((stdev / mean) * 100.0, 1) if mean else None,
        "trend_per_decade_mm": round(trend_per_decade, 1),
        "recent_30y_mean_mm": round(recent_mean, 1) if recent_mean is not None else None,
        "latest_year": latest_year,
        "latest_annual_mm": round(latest_value, 1),
        "latest_anomaly_pct": round(((latest_value - mean) / mean) * 100.0, 1) if mean else None,
        "latest_standardized_anomaly": round(latest_z, 2),
        "latest_category": _category_for_anomaly(latest_z),
        "driest_years": driest,
        "source": "IMD subdivision rainfall series, 1901–2015",
        "note": (
            f"{note} The indicator is computed on annual totals, not monthly SPI, and the series ends in "
            f"{latest_year}; it describes historical rainfall pattern, not current conditions."
        ),
    }
    return summary, ""


def _rainfall_section(region: dict[str, Any]) -> dict[str, Any]:
    row, note = _find_normal(region.get("state"), region.get("district"))
    if row is None:
        return {
            "status": "unavailable",
            "source": "IMD district rainfall normals",
            "reason": note,
        }

    monthly = []
    for field, label in zip(MONTHS, MONTH_LABELS):
        value = _to_float(row.get(field))
        if value is not None:
            monthly.append({"month": label, "mm": round(value, 1)})

    annual = _to_float(row.get("ANNUAL"))
    seasonal = []
    for field, label in SEASON_FIELDS:
        value = _to_float(row.get(field))
        if value is not None and annual:
            seasonal.append(
                {
                    "label": label,
                    "mm": round(value, 1),
                    "share_pct": round((value / annual) * 100.0, 1),
                }
            )

    monsoon_mm = _to_float(row.get("Jun-Sep"))
    wettest = max(monthly, key=lambda item: item["mm"]) if monthly else None
    driest = min(monthly, key=lambda item: item["mm"]) if monthly else None

    return {
        "status": "available",
        "annual_mm": round(annual, 1) if annual is not None else None,
        "monthly": monthly,
        "seasonal": seasonal,
        "monsoon_share_pct": round((monsoon_mm / annual) * 100.0, 1) if monsoon_mm and annual else None,
        "wettest_month": wettest,
        "driest_month": driest,
        "matched_district": str(row.get("DISTRICT") or "").title(),
        "matched_state": str(row.get("STATE_UT_NAME") or "").title(),
        "source": "IMD long-period district rainfall normals",
        "note": note,
    }


def _temperature_section(region: dict[str, Any]) -> dict[str, Any]:
    value = _to_float(region.get("avg_temperature_c"))
    if value is None:
        return {
            "status": "unavailable",
            "source": "Catalogued region profile",
            "reason": "No mean temperature is catalogued for this region.",
        }
    return {
        "status": "available",
        "mean_annual_c": round(value, 1),
        "source": "Catalogued regional baseline (mean annual temperature)",
        "note": "Monthly means and extremes are not part of the bundled dataset.",
    }


def _soil_section(region: dict[str, Any]) -> dict[str, Any]:
    raw = region.get("soil_types")
    if isinstance(raw, str):
        soils = [item.strip() for item in raw.split(",") if item.strip()]
    elif isinstance(raw, (list, tuple, set)):
        soils = [str(item).strip() for item in raw if str(item).strip()]
    else:
        soils = []
    if not soils:
        return {
            "status": "unavailable",
            "source": "Catalogued region profile",
            "reason": "Soil properties are not catalogued for this region.",
        }
    return {
        "status": "available",
        "types": soils,
        "source": "Catalogued regional soil description",
        "note": "pH, texture class and moisture-holding capacity are not recorded; treat soil types as qualitative.",
    }


def _concerns(
    region: dict[str, Any],
    rainfall: dict[str, Any],
    drought: dict[str, Any],
    temperature: dict[str, Any],
) -> list[dict[str, str]]:
    concerns: list[dict[str, str]] = []

    def add(label: str, basis: str, source: str) -> None:
        if all(item["label"] != label for item in concerns):
            concerns.append({"label": label, "basis": basis, "source": source})

    primary = str(region.get("primary_stress") or "").strip().lower()
    if primary:
        add(f"{primary.title()} exposure", f"Catalogued primary climate stress: {primary}.", "Region profile")

    secondary_raw = region.get("secondary_stresses") or region.get("secondary_stress") or []
    if isinstance(secondary_raw, str):
        secondary = [item.strip() for item in secondary_raw.split(",") if item.strip()]
    else:
        secondary = [str(item).strip() for item in secondary_raw if str(item).strip()]
    for stress in secondary:
        add(f"{stress.title()} exposure (secondary)", f"Catalogued secondary stress: {stress}.", "Region profile")

    if rainfall.get("status") == "available":
        annual = rainfall.get("annual_mm")
        share = rainfall.get("monsoon_share_pct")
        if annual is not None and annual < 600:
            add("Low annual rainfall", f"IMD normal annual rainfall is {annual:g} mm.", "IMD district normals")
        if share is not None and share >= 75:
            add(
                "Concentrated monsoon rainfall",
                f"{share:g}% of annual rainfall falls in Jun–Sep, concentrating agricultural risk in one season.",
                "IMD district normals",
            )

    if drought.get("status") == "available":
        category = drought.get("latest_category", "")
        if category in {"Severely dry", "Moderately dry", "Mildly dry"}:
            add(
                "Recent rainfall deficit",
                f"{drought.get('latest_year')} standardized rainfall anomaly was "
                f"{drought.get('latest_standardized_anomaly')} ({category.lower()}).",
                "IMD subdivision series",
            )
        cv = drought.get("variability_cv_pct")
        if cv is not None and cv >= 25:
            add(
                "High interannual rainfall variability",
                f"Annual rainfall coefficient of variation is {cv:g}% over {drought.get('available_years')}.",
                "IMD subdivision series",
            )
        trend = drought.get("trend_per_decade_mm")
        if trend is not None and trend <= -20:
            add(
                "Declining rainfall trend",
                f"Least-squares trend is {trend:g} mm per decade over the historical series.",
                "IMD subdivision series",
            )

    if temperature.get("status") == "available":
        mean = temperature.get("mean_annual_c")
        if mean is not None and mean >= 30:
            add("High mean temperature", f"Catalogued mean annual temperature is {mean:g}°C.", "Region profile")
        elif mean is not None and mean <= 12:
            add("Cold thermal regime", f"Catalogued mean annual temperature is {mean:g}°C.", "Region profile")

    soils = [soil.lower() for soil in (region.get("soil_types") or []) if isinstance(soil, str)]
    if any("salin" in soil for soil in soils):
        add("Salinity-affected soils", "Catalogued soil types include saline or coastal-saline classes.", "Region profile")

    return concerns[:8]


def build_climate_profile(region: dict[str, Any]) -> dict[str, Any]:
    """Build a source-labelled climate and stress profile for a region."""
    rainfall = _rainfall_section(region)
    drought, drought_note = _history_summary(region.get("district"))
    if drought is None:
        drought = {
            "status": "unavailable",
            "indicator": "Standardized annual rainfall anomaly (SPI-12 style)",
            "source": "IMD subdivision rainfall series, 1901–2015",
            "reason": drought_note,
        }
    temperature = _temperature_section(region)
    soil = _soil_section(region)

    data_notes = [rainfall["note"]] if rainfall.get("note") else []
    if rainfall.get("status") == "unavailable":
        data_notes.append(rainfall["reason"])
    if drought.get("status") == "unavailable":
        data_notes.append(drought["reason"])
    if temperature.get("status") == "unavailable":
        data_notes.append(temperature["reason"])
    if soil.get("status") == "unavailable":
        data_notes.append(soil["reason"])
    if _norm(region.get("district")) in NON_INDIA_DISTRICTS:
        data_notes.append("This region is outside India's administrative datasets; IMD joins are skipped.")

    return {
        "region_name": region.get("name"),
        "state": region.get("state"),
        "district": region.get("district"),
        "climate_zone": region.get("climate_zone"),
        "primary_stress": region.get("primary_stress"),
        "secondary_stresses": region.get("secondary_stresses"),
        "vulnerability_score": region.get("vulnerability_score"),
        "rainfall": rainfall,
        "drought": drought,
        "temperature": temperature,
        "soil": soil,
        "concerns": _concerns(region, rainfall, drought, temperature),
        "data_notes": data_notes,
        "sources": [
            "IMD long-period district rainfall normals (bundled CSV)",
            "IMD subdivision rainfall series 1901–2015 (bundled CSV)",
            "Catalogued region stress, temperature and soil profile (Supabase climate_regions)",
        ],
    }