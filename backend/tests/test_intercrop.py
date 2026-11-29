"""Tests for the region-first intercrop planner."""

import pytest

from intercrop import build_intercrop_plan


def _variety(
    name: str,
    crop: str,
    *,
    salinity: int = 5,
    maturity: int = 120,
    water: str = "Medium",
) -> dict:
    return {
        "id": name.lower().replace(" ", "-"),
        "name": name,
        "crop_type": crop,
        "category": "Landrace",
        "origin_state": "Andhra Pradesh",
        "description": f"Traditional {crop.lower()} landrace.",
        "salinity_tolerance": salinity,
        "drought_tolerance": 4,
        "flood_tolerance": 2,
        "heat_tolerance": 4,
        "cold_tolerance": 1,
        "pest_resistance": 3,
        "maturity_days": maturity,
        "water_requirement": water,
        "soil_type_preference": ["Clay Loam"],
        "season": "Kharif",
        "data_confidence": "High",
        "source_reference": "Test evaluation record",
    }


@pytest.fixture()
def region():
    return {
        "name": "Guntur Salinity Zone",
        "state": "Andhra Pradesh",
        "district": "Guntur",
        "primary_stress": "salinity",
        "secondary_stresses": ["drought"],
        "current_crops": ["Rice", "Black Gram"],
        "soil_types": ["Clay Loam"],
        "primary_season": "Kharif",
    }


@pytest.fixture()
def varieties():
    return [
        _variety("Pokkali", "Rice", maturity=135, water="High"),
        _variety("Kuthiru", "Rice", salinity=4, maturity=125),
        _variety("Guntur Urad", "Black Gram", salinity=4, maturity=90, water="Low"),
        _variety("Nallu Urad", "Black Gram", salinity=3, maturity=95, water="Low"),
    ]


def _plan(region, varieties, **overrides):
    options = {
        "state": "Andhra Pradesh",
        "district": "Guntur",
        "season": "Kharif",
        "soil_type": "Clay Loam",
        "total_area_hectares": 2.0,
        "main_share_pct": 70.0,
    }
    options.update(overrides)
    return build_intercrop_plan([region], varieties, **options)


def test_recommends_cereal_pulse_mix_with_ratio_split_and_costs(region, varieties):
    result = _plan(region, varieties)

    assert result["status"] == "ok"
    plan = result["recommended"]
    assert plan is not None
    assert {plan["main_crop"], plan["companion_crop"]} == {"Rice", "Black Gram"}
    assert plan["main_crop"] == "Rice"
    assert plan["main_share_pct"] == 70.0
    assert plan["companion_share_pct"] == 30.0

    main, companion = plan["crops"]
    assert main["role"] == "main"
    assert main["share_pct"] == 70.0
    assert main["area_hectares"] == pytest.approx(1.4)
    assert companion["area_hectares"] == pytest.approx(0.6)
    assert main["varieties"][0]["name"] == "Pokkali"
    assert len(main["varieties"]) <= 3

    assert plan["cost_complete"] is True
    assert plan["total_estimated_cost_inr"] > 0
    assert plan["blended_cost_per_hectare_inr"] == pytest.approx(
        plan["total_estimated_cost_inr"] / 2.0, rel=1e-3
    )
    assert plan["row_layout"] == {
        "ratio_label": "7:3",
        "main_rows": 7,
        "companion_rows": 3,
        "cycle_rows": 10,
        "exact": True,
        "description": "for every 10 rows, plant 7 rows of Rice and 3 of Black Gram",
    }
    assert plan["compatibility"]["label"] == "Complementary cereal + pulse"

    titles = [practice["title"] for practice in plan["practices"]]
    assert any("Strip-Intercrop Layout" in title for title in titles)
    assert any("harvest order" in title.lower() for title in titles)
    assert any("n-fixation" in title.lower() for title in titles)
    assert all("category" in practice for practice in plan["practices"])
    assert all(len(practice["steps"]) >= 3 for practice in plan["practices"])
    assert any("salinity" in practice["detail"].lower() for practice in plan["practices"])
    assert any("field-tested" in gap for gap in plan["gaps"])


def test_ratio_is_applied_to_the_area_and_rows(region, varieties):
    result = _plan(region, varieties, main_share_pct=60.0)
    plan = result["recommended"]

    assert result["land"]["main_hectares"] == pytest.approx(1.2)
    assert result["land"]["companion_hectares"] == pytest.approx(0.8)
    layout = plan["practices"][0]["detail"]
    assert "3 rows of Rice" in layout
    assert "2 of Black Gram" in layout


def test_partial_cost_total_sums_only_available_crops(region):
    lentil_region = {**region, "current_crops": ["Rice", "Lentil"]}
    rows = [
        _variety("Pokkali", "Rice", maturity=135, water="High"),
        _variety("Local Masur", "Lentil", maturity=100),
    ]
    result = _plan(lentil_region, rows)

    plan = result["recommended"]
    assert plan is not None
    assert plan["cost_complete"] is False
    rice_cost = next(
        crop["cost"]["estimated_cost_inr"] for crop in plan["crops"] if crop["crop"] == "Rice"
    )
    assert plan["total_estimated_cost_inr"] == pytest.approx(rice_cost)
    assert any("Lentil" in gap for gap in plan["gaps"])


def test_abstains_when_fewer_than_two_crops_clear_the_threshold(region, varieties):
    rice_only = [row for row in varieties if row["crop_type"] == "Rice"]
    result = _plan(region, rice_only)

    assert result["status"] == "insufficient_evidence"
    assert result["recommended"] is None
    assert "Fewer than two traditional crops" in result["abstain_reason"]


def test_rejects_same_group_pairs(region):
    rice_region = {**region, "current_crops": ["Rice", "Wheat"]}
    rows = [
        _variety("Pokkali", "Rice"),
        _variety("Local Wheat", "Wheat"),
    ]
    result = _plan(rice_region, rows)

    assert result["status"] == "insufficient_evidence"
    assert "do not form a supported intercrop pair" in result["abstain_reason"]