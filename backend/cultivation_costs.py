"""Lookup and scale government cultivation-cost reference data."""

from __future__ import annotations

import csv
import math
from dataclasses import dataclass
from pathlib import Path


DATA_PATH = Path(__file__).resolve().parent / "data" / "cost_of_cultivation_2021_22.csv"
DATA_YEAR = "2021-22"
COST_BASIS = "C2"
COST_BASIS_DEFINITION = (
    "C2 includes paid-out costs and family labour, plus imputed rental value "
    "of owned land and interest on owned fixed capital."
)
SOURCE_NAME = "DES, Government of India (via India Data Portal)"
SOURCE_URL = (
    "https://ckandev.indiadataportal.com/dataset/41388795-3e3d-4c7e-82dc-d36335ad18b9/"
    "resource/be22e37e-acfc-43a9-859c-d4a066489a69"
)

CROP_SOURCE_NAMES = {
    "Barley": "Barley",
    "Black Gram": "Urad",
    "Chickpea": "Gram",
    "Cotton": "Cotton",
    "Finger Millet": "Ragi",
    "Groundnut": "Groundnut",
    "Lentil": "Masur",
    "Maize": "Maize",
    "Mungbean": "Moong",
    "Mustard": "Rapeseed & Mustard (Toria/Taramira)",
    "Pearl Millet": "Bajra",
    "Pigeonpea": "Tur (Arhar)",
    "Rice": "Paddy",
    "Sesame": "Sesamum (Til)",
    "Sorghum": "Jowar",
    "Wheat": "Wheat",
}


@dataclass(frozen=True)
class CultivationCost:
    state: str
    crop_name: str
    year: str
    cost_per_hectare_inr: float


def _normalize_name(value: str) -> str:
    return " ".join(value.casefold().replace("&", "and").split())


def load_cost_records(path: Path = DATA_PATH) -> dict[tuple[str, str], CultivationCost]:
    records: dict[tuple[str, str], CultivationCost] = {}
    with path.open(encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            year = row["year"].strip()
            if year != DATA_YEAR:
                continue

            state = row["state_name"].strip()
            crop_name = row["crop_name"].strip()
            cost = float(row["cul_cost_c2"])
            if not state or not crop_name or not math.isfinite(cost) or cost <= 0:
                raise ValueError(f"Invalid C2 cultivation-cost record: {row!r}")

            key = (_normalize_name(state), _normalize_name(crop_name))
            if key in records:
                raise ValueError(
                    f"Duplicate C2 cultivation-cost record for {state}, {crop_name}, {year}"
                )
            records[key] = CultivationCost(
                state=state,
                crop_name=crop_name,
                year=year,
                cost_per_hectare_inr=cost,
            )
    return records


COST_RECORDS = load_cost_records()


def estimate_cultivation_cost(
    state: str,
    crop_type: str,
    area_hectares: float,
) -> dict[str, object]:
    if not math.isfinite(area_hectares) or area_hectares <= 0:
        raise ValueError("area_hectares must be a finite number greater than zero")

    source_crop = CROP_SOURCE_NAMES.get(crop_type)
    record = (
        COST_RECORDS.get((_normalize_name(state), _normalize_name(source_crop)))
        if source_crop
        else None
    )
    common: dict[str, object] = {
        "state": state,
        "crop_type": crop_type,
        "area_hectares": area_hectares,
        "cost_basis": COST_BASIS,
        "cost_basis_definition": COST_BASIS_DEFINITION,
        "source_name": SOURCE_NAME,
        "source_url": SOURCE_URL,
    }
    if record is None:
        return {
            **common,
            "available": False,
            "data_year": None,
            "cost_per_hectare_inr": None,
            "estimated_cost_inr": None,
            "unavailable_reason": (
                f"No {DATA_YEAR} C2 cost record is available for {crop_type} in {state}."
            ),
        }

    return {
        **common,
        "available": True,
        "data_year": record.year,
        "cost_per_hectare_inr": record.cost_per_hectare_inr,
        "estimated_cost_inr": round(record.cost_per_hectare_inr * area_hectares, 2),
        "unavailable_reason": None,
    }
