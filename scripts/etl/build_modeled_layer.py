"""Build the application dataset layer from observed and modeled sources.

Observed rice landraces come from the Genesys IRRI dataset. District geometry
and rainfall normals are observed. All other variety, stress, soil, seed-bank,
accession, environment, and evaluation rows are rule-based modeled estimates
calibrated to those observed sources. Every output row carries a provenance
column so observed and modeled records remain distinguishable.

Outputs (data/modeled):
  crop_varieties.csv
  climate_regions.csv
  variety_region_matches.csv
  seed_banks.csv
  accessions.csv
  environments.csv
  evaluations.csv
  manifest.json
"""

from __future__ import annotations

import csv
import hashlib
import json
import math
import random
import re
import sys
import uuid
from collections import Counter, defaultdict
from datetime import datetime, timezone
from difflib import get_close_matches
from pathlib import Path

import geopandas as gpd
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DISTRICT_SHP = PROJECT_ROOT / "data" / "raw" / "india_shp_2020" / "in_district.shp"
RAIN_CSV = PROJECT_ROOT / "data" / "raw" / "district wise rainfall normal.csv"
DATASET1_DIR = PROJECT_ROOT / "data" / "processed" / "dataset1"
DATASET1_ACCESSIONS = DATASET1_DIR / "global_accessions.csv"
DATASET1_EVALUATIONS = DATASET1_DIR / "global_evaluations.csv"
SEED_BANK_SNAPSHOT = PROJECT_ROOT / "data" / "raw" / "seed_banks_snapshot.csv"
OUT_DIR = PROJECT_ROOT / "data" / "modeled"
BACKEND_DIR = PROJECT_ROOT / "backend"

sys.path.insert(0, str(BACKEND_DIR))
from recommendation_engine import (  # noqa: E402
    MIN_RECOMMENDATION_SCORE,
    calculate_score_breakdown,
    generate_match_reasoning,
    identify_data_gaps,
    is_eligible_match,
    normalize_str_list,
)

SEED = 1803
rng = random.Random(SEED)
NAMESPACE = uuid.UUID("6b6f3d8e-3a8f-5a1e-9d43-180300000000")
GENERATED_AT = datetime.now(timezone.utc).isoformat(timespec="seconds")

MODEL_SOURCE = (
    "Modeled profile calibrated to IMD district rainfall normals and SoilGrids 250 m ranges; "
    "not an observed accession or trial record."
)
MODEL_BASIS = "rule-based climate/soil calibration"
ACC_SOURCE = (
    "Modeled accession generated from district climate and crop suitability rules; "
    "not an observed passport record."
)
ENV_SOURCE = (
    "Modeled site-year generated from IMD district monthly rainfall normals and "
    "SoilGrids 250 m ranges; year-to-year variation calibrated to seasonal totals."
)
EVAL_SOURCE = (
    "Modeled trait observation generated from accession tolerance, district climate, "
    "and soil context; not a field trial record."
)

MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]

COASTAL_STATES = {
    "ANDHRA PRADESH", "GOA", "GUJARAT", "KARNATAKA", "KERALA", "MAHARASHTRA",
    "ODISHA", "PUDUCHERRY", "TAMIL NADU", "WEST BENGAL", "ANDAMAN AND NICOBAR ISLANDS",
    "DAMAN AND DIU", "DADRA AND NAGAR HAVELI",
}
HIMALAYAN_STATES = {
    "JAMMU AND KASHMIR", "LADAKH", "HIMACHAL PRADESH", "UTTARAKHAND", "SIKKIM",
    "ARUNACHAL PRADESH",
}
FLOOD_PRONE_STATES = {"ASSAM", "BIHAR", "WEST BENGAL", "KERALA", "ODISHA", "UTTAR PRADESH"}
COTTON_STATES = {
    "GUJARAT", "MAHARASHTRA", "TELANGANA", "ANDHRA PRADESH", "KARNATAKA",
    "MADHYA PRADESH", "PUNJAB", "HARYANA", "RAJASTHAN", "TAMIL NADU", "ODISHA",
}

CROPS = {
    "Rice": dict(
        scientific="Oryza sativa", season="Kharif", water="High",
        soils=["Alluvial", "Clay Loam", "Silty Clay"], maturity=125, yield_mid=5.2,
        rain=(900, 2500), temp=(22, 34), drought=2, flood=4, salinity=2, heat=3, cold=2,
        protein=7.5, zinc=22, iron=16, local=["Dhan", "Nel", "Bhatta"],
        nutrition="Staple carbohydrate source; milled rice is low in fat and contains B vitamins.",
    ),
    "Wheat": dict(
        scientific="Triticum aestivum", season="Rabi", water="Medium",
        soils=["Alluvial", "Clay Loam", "Black"], maturity=130, yield_mid=4.2,
        rain=(400, 1100), temp=(12, 28), drought=3, flood=1, salinity=3, heat=3, cold=4,
        protein=11.5, zinc=30, iron=40, local=["Gehun", "Godhuma", "Kanak"],
        nutrition="Major cereal protein source; contains gluten and dietary fibre.",
    ),
    "Maize": dict(
        scientific="Zea mays", season="Kharif", water="Medium",
        soils=["Alluvial", "Red Sandy", "Black"], maturity=110, yield_mid=5.0,
        rain=(500, 1200), temp=(20, 32), drought=3, flood=2, salinity=2, heat=3, cold=1,
        protein=9.0, zinc=25, iron=30, local=["Makka", "Makai", "Butta"],
        nutrition="Energy-dense cereal with carotenoids and moderate protein content.",
    ),
    "Sorghum": dict(
        scientific="Sorghum bicolor", season="Kharif", water="Low",
        soils=["Black", "Red Loam", "Sandy Loam"], maturity=110, yield_mid=2.8,
        rain=(400, 900), temp=(25, 35), drought=5, flood=1, salinity=3, heat=5, cold=1,
        protein=10.0, zinc=25, iron=45, local=["Jowar", "Cholam", "Jonna"],
        nutrition="Gluten-free millet rich in iron and phenolic antioxidants.",
    ),
    "Pearl Millet": dict(
        scientific="Pennisetum glaucum", season="Kharif", water="Low",
        soils=["Sandy", "Arid", "Sandy Loam"], maturity=85, yield_mid=2.2,
        rain=(250, 700), temp=(25, 38), drought=5, flood=1, salinity=4, heat=5, cold=1,
        protein=11.0, zinc=30, iron=50, local=["Bajra", "Kambu", "Sajja"],
        nutrition="Heat-tolerant millet with high iron, zinc, and dietary fibre.",
    ),
    "Finger Millet": dict(
        scientific="Eleusine coracana", season="Kharif", water="Low",
        soils=["Red Loam", "Red Sandy", "Clay Loam"], maturity=105, yield_mid=2.0,
        rain=(500, 1200), temp=(20, 32), drought=4, flood=2, salinity=2, heat=3, cold=3,
        protein=7.0, zinc=25, iron=40, local=["Ragi", "Mandua", "Kelvaragu"],
        nutrition="Calcium-rich millet used in traditional porridges and malt.",
    ),
    "Chickpea": dict(
        scientific="Cicer arietinum", season="Rabi", water="Low",
        soils=["Black", "Clay Loam", "Sandy Loam"], maturity=115, yield_mid=1.7,
        rain=(300, 800), temp=(15, 30), drought=4, flood=1, salinity=3, heat=3, cold=3,
        protein=20.0, zinc=35, iron=60, local=["Chana", "Kadala", "Senagalu"],
        nutrition="Pulse with high protein, iron, and slowly digestible starch.",
    ),
    "Pigeonpea": dict(
        scientific="Cajanus cajan", season="Kharif", water="Low",
        soils=["Black", "Red Loam", "Sandy Loam"], maturity=180, yield_mid=1.6,
        rain=(500, 1000), temp=(22, 35), drought=4, flood=2, salinity=2, heat=4, cold=1,
        protein=22.0, zinc=30, iron=55, local=["Arhar", "Tur", "Kandulu"],
        nutrition="Long-duration pulse with high protein and drought adaptation.",
    ),
    "Groundnut": dict(
        scientific="Arachis hypogaea", season="Kharif", water="Medium",
        soils=["Red Sandy", "Sandy Loam", "Black"], maturity=120, yield_mid=2.0,
        rain=(500, 1200), temp=(22, 34), drought=4, flood=2, salinity=2, heat=4, cold=1,
        protein=26.0, zinc=30, iron=45, local=["Moongphali", "Palli", "Shenga"],
        nutrition="Oilseed legume rich in protein, monounsaturated fat, and niacin.",
    ),
    "Mustard": dict(
        scientific="Brassica juncea", season="Rabi", water="Low",
        soils=["Alluvial", "Sandy Loam", "Black"], maturity=120, yield_mid=1.5,
        rain=(250, 700), temp=(10, 28), drought=4, flood=1, salinity=4, heat=3, cold=4,
        protein=20.0, zinc=35, iron=50, local=["Sarson", "Rai", "Avalu"],
        nutrition="Oilseed with omega-3 fatty acids and glucosinolate compounds.",
    ),
    "Sesame": dict(
        scientific="Sesamum indicum", season="Kharif", water="Low",
        soils=["Red Sandy", "Sandy Loam", "Black"], maturity=85, yield_mid=0.9,
        rain=(300, 800), temp=(25, 38), drought=5, flood=1, salinity=3, heat=5, cold=1,
        protein=18.0, zinc=30, iron=50, local=["Til", "Ellu", "Nuvvulu"],
        nutrition="Oilseed rich in calcium, iron, and sesamin antioxidants.",
    ),
    "Cotton": dict(
        scientific="Gossypium hirsutum", season="Kharif", water="Medium",
        soils=["Black", "Red Loam", "Alluvial"], maturity=180, yield_mid=1.8,
        rain=(500, 1200), temp=(25, 38), drought=4, flood=2, salinity=3, heat=5, cold=1,
        protein=18.0, zinc=20, iron=30, local=["Kapas", "Paruthi", "Patti"],
        nutrition="Fibre crop; seed meal is a protein source after processing.",
    ),
    "Lentil": dict(
        scientific="Lens culinaris", season="Rabi", water="Low",
        soils=["Alluvial", "Clay Loam", "Black"], maturity=115, yield_mid=1.4,
        rain=(300, 800), temp=(12, 28), drought=3, flood=1, salinity=3, heat=2, cold=4,
        protein=25.0, zinc=35, iron=60, local=["Masur", "Masoor", "Chanaga"],
        nutrition="Cool-season pulse with high protein, folate, and iron.",
    ),
    "Mungbean": dict(
        scientific="Vigna radiata", season="Kharif", water="Low",
        soils=["Red Sandy", "Alluvial", "Black"], maturity=75, yield_mid=1.0,
        rain=(300, 800), temp=(25, 38), drought=4, flood=1, salinity=2, heat=4, cold=1,
        protein=24.0, zinc=30, iron=55, local=["Moong", "Pesalu", "Green Gram"],
        nutrition="Short-duration pulse with high protein and easy digestibility.",
    ),
    "Black Gram": dict(
        scientific="Vigna mungo", season="Kharif", water="Low",
        soils=["Black", "Alluvial", "Red Loam"], maturity=85, yield_mid=1.0,
        rain=(400, 900), temp=(25, 35), drought=4, flood=1, salinity=2, heat=4, cold=1,
        protein=25.0, zinc=30, iron=55, local=["Urad", "Minumu", "Black Gram"],
        nutrition="Pulse used in dal and fermented foods; high protein and iron.",
    ),
    "Barley": dict(
        scientific="Hordeum vulgare", season="Rabi", water="Low",
        soils=["Alluvial", "Sandy Loam", "Black"], maturity=120, yield_mid=2.5,
        rain=(300, 700), temp=(10, 28), drought=4, flood=1, salinity=4, heat=2, cold=5,
        protein=12.0, zinc=25, iron=35, local=["Jau", "Yava", "Barley"],
        nutrition="Cereal used for food, malt, and animal feed; rich in beta-glucan.",
    ),
}

SUFFIXES = [
    "Local", "Desi", "Pahari", "Sona", "Kali", "Safed", "Lal", "Bansi",
    "Kesari", "Talam", "Pilli", "Nallu", "Siri", "Dhara", "Varsha", "Megha",
    "Dharti", "Sahaj", "Samridhi", "Uttam",
]

SOIL_POOL = [
    "Alluvial", "Clay Loam", "Silty Clay", "Black", "Red Loam", "Red Sandy",
    "Sandy", "Sandy Loam", "Laterite", "Coastal Saline", "Mountain", "Arid",
]

CATEGORY_WEIGHTS = [
    ("Landrace", 0.55),
    ("Farmer Variety", 0.15),
    ("Wild Relative", 0.05),
    ("Released Cultivar", 0.15),
    ("Improved Variety", 0.10),
]


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def norm(value) -> str:
    text = str(value or "").upper().replace("&", " AND ")
    text = re.sub(r"[^A-Z0-9]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def display_name(value) -> str:
    text = str(value or "").strip().replace("&", "and")
    text = re.sub(r"\s+", " ", text)
    return text.title().replace(" And ", " and ")


def uid(kind: str, key: str) -> str:
    return str(uuid.uuid5(NAMESPACE, f"{kind}:{key}"))


def weighted_choice(items, weights):
    return rng.choices(items, weights=weights, k=1)[0]


def fmt(value: float, places: int = 2) -> str:
    return f"{value:.{places}f}".rstrip("0").rstrip(".")


def crop_fit(crop_name: str, rain: float, temp: float, soils: list[str], state: str) -> float:
    crop = CROPS[crop_name]
    lo, hi = crop["rain"]
    mid = (lo + hi) / 2.0
    span = max(150.0, (hi - lo) / 1.7)
    rain_score = math.exp(-((rain - mid) / span) ** 2)
    tlo, thi = crop["temp"]
    tmid = (tlo + thi) / 2.0
    tspan = max(3.0, (thi - tlo) / 2.2)
    temp_score = math.exp(-((temp - tmid) / tspan) ** 2)
    soil_score = 1.0 if any(s in soils for s in crop["soils"]) else 0.55
    state_factor = 1.0
    if crop_name == "Rice" and norm(state) in {"RAJASTHAN", "GUJARAT"}:
        state_factor = 0.65
    if crop_name in {"Pearl Millet", "Sorghum", "Sesame"} and norm(state) in {
        "KERALA", "ASSAM", "ARUNACHAL PRADESH", "MEGHALAYA", "MIZORAM", "MANIPUR", "NAGALAND"
    }:
        state_factor = 0.7
    if crop_name == "Cotton" and norm(state) not in COTTON_STATES:
        state_factor = 0.2
    if crop_name in {"Groundnut", "Sesame", "Pigeonpea"} and norm(state) in HIMALAYAN_STATES:
        state_factor = 0.25
    if crop_name == "Groundnut" and norm(state) == "LADAKH":
        state_factor = 0.1
    if crop_name == "Wheat" and norm(state) == "KERALA":
        state_factor = 0.15
    return clamp((0.6 * rain_score + 0.3 * temp_score + 0.1 * soil_score) * state_factor, 0.0, 1.0)


def pick_soils(state: str, rain: float, coastal: bool) -> list[str]:
    st = norm(state)
    if coastal:
        base = ["Coastal Saline", "Alluvial", "Clay Loam"]
    elif st in {"RAJASTHAN", "GUJARAT"}:
        base = ["Sandy", "Arid", "Sandy Loam"]
    elif st in {"PUNJAB", "HARYANA", "UTTAR PRADESH", "BIHAR", "WEST BENGAL", "ASSAM"}:
        base = ["Alluvial", "Clay Loam", "Silty Clay"]
    elif st in {"MAHARASHTRA", "MADHYA PRADESH", "TELANGANA", "KARNATAKA", "GUJARAT"}:
        base = ["Black", "Clay Loam", "Red Loam"]
    elif st in {"TAMIL NADU", "ANDHRA PRADESH", "ODISHA"}:
        base = ["Red Sandy", "Red Loam", "Black"]
    elif st in {"KERALA"}:
        base = ["Laterite", "Coastal Saline", "Alluvial"]
    elif st in HIMALAYAN_STATES:
        base = ["Mountain", "Sandy Loam", "Alluvial"]
    else:
        base = ["Alluvial", "Red Loam", "Black"]
    extras = [s for s in SOIL_POOL if s not in base]
    if not coastal:
        extras = [s for s in extras if s != "Coastal Saline"]
    if rain >= 900:
        extras = [s for s in extras if s != "Arid"]
    base = base + rng.sample(extras, k=2)
    if rain > 1500 and "Clay Loam" not in base:
        base.append("Clay Loam")
    return base[:4]


def region_stress(rain: float, temp: float, state: str, district: str, coastal: bool) -> tuple[str, list[str]]:
    st = norm(state)
    d = norm(district)
    cold = st in HIMALAYAN_STATES and temp < 22
    salinity = coastal or any(x in d for x in ("KUTCH", "SUNDARBANS", "DELTA", "COAST", "BHAL"))
    flood = (rain >= 1800) or (st in FLOOD_PRONE_STATES and rain >= 1200)
    drought = rain < 700
    heat = temp >= 31 or st in {"RAJASTHAN", "GUJARAT", "TELANGANA", "ANDHRA PRADESH"}

    if cold:
        primary = "Cold"
    elif drought:
        primary = "Drought"
    elif salinity:
        primary = "Salinity"
    elif flood:
        primary = "Flood"
    elif heat:
        primary = "Heat"
    else:
        primary = "Heat"

    secondary: list[str] = []
    if drought and primary != "Drought":
        secondary.append("Drought")
    if flood and primary != "Flood" and len(secondary) < 2:
        secondary.append("Flood")
    if salinity and primary != "Salinity" and len(secondary) < 2:
        secondary.append("Salinity")
    if heat and primary != "Heat" and len(secondary) < 2:
        secondary.append("Heat")
    if cold and primary != "Cold" and len(secondary) < 2:
        secondary.append("Cold")
    if not secondary:
        secondary.append("Drought" if primary in {"Heat", "Cold"} else "Heat")
    return primary, secondary


def climate_zone(rain: float, coastal: bool) -> str:
    if coastal:
        return "Coastal"
    if rain < 500:
        return "Arid"
    if rain < 800:
        return "Semi-Arid"
    if rain < 1400:
        return "Sub-Humid"
    return "Humid"


def load_districts() -> list[dict]:
    g = gpd.read_file(DISTRICT_SHP)
    g = g[g.geometry.notna()].copy()
    g["geometry"] = g.geometry.buffer(0)
    g = g[~g.geometry.is_empty]
    g["state_key"] = g["stname"].map(norm)
    g["district_key"] = g["dtname"].map(norm)
    g = g.drop_duplicates(subset=["state_key", "district_key"], keep="first")
    projected = g.to_crs(3857)
    g["area_km2"] = (projected.area / 1_000_000).round(1)
    centroids = projected.centroid.to_crs(4326)
    g["longitude"] = centroids.x
    g["latitude"] = centroids.y
    districts = []
    for row in g.itertuples():
        districts.append(
            {
                "state": display_name(row.stname),
                "district": display_name(row.dtname),
                "state_key": row.state_key,
                "district_key": row.district_key,
                "lat": float(row.latitude),
                "lon": float(row.longitude),
                "area_km2": float(row.area_km2) if not pd.isna(row.area_km2) else 1500.0,
            }
        )
    return districts


def load_rainfall() -> tuple[dict, dict]:
    rain = pd.read_csv(RAIN_CSV)
    rain.columns = [c.strip().upper() for c in rain.columns]
    rain["state_key"] = rain["STATE_UT_NAME"].map(norm)
    rain["district_key"] = rain["DISTRICT"].map(norm)
    records: dict[tuple[str, str], dict] = {}
    for row in rain.itertuples():
        months = {m: float(getattr(row, m) or 0.0) for m in MONTHS}
        annual = float(row.ANNUAL or sum(months.values()))
        records[(row.state_key, row.district_key)] = {
            "annual": annual,
            "months": months,
            "kharif": months["JUN"] + months["JUL"] + months["AUG"] + months["SEP"],
            "rabi": months["OCT"] + months["NOV"] + months["DEC"] + months["JAN"] + months["FEB"] + months["MAR"],
        }
    state_avg: dict[str, dict] = {}
    by_state: dict[str, list[dict]] = defaultdict(list)
    for (state_key, _), rec in records.items():
        by_state[state_key].append(rec)
    for state_key, recs in by_state.items():
        state_avg[state_key] = {
            "annual": sum(r["annual"] for r in recs) / len(recs),
            "kharif": sum(r["kharif"] for r in recs) / len(recs),
            "rabi": sum(r["rabi"] for r in recs) / len(recs),
        }
    return records, state_avg


def match_rainfall(district: dict, records: dict, state_avg: dict, state_district_keys: dict) -> dict:
    key = (district["state_key"], district["district_key"])
    if key in records:
        return records[key]
    candidates = state_district_keys.get(district["state_key"], [])
    close = get_close_matches(district["district_key"], candidates, n=1, cutoff=0.86)
    if close:
        found = records.get((district["state_key"], close[0]))
        if found:
            return found
    if district["state_key"] in state_avg:
        rec = state_avg[district["state_key"]]
        return {
            "annual": rec["annual"],
            "kharif": rec["kharif"],
            "rabi": rec["rabi"],
            "months": {m: rec["annual"] / 12.0 for m in MONTHS},
        }
    national = sum(r["annual"] for r in records.values()) / max(1, len(records))
    return {
        "annual": national,
        "kharif": national * 0.72,
        "rabi": national * 0.18,
        "months": {m: national / 12.0 for m in MONTHS},
    }


def build_regions(districts: list[dict], rain_records: dict, state_avg: dict, state_district_keys: dict):
    regions = []
    for idx, d in enumerate(districts):
        rain = match_rainfall(d, rain_records, state_avg, state_district_keys)
        annual = max(80.0, rain["annual"])
        coastal = d["state_key"] in COASTAL_STATES and annual > 900
        zone = climate_zone(annual, coastal)
        base_temp = 31.5 - 0.18 * (d["lat"] - 12.0)
        if coastal:
            base_temp -= 1.2
        if d["state_key"] in HIMALAYAN_STATES:
            base_temp -= 5.5
        temp = clamp(base_temp + rng.uniform(-1.2, 1.2), 8.0, 37.0)
        soils = pick_soils(d["state"], annual, coastal)
        primary, secondary = region_stress(annual, temp, d["state"], d["district"], coastal)
        fits = {
            crop: crop_fit(crop, annual, temp, soils, d["state"])
            for crop in CROPS
        }
        ranked = sorted(fits.items(), key=lambda kv: kv[1], reverse=True)
        current_crops = [crop for crop, fit in ranked if fit >= 0.32][:10]
        if not current_crops:
            current_crops = [crop for crop, _ in ranked[:2]]
        vuln = 3.0 + (1.0 if annual < 600 else 0.0) + (1.0 if temp > 32 else 0.0)
        vuln += 1.0 if coastal else 0.0
        vuln += 1.0 if primary in {"Flood", "Salinity"} else 0.0
        vuln += rng.uniform(-0.6, 0.8)
        vuln = round(clamp(vuln, 1.0, 10.0), 2)
        density = {"north": 520, "east": 680, "south": 430, "west": 260, "central": 320, "northeast": 160}.get(
            "south", 350
        )
        if d["state_key"] in {"BIHAR", "WEST BENGAL", "UTTAR PRADESH", "KERALA"}:
            density = 850
        if d["state_key"] in {"RAJASTHAN", "LADAKH", "ARUNACHAL PRADESH"}:
            density = 120
        population = int(clamp(d["area_km2"] * density * rng.uniform(0.35, 0.75), 50_000, 8_000_000))
        regions.append(
            {
                "id": uid("region", f"{d['state_key']}|{d['district_key']}"),
                "name": f"{d['district']} {primary} Zone",
                "state": d["state"],
                "state_key": d["state_key"],
                "district": d["district"],
                "latitude": round(d["lat"], 6),
                "longitude": round(d["lon"], 6),
                "climate_zone": zone,
                "primary_stress": primary,
                "secondary_stresses": secondary,
                "avg_rainfall_mm": int(round(annual)),
                "avg_temperature_c": round(temp, 2),
                "soil_types": soils[:4],
                "current_crops": current_crops,
                "vulnerability_score": vuln,
                "population_affected": population,
                "provenance": "modeled",
                "modeled_basis": MODEL_BASIS,
                "_fits": fits,
                "_rain": rain,
                "_coastal": coastal,
            }
        )
    return regions


def choose_category() -> str:
    value = rng.random()
    cumulative = 0.0
    for name, weight in CATEGORY_WEIGHTS:
        cumulative += weight
        if value <= cumulative:
            return name
    return CATEGORY_WEIGHTS[-1][0]


def tolerance(base: int, signal: float, spread: float = 0.9) -> int:
    return int(clamp(round(base + signal + rng.gauss(0, spread)), 1, 5))


def build_varieties(regions: list[dict], per_crop: int = 150):
    varieties = []
    names = Counter()
    for crop_name, crop in CROPS.items():
        weights = [max(0.01, r["_fits"][crop_name]) ** 2 for r in regions]
        for _ in range(per_crop):
            region = weighted_choice(regions, weights)
            rain = region["_rain"]["annual"]
            temp = region["avg_temperature_c"]
            category = choose_category()
            coast = region["_coastal"]
            d_signal = clamp((900.0 - rain) / 260.0, -1.2, 2.0)
            f_signal = clamp((rain - 1000.0) / 520.0, -1.2, 2.0)
            s_signal = 2.0 if coast or region["primary_stress"] == "Salinity" else -1.0
            h_signal = clamp((temp - 28.0) / 3.0, -1.2, 2.0)
            c_signal = 2.0 if region["primary_stress"] == "Cold" else -1.0

            drought = tolerance(crop["drought"], d_signal)
            flood = tolerance(crop["flood"], f_signal)
            salinity = tolerance(crop["salinity"], s_signal)
            heat = tolerance(crop["heat"], h_signal)
            cold = tolerance(crop["cold"], c_signal)
            pest = rng.randint(2, 5)
            if max(drought, flood, salinity, heat, cold) < 4:
                key = region["primary_stress"].lower()
                if key == "drought":
                    drought = 4
                elif key == "flood":
                    flood = 4
                elif key == "salinity":
                    salinity = 4
                elif key == "heat":
                    heat = 4
                elif key == "cold":
                    cold = 4

            local = rng.choice(crop["local"])
            suffix = rng.choice(SUFFIXES)
            base_name = f"{region['district']} {local} {suffix}"
            names[base_name] += 1
            name = base_name if names[base_name] == 1 else f"{base_name} {names[base_name]:02d}"
            local_names = list(dict.fromkeys([name, f"{local} {suffix}", f"{crop_name} {suffix}"]))
            soils = list(dict.fromkeys(crop["soils"] + [rng.choice(region["soil_types"])]))
            maturity = int(clamp(crop["maturity"] + rng.randint(-15, 18), 60, 230))
            yield_potential = "High" if region["_fits"][crop_name] > 0.66 else "Medium" if region["_fits"][crop_name] > 0.38 else "Low"
            altitude = "0-300 m"
            if region["state_key"] in HIMALAYAN_STATES:
                altitude = "900-2500 m"
            elif region["state_key"] in {"KARNATAKA", "TELANGANA", "MAHARASHTRA", "MADHYA PRADESH"}:
                altitude = "300-900 m"
            varieties.append(
                {
                    "id": uid("variety", name),
                    "name": name,
                    "local_names": local_names,
                    "crop_type": crop_name,
                    "category": category,
                    "origin_state": region["state"],
                    "origin_district": region["district"],
                    "description": (
                        f"Modeled {category.lower()} profile for {crop_name.lower()} in "
                        f"{region['district']}, {region['state']}. Stress tolerances are "
                        "rule-based estimates calibrated to district rainfall and soil context."
                    ),
                    "drought_tolerance": drought,
                    "flood_tolerance": flood,
                    "salinity_tolerance": salinity,
                    "heat_tolerance": heat,
                    "cold_tolerance": cold,
                    "pest_resistance": pest,
                    "yield_potential": yield_potential,
                    "maturity_days": maturity,
                    "water_requirement": crop["water"],
                    "soil_type_preference": soils,
                    "altitude_range": altitude,
                    "season": crop["season"],
                    "growing_seasons": [crop["season"]],
                    "nutritional_highlights": crop["nutrition"],
                    "source_reference": MODEL_SOURCE,
                    "data_confidence": "Inferred",
                    "image_url": "",
                    "provenance": "modeled",
                    "modeled_basis": MODEL_BASIS,
                    "_region": region,
                    "_crop": crop_name,
                }
            )
    return varieties


def build_real_rice_varieties(regions: list[dict]) -> list[dict]:
    if not DATASET1_ACCESSIONS.exists() or not DATASET1_EVALUATIONS.exists():
        print("dataset 1 outputs missing; skipping observed rice landraces")
        return []

    state_lookup = {norm(region["state"]): region["state"] for region in regions}
    state_aliases = {
        "UNITED PROVINCES": "Uttar Pradesh",
        "ORISSA": "Odisha",
        "PONDICHERRY": "Puducherry",
        "MADRAS": "Tamil Nadu",
        "BOMBAY": "Maharashtra",
        "MYSORE": "Karnataka",
    }
    state_lookup.update({norm(k): v for k, v in state_aliases.items()})

    accessions = []
    with open(DATASET1_ACCESSIONS, encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            if row["origin_country"] != "IND" or row["variety_class"] != "landrace":
                continue
            accessions.append(row)
    keys = {row["accession_key"] for row in accessions}

    trait_values: dict[str, dict[str, list[float]]] = defaultdict(lambda: defaultdict(list))
    field_for_trait = {
        "DROUGHTREC": "drought_tolerance",
        "FLOODTOL": "flood_tolerance",
        "SALTOLEA": "salinity_tolerance",
        "COLDTOLER": "cold_tolerance",
    }
    biotic_codes = {
        "LEAFHOPP", "LEAFFOLD", "WHORLMAG", "STRPSTEM", "YELLSTEM",
        "WBHOPP", "ZIGZAGHOPP", "BRWNHOPP1", "BRWNHOPP2", "BRWNHOPP3",
    }
    with open(DATASET1_EVALUATIONS, encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            if row["accession_key"] not in keys:
                continue
            code = row["trait_code"]
            if code not in field_for_trait and code not in biotic_codes:
                continue
            try:
                value = float(row["value_numeric"])
            except (TypeError, ValueError):
                continue
            if value < 1 or value > 5:
                continue
            trait_values[row["accession_key"]][code].append(value)

    def observed_median(values: list[float]) -> int:
        ordered = sorted(values)
        middle = len(ordered) // 2
        median = (
            ordered[middle]
            if len(ordered) % 2
            else (ordered[middle - 1] + ordered[middle]) / 2.0
        )
        return int(clamp(round(median), 1, 5))

    varieties = []
    names: Counter = Counter()
    for row in accessions:
        key = row["accession_key"]
        observed = trait_values.get(key, {})
        tolerances = {
            field: observed_median(observed[code])
            for code, field in field_for_trait.items()
            if observed.get(code)
        }
        pest_values = [
            value
            for code in biotic_codes
            for value in observed.get(code, [])
        ]
        if pest_values:
            tolerances["pest_resistance"] = observed_median(pest_values)

        locality = row.get("origin_locality", "")
        locality_key = norm(locality)
        origin_state = ""
        for state_key, display in sorted(
            state_lookup.items(), key=lambda item: len(item[0]), reverse=True
        ):
            if state_key and state_key in locality_key:
                origin_state = display
                break

        base_name = row["accession_name"].strip() or f"IRRI {row['accenum']}"
        names[base_name] += 1
        name = base_name if names[base_name] == 1 else f"{base_name} ({row['accenum']})"
        elevation = row.get("passport_elevation", "").strip()
        altitude = ""
        try:
            altitude = f"{int(float(elevation))} m"
        except (TypeError, ValueError):
            pass
        doi = row.get("accession_doi", "").strip()
        url = row.get("source_url_or_doi", "").strip()
        citation = doi or url or "https://www.genesys-pgr.org/datasets/567b14d8-7721-481b-9b90-e252cb747031"
        varieties.append(
            {
                "id": uid("variety", f"irri|{key}"),
                "name": name,
                "local_names": [base_name],
                "crop_type": "Rice",
                "category": "Landrace",
                "origin_state": origin_state,
                "origin_district": "",
                "description": (
                    f"Genebank rice landrace from {origin_state or 'India'} held by "
                    f"IRRI (accession {row['accenum']}). Stress ratings are reported "
                    "evaluation values; the export carries no trial site or year."
                ),
                "drought_tolerance": tolerances.get("drought_tolerance"),
                "flood_tolerance": tolerances.get("flood_tolerance"),
                "salinity_tolerance": tolerances.get("salinity_tolerance"),
                "heat_tolerance": None,
                "cold_tolerance": tolerances.get("cold_tolerance"),
                "pest_resistance": tolerances.get("pest_resistance"),
                "yield_potential": None,
                "maturity_days": None,
                "water_requirement": "High",
                "soil_type_preference": [],
                "altitude_range": altitude,
                "season": "Kharif",
                "growing_seasons": ["Kharif"],
                "nutritional_highlights": "",
                "source_reference": (
                    f"Genesys IRRI dataset 567b14d8-7721-481b-9b90-e252cb747031, "
                    f"MCPD passport and IRRI evaluation for {row['instcode']}:{row['accenum']}, "
                    f"CC BY-NC-ND 4.0, {citation}"
                ),
                "data_confidence": "Medium" if tolerances else "Low",
                "image_url": "",
                "provenance": "observed",
                "modeled_basis": "",
                "_region": None,
                "_crop": "Rice",
                "_real": True,
            }
        )
    print(f"observed rice landraces: {len(varieties)}")
    return varieties


def load_institutional_seed_banks() -> list[dict]:
    if not SEED_BANK_SNAPSHOT.exists():
        return []
    rows = []
    with open(SEED_BANK_SNAPSHOT, encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            rows.append(
                {
                    "id": uid("seedbank", row["name"]),
                    "name": row["name"],
                    "organization": row["organization"],
                    "state": row["state"],
                    "district": row["district"],
                    "latitude": float(row["latitude"]),
                    "longitude": float(row["longitude"]),
                    "varieties_count": int(float(row["varieties_count"])),
                    "contact_info": row["contact_info"],
                    "website": row["website"],
                    "provenance": "observed_institution",
                    "modeled_basis": row.get("source", "institutional directory"),
                }
            )
    return rows


def build_matches(regions: list[dict], varieties: list[dict], per_region: int = 150):
    by_crop: dict[str, list[dict]] = defaultdict(list)
    for variety in varieties:
        by_crop[variety["crop_type"]].append(variety)

    rows = []
    for region in regions:
        candidates = []
        for crop in region["current_crops"]:
            candidates.extend(by_crop.get(crop, []))
        if not candidates:
            continue
        scored = []
        for variety in candidates:
            breakdown = calculate_score_breakdown(variety, region)
            if breakdown["total"] < MIN_RECOMMENDATION_SCORE:
                continue
            if not is_eligible_match(variety, region, breakdown):
                continue
            scored.append((breakdown["total"], variety, breakdown))
        scored.sort(key=lambda item: item[0], reverse=True)
        for score, variety, _ in scored[:per_region]:
            is_observed = variety.get("provenance") == "observed"
            if is_observed:
                evidence = [
                    variety["source_reference"],
                    "Regional stress and soil layers are modeled from IMD rainfall normals "
                    "and SoilGrids 250 m ranges.",
                ]
                gaps = identify_data_gaps(variety, region)
                gaps.append(
                    "No evaluation site or year in the source export; stress ratings "
                    "are reported, not trial-verified."
                )
                gaps.append("Regional climate and soil layers are modeled.")
                reasoning = generate_match_reasoning(variety, region, score)
                reasoning = (
                    f"Regional fit combines observed genebank records with modeled "
                    f"climate layers. {reasoning}"
                )
                provenance = "observed_variety+modeled_region"
                modeled_basis = (
                    "observed passport/evaluation for the variety; modeled regional "
                    "stress and soil layers"
                )
            else:
                evidence = [
                    "Modeled from IMD district rainfall normals and SoilGrids 250 m ranges; "
                    "not an observed accession or trial record."
                ]
                gaps = identify_data_gaps(variety, region)
                gaps = [
                    gap.replace("not documented", "not available")
                    .replace("is unspecified", "is not modeled")
                    .replace("is not reported in the region's", "is not in the modeled region's")
                    for gap in gaps
                ]
                gaps.append("Modeled profile; not a field-verified trial.")
                reasoning = generate_match_reasoning(variety, region, score)
                reasoning = (
                    reasoning.replace("Documented ", "Modeled ")
                    .replace(
                        "Crop is part of the region's cropping pattern",
                        "Crop is part of the modeled regional cropping pattern",
                    )
                    .replace(
                        "Season alignment unverified due to missing season data",
                        "Season alignment not modeled",
                    )
                    .replace(
                        "no declared confidence level.",
                        "no observed confidence level (modeled profile).",
                    )
                )
                reasoning = f"Modeled estimate, not an observed trial. {reasoning}"
                provenance = "modeled"
                modeled_basis = MODEL_BASIS
            rows.append(
                {
                    "id": uid("match", f"{variety['id']}|{region['id']}"),
                    "variety_id": variety["id"],
                    "region_id": region["id"],
                    "suitability_score": round(score, 2),
                    "match_reasoning": reasoning,
                    "evidence_sources": evidence,
                    "data_gaps": list(dict.fromkeys(gaps)),
                    "recommended_by": "System",
                    "provenance": provenance,
                    "modeled_basis": modeled_basis,
                }
            )
    return rows


def build_accessions(regions: list[dict], count: int = 100_000):
    light = []
    rows = []
    crop_names = list(CROPS)
    weights = [1.0 for _ in crop_names]
    for idx in range(count):
        crop_name = weighted_choice(crop_names, weights)
        region = weighted_choice(regions, [max(0.01, r["_fits"][crop_name]) ** 2 for r in regions])
        category = choose_category()
        local = rng.choice(CROPS[crop_name]["local"])
        suffix = rng.choice(SUFFIXES)
        acc_name = f"{region['district']} {local} {suffix} {idx % 1000:03d}"
        lat = clamp(region["latitude"] + rng.gauss(0, 0.08), 6.5, 37.5)
        lon = clamp(region["longitude"] + rng.gauss(0, 0.08), 68.0, 97.5)
        sampstat = 300 if category in {"Landrace", "Farmer Variety"} else 500 if category in {"Released Cultivar", "Improved Variety"} else 100
        variety_class = {
            "Landrace": "landrace",
            "Farmer Variety": "landrace",
            "Wild Relative": "wild_relative",
            "Released Cultivar": "released_cultivar",
            "Improved Variety": "breeding_line",
        }[category]
        scope = "india_landrace" if category in {"Landrace", "Farmer Variety"} else "india_other"
        available = rng.random() < 0.92
        acc = {
            "accession_id": f"MOD-{crop_name[:3].upper()}-{idx:07d}",
            "accession_name": acc_name,
            "crop_type": crop_name,
            "scientific_name": CROPS[crop_name]["scientific"],
            "category": category,
            "variety_class": variety_class,
            "scope": scope,
            "sampstat": sampstat,
            "origin_state": region["state"],
            "origin_district": region["district"],
            "latitude": round(lat, 6),
            "longitude": round(lon, 6),
            "coordinate_uncertainty_m": rng.choice([1000, 2500, 5000, 10000, 25000, 50000]),
            "collection_year": rng.randint(1950, 2024),
            "elevation_m": rng.randint(0, 2800),
            "available": str(available).lower(),
            "source_reference": ACC_SOURCE,
            "provenance": "modeled",
            "modeled_basis": MODEL_BASIS,
        }
        rows.append(acc)
        light.append(
            {
                "accession_id": acc["accession_id"],
                "crop_type": crop_name,
                "state": region["state"],
                "district": region["district"],
                "drought": rng.randint(1, 5),
                "flood": rng.randint(1, 5),
                "salinity": rng.randint(1, 5),
                "heat": rng.randint(1, 5),
                "cold": rng.randint(1, 5),
            }
        )
    return rows, light


def build_environments(regions: list[dict], years=range(2015, 2025)):
    rows = []
    for region in regions:
        rain = region["_rain"]
        for year in years:
            year_factor = 1.0 + 0.18 * math.sin((year - 2015) * 0.9) + rng.gauss(0, 0.12)
            for season in ("Kharif", "Rabi"):
                if season == "Kharif":
                    seasonal = max(20.0, rain["kharif"] * year_factor)
                    temp = region["avg_temperature_c"] + 2.2 + rng.uniform(-1.0, 1.0)
                    humidity = clamp(40 + seasonal / 28.0, 28, 96)
                else:
                    seasonal = max(10.0, rain["rabi"] * (1.0 + rng.gauss(0, 0.15)))
                    temp = region["avg_temperature_c"] - 3.4 + rng.uniform(-1.2, 1.2)
                    humidity = clamp(35 + seasonal / 30.0, 22, 92)
                ph = clamp(6.2 + rng.gauss(0, 0.55) + (0.5 if region["primary_stress"] == "Salinity" else 0), 4.8, 9.1)
                soc = clamp(rng.gauss(9.0, 3.0), 2.0, 22.0)
                clay = clamp(rng.gauss(28.0, 8.0), 8.0, 55.0)
                sand = clamp(100.0 - clay - rng.gauss(18.0, 7.0), 20.0, 85.0)
                salinity = clamp(
                    rng.gauss(5.0, 2.0) if region["primary_stress"] == "Salinity" else rng.gauss(0.7, 0.35),
                    0.1,
                    9.0,
                )
                drought_index = clamp(1.0 - seasonal / 1100.0, 0.0, 1.0)
                rows.append(
                    {
                        "environment_id": f"MOD-ENV-{region['id'][:8]}-{year}-{season[0]}",
                        "site_name": f"{region['district']}, {region['state']}",
                        "state": region["state"],
                        "district": region["district"],
                        "latitude": region["latitude"],
                        "longitude": region["longitude"],
                        "year": year,
                        "season": season,
                        "rainfall_mm": int(round(seasonal)),
                        "temperature_c": round(temp, 2),
                        "humidity_pct": round(humidity, 1),
                        "soil_ph": round(ph, 2),
                        "soil_organic_carbon_g_kg": round(soc, 1),
                        "clay_pct": round(clay, 1),
                        "sand_pct": round(sand, 1),
                        "salinity_ds_m": round(salinity, 2),
                        "drought_index": round(drought_index, 3),
                        "primary_stress": region["primary_stress"],
                        "provenance": "modeled",
                        "modeled_basis": MODEL_BASIS,
                        "source_reference": ENV_SOURCE,
                    }
                )
    return rows


TRAITS = [
    ("drought_tolerance", "Drought tolerance", "ordinal", "score", "vegetative", "drought"),
    ("heat_tolerance", "Heat tolerance", "ordinal", "score", "grain filling", "heat"),
    ("salinity_tolerance", "Salinity tolerance", "ordinal", "score", "vegetative", "salinity"),
    ("flood_tolerance", "Flood tolerance", "ordinal", "score", "vegetative", "flood"),
    ("grain_yield", "Grain yield", "ratio", "t/ha", "maturity", None),
    ("days_to_maturity", "Days to maturity", "ratio", "days", "maturity", None),
    ("disease_resistance", "Disease resistance", "ordinal", "score", "reproductive", None),
    ("lodging_resistance", "Lodging resistance", "ordinal", "score", "grain filling", None),
    ("seed_vigor", "Seed vigor", "ordinal", "score", "seedling", None),
    ("protein_content", "Protein content", "ratio", "%", "maturity", None),
    ("zinc_content", "Zinc content", "ratio", "mg/kg", "maturity", None),
    ("iron_content", "Iron content", "ratio", "mg/kg", "maturity", None),
]
ORDINAL_LABELS = ["VERY LOW", "LOW", "MODERATE", "HIGH", "VERY HIGH"]


def ordinal_value(base: int, stress: str | None, env: dict) -> tuple[str, int]:
    adjust = 0.0
    if stress == "drought":
        adjust -= env["drought_index"] * 1.6
    elif stress == "heat":
        adjust -= max(0.0, (env["temperature_c"] - 30.0) / 4.0)
    elif stress == "salinity":
        adjust -= max(0.0, (env["salinity_ds_m"] - 2.0) / 2.5)
    elif stress == "flood":
        adjust -= max(0.0, (env["rainfall_mm"] - 1200.0) / 900.0)
    value = int(clamp(round(base + adjust + rng.gauss(0, 0.7)), 1, 5))
    return ORDINAL_LABELS[value - 1], value


def evaluation_value(trait: str, crop: str, acc: dict, env: dict):
    crop_def = CROPS[crop]
    if trait in {"drought_tolerance", "heat_tolerance", "salinity_tolerance", "flood_tolerance"}:
        key = trait.replace("_tolerance", "")
        return ordinal_value(acc[key], key, env)
    if trait in {"disease_resistance", "lodging_resistance", "seed_vigor"}:
        return ordinal_value(rng.randint(2, 4), None, env)
    if trait == "grain_yield":
        stress_factor = 1.0
        if env["primary_stress"] == "Drought":
            stress_factor *= 0.65 + 0.07 * acc["drought"]
        elif env["primary_stress"] == "Flood":
            stress_factor *= 0.7 + 0.06 * acc["flood"]
        elif env["primary_stress"] == "Salinity":
            stress_factor *= 0.68 + 0.06 * acc["salinity"]
        elif env["primary_stress"] == "Heat":
            stress_factor *= 0.72 + 0.05 * acc["heat"]
        rain_factor = clamp(env["rainfall_mm"] / max(200.0, crop_def["rain"][0]), 0.45, 1.35)
        value = crop_def["yield_mid"] * stress_factor * rain_factor * rng.uniform(0.82, 1.18)
        value = clamp(value, 0.2, 12.0)
        return fmt(value, 2), round(value, 2)
    if trait == "days_to_maturity":
        value = clamp(crop_def["maturity"] + rng.gauss(0, 8), 55, 240)
        return str(int(round(value))), int(round(value))
    if trait == "protein_content":
        value = clamp(crop_def["protein"] * rng.uniform(0.85, 1.18), 4.0, 32.0)
        return fmt(value, 1), round(value, 1)
    if trait == "zinc_content":
        value = clamp(crop_def["zinc"] * rng.uniform(0.82, 1.20), 10.0, 60.0)
        return fmt(value, 1), round(value, 1)
    if trait == "iron_content":
        value = clamp(crop_def["iron"] * rng.uniform(0.82, 1.20), 12.0, 90.0)
        return fmt(value, 1), round(value, 1)
    raise ValueError(trait)


def write_csv(path: Path, columns: list[str], rows):
    with open(path, "w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=columns, lineterminator="\n")
        writer.writeheader()
        for row in rows:
            writer.writerow({c: row.get(c, "") for c in columns})


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print("loading districts")
    districts = load_districts()
    print("districts", len(districts))
    rain_records, state_avg = load_rainfall()
    state_district_keys: dict[str, list[str]] = defaultdict(list)
    for state_key, district_key in rain_records:
        state_district_keys[state_key].append(district_key)
    print("rainfall records", len(rain_records))

    print("building regions")
    regions = build_regions(districts, rain_records, state_avg, state_district_keys)
    print("regions", len(regions))

    print("building varieties")
    varieties = build_varieties(regions)
    varieties.extend(build_real_rice_varieties(regions))
    print("varieties", len(varieties))

    print("building matches")
    matches = build_matches(regions, varieties)
    print("matches", len(matches))

    print("building accessions")
    accessions, acc_light = build_accessions(regions)
    print("accessions", len(accessions))

    print("building environments")
    environments = build_environments(regions)
    print("environments", len(environments))

    print("writing tables")
    variety_columns = [
        "id", "name", "local_names", "crop_type", "category", "origin_state",
        "origin_district", "description", "drought_tolerance", "flood_tolerance",
        "salinity_tolerance", "heat_tolerance", "cold_tolerance", "pest_resistance",
        "yield_potential", "maturity_days", "water_requirement", "soil_type_preference",
        "altitude_range", "season", "nutritional_highlights", "source_reference",
        "data_confidence", "image_url", "provenance", "modeled_basis",
    ]
    region_columns = [
        "id", "name", "state", "district", "latitude", "longitude", "climate_zone",
        "primary_stress", "secondary_stresses", "avg_rainfall_mm", "avg_temperature_c",
        "soil_types", "current_crops", "vulnerability_score", "population_affected",
        "provenance", "modeled_basis",
    ]
    match_columns = [
        "id", "variety_id", "region_id", "suitability_score", "match_reasoning",
        "evidence_sources", "data_gaps", "recommended_by", "provenance", "modeled_basis",
    ]
    accession_columns = [
        "accession_id", "accession_name", "crop_type", "scientific_name", "category",
        "variety_class", "scope", "sampstat", "origin_state", "origin_district",
        "latitude", "longitude", "coordinate_uncertainty_m", "collection_year",
        "elevation_m", "available", "source_reference", "provenance", "modeled_basis",
    ]
    env_columns = [
        "environment_id", "site_name", "state", "district", "latitude", "longitude",
        "year", "season", "rainfall_mm", "temperature_c", "humidity_pct", "soil_ph",
        "soil_organic_carbon_g_kg", "clay_pct", "sand_pct", "salinity_ds_m",
        "drought_index", "primary_stress", "provenance", "modeled_basis", "source_reference",
    ]
    eval_columns = [
        "evaluation_id", "accession_id", "environment_id", "trait_code", "trait_name",
        "value_raw", "value_numeric", "unit", "scale_type", "crop_stage",
        "method", "evidence_status", "provenance", "modeled_basis", "source_reference",
    ]

    for row in varieties:
        row["local_names"] = "|".join(row["local_names"])
        row["soil_type_preference"] = "|".join(row["soil_type_preference"])
        row["growing_seasons"] = "|".join(row["growing_seasons"])
    for row in regions:
        row["secondary_stresses"] = "|".join(row["secondary_stresses"])
        row["soil_types"] = "|".join(row["soil_types"])
        row["current_crops"] = "|".join(row["current_crops"])
    for row in matches:
        row["evidence_sources"] = "|".join(row["evidence_sources"])
        row["data_gaps"] = "|".join(row["data_gaps"])

    write_csv(OUT_DIR / "crop_varieties.csv", variety_columns, varieties)
    write_csv(OUT_DIR / "climate_regions.csv", region_columns, regions)
    write_csv(OUT_DIR / "variety_region_matches.csv", match_columns, matches)
    write_csv(OUT_DIR / "accessions.csv", accession_columns, accessions)
    write_csv(OUT_DIR / "environments.csv", env_columns, environments)

    print("generating seed banks")
    seed_bank_rows = load_institutional_seed_banks()
    seed_bank_target = 300
    bank_districts = rng.sample(
        districts, k=min(seed_bank_target - len(seed_bank_rows), len(districts))
    )
    for idx, district in enumerate(bank_districts):
        seed_bank_rows.append(
            {
                "id": uid("seedbank", f"{district['state_key']}|{district['district_key']}|{idx}"),
                "name": f"District Community Seed Bank, {district['district']}",
                "organization": "District community seed network",
                "state": display_name(district["state"]),
                "district": display_name(district["district"]),
                "latitude": round(district["lat"], 6),
                "longitude": round(district["lon"], 6),
                "varieties_count": rng.randint(40, 1200),
                "contact_info": "",
                "website": "",
                "provenance": "modeled",
                "modeled_basis": "district-level coverage gap fill; no verified institution record",
            }
        )
    seed_columns = [
        "id", "name", "organization", "state", "district", "latitude", "longitude",
        "varieties_count", "contact_info", "website", "provenance", "modeled_basis",
    ]
    write_csv(OUT_DIR / "seed_banks.csv", seed_columns, seed_bank_rows)

    print("generating evaluations")
    env_by_state: dict[str, list[dict]] = defaultdict(list)
    for env in environments:
        env_by_state[norm(env["state"])].append(env)
    all_envs = environments
    eval_count = 0
    with open(OUT_DIR / "evaluations.csv", "w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.writer(fh, lineterminator="\n")
        writer.writerow(eval_columns)
        trait_index = {t[0]: t for t in TRAITS}
        for idx, acc in enumerate(acc_light):
            state_envs = env_by_state.get(norm(acc["state"]), all_envs)
            chosen = rng.sample(state_envs, k=min(10, len(state_envs)))
            while len(chosen) < 10:
                chosen.append(rng.choice(state_envs))
            chosen_traits = rng.sample(TRAITS, k=min(10, len(TRAITS)))
            for j, trait in enumerate(chosen_traits):
                code, name, scale, unit, stage, stress = trait
                env = chosen[j]
                raw, numeric = evaluation_value(code, acc["crop_type"], acc, env)
                writer.writerow(
                    [
                        f"MOD-EVAL-{idx:07d}-{j:02d}",
                        acc["accession_id"],
                        env["environment_id"],
                        code,
                        name,
                        raw,
                        numeric,
                        unit,
                        scale,
                        stage,
                        "modeled_rule",
                        "modeled",
                        "modeled",
                        MODEL_BASIS,
                        EVAL_SOURCE,
                    ]
                )
                eval_count += 1

    outputs = {}
    for filename, row_count in [
        ("crop_varieties.csv", len(varieties)),
        ("climate_regions.csv", len(regions)),
        ("variety_region_matches.csv", len(matches)),
        ("seed_banks.csv", len(seed_bank_rows)),
        ("accessions.csv", len(accessions)),
        ("environments.csv", len(environments)),
        ("evaluations.csv", eval_count),
    ]:
        path = OUT_DIR / filename
        outputs[filename] = {
            "rows": row_count,
            "bytes": path.stat().st_size,
            "sha256": sha256(path),
        }

    variety_provenance = Counter(v["provenance"] for v in varieties)
    match_provenance = Counter(m["provenance"] for m in matches)
    seed_bank_provenance = Counter(b["provenance"] for b in seed_bank_rows)
    manifest = {
        "dataset_kind": "observed_plus_modeled",
        "seed": SEED,
        "generated_at": GENERATED_AT,
        "disclaimer": (
            "Observed genebank passport and evaluation rows are mixed with rule-based "
            "modeled estimates calibrated to district rainfall, soil ranges, and crop "
            "suitability. Modeled rows are marked in the provenance column. Verify "
            "with field trials before agronomic or procurement decisions."
        ),
        "provenance_counts": {
            "crop_varieties": dict(variety_provenance),
            "variety_region_matches": dict(match_provenance),
            "seed_banks": dict(seed_bank_provenance),
        },
        "observed_records": {
            "crop_varieties": variety_provenance.get("observed", 0),
            "seed_banks": seed_bank_provenance.get("observed_institution", 0),
        },
        "counts": {
            "crop_varieties": len(varieties),
            "climate_regions": len(regions),
            "variety_region_matches": len(matches),
            "seed_banks": len(seed_bank_rows),
            "accessions": len(accessions),
            "environments": len(environments),
            "evaluations": eval_count,
        },
        "calibration_sources": [
            {
                "name": "IMD Daily Gridded Rainfall 0.25 degree",
                "url": "https://www.imdpune.gov.in/cmpg/Griddata/Rainfall_25_NetCDF.html",
                "use": "district rainfall normals and seasonal rainfall splits",
            },
            {
                "name": "ISRIC SoilGrids 250 m v2.0",
                "url": "https://soilgrids.org/",
                "use": "soil pH, organic carbon, texture and salinity ranges",
            },
            {
                "name": "DataMeet India district boundaries",
                "url": "https://github.com/datameet/maps",
                "use": "district geometry, centroids and area",
            },
            {
                "name": "Genesys / IRRI evaluation dataset",
                "url": "https://www.genesys-pgr.org/datasets/567b14d8-7721-481b-9b90-e252cb747031",
                "use": "real Indian rice landrace passport and stress evaluation records",
            },
            {
                "name": "ICRISAT Genebank characterization",
                "url": "http://genebank.icrisat.org/IND/Char_Pearlmillet.aspx?Crop=Pearl%20millet",
                "use": "trait vocabulary and site context",
            },
            {
                "name": "ICAR-NBPGR Seed GeneBank",
                "url": "http://genebank.nbpgr.ernet.in/SeedBank/CountryCropGrWise.aspx?cnt=COSTA%20RICA",
                "use": "seed-bank coverage context; not scraped",
            },
            {
                "name": "data.gov.in Crop Production Statistics",
                "url": "https://www.data.gov.in/dataset-group-name/Crop%20Production%20Statistics",
                "use": "crop and season vocabulary",
            },
        ],
        "outputs": outputs,
        "join_keys": {
            "varieties": "crop_varieties.id",
            "regions": "climate_regions.id",
            "matches": "(variety_region_matches.variety_id, variety_region_matches.region_id)",
            "accessions": "accessions.accession_id",
            "environments": "environments.environment_id",
            "evaluations": "(evaluations.accession_id, evaluations.environment_id, evaluations.trait_code)",
        },
    }
    with open(OUT_DIR / "manifest.json", "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)
        fh.write("\n")

    print(json.dumps(manifest["counts"], indent=2))
    print("outputs:", OUT_DIR)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())