"""Deterministic tests for scoring, agro-fit gating and abstention."""

import pytest

from recommendation_engine import (
    MIN_RECOMMENDATION_SCORE,
    _normalize_geo_name,
    calculate_score_breakdown,
    count_qualifying_matches,
    get_recommendations,
    get_variety_class,
    is_eligible_match,
    region_supports_variety_crop,
)


@pytest.fixture
def kerala_drought_region():
    return {
        "state": "Kerala",
        "district": "Palakkad",
        "primary_stress": "drought",
        "secondary_stresses": ["heat"],
        "current_crops": ["Rice", "Coconut", "Banana"],
        "dominant_soil": "Clay Loam",
        "primary_season": "Kharif",
    }


@pytest.fixture
def rice_variety():
    return {
        "name": "Sahbhagi Dhan",
        "crop_type": "Rice",
        "category": "Released Cultivar",
        "origin_state": "Bihar",
        "description": "Drought-tolerant rice variety.",
        "drought_tolerance": 5,
        "flood_tolerance": 2,
        "salinity_tolerance": 3,
        "heat_tolerance": 4,
        "cold_tolerance": 2,
        "pest_resistance": 3,
        "soil_type_preference": ["Sandy Loam"],
        "season": "Kharif",
        "data_confidence": "High",
        "source_reference": "IRRI Research Paper 2015",
    }


@pytest.fixture
def wheat_variety():
    return {
        "name": "HD-2967",
        "crop_type": "Wheat",
        "category": "Released Cultivar",
        "origin_state": "Punjab",
        "description": "High-yielding wheat cultivar.",
        "drought_tolerance": 5,
        "heat_tolerance": 5,
        "soil_type_preference": ["Alluvial"],
        "season": "Rabi",
        "data_confidence": "High",
        "source_reference": "IIWBR release note",
    }


def test_score_is_bounded_and_components_respect_weights(
    rice_variety, kerala_drought_region
):
    b = calculate_score_breakdown(rice_variety, kerala_drought_region)
    assert 0.0 <= b["total"] <= 100.0
    assert b["primary_stress"] <= 30.0
    assert b["secondary_stresses"] <= 12.0
    assert b["soil_compatibility"] <= 13.0
    assert b["season_match"] <= 5.0
    assert b["region_crop_fit"] <= 25.0
    assert b["origin_adaptation"] <= 5.0
    assert b["evidence_points"] <= 10.0


def test_scoring_is_deterministic(rice_variety, kerala_drought_region):
    first = calculate_score_breakdown(rice_variety, kerala_drought_region)["total"]
    second = calculate_score_breakdown(rice_variety, kerala_drought_region)["total"]
    assert first == second


def test_rice_matches_rice_region(rice_variety, kerala_drought_region):
    b = calculate_score_breakdown(rice_variety, kerala_drought_region)
    assert b["region_crop_status"] == "exact"
    assert region_supports_variety_crop(rice_variety, kerala_drought_region) is True
    assert is_eligible_match(rice_variety, kerala_drought_region, b) is True
    assert b["total"] >= MIN_RECOMMENDATION_SCORE


def test_wheat_is_gated_out_of_rice_region(wheat_variety, kerala_drought_region):
    b = calculate_score_breakdown(wheat_variety, kerala_drought_region)
    assert b["region_crop_fit"] == 0.0
    assert b["region_crop_status"] == "mismatch"
    assert region_supports_variety_crop(wheat_variety, kerala_drought_region) is False
    assert is_eligible_match(wheat_variety, kerala_drought_region, b) is False
    assert count_qualifying_matches([wheat_variety], kerala_drought_region) == 0


def test_missing_primary_stress_evidence_blocks_eligibility(
    rice_variety, kerala_drought_region
):
    rice_variety = {k: v for k, v in rice_variety.items() if "tolerance" not in k}
    b = calculate_score_breakdown(rice_variety, kerala_drought_region)
    assert b["primary_stress_tolerance"] is None
    assert is_eligible_match(rice_variety, kerala_drought_region, b) is False


def test_same_state_earns_full_origin_points(rice_variety, kerala_drought_region):
    rice_variety["origin_state"] = "Kerala"
    b = calculate_score_breakdown(rice_variety, kerala_drought_region)
    assert b["origin_adaptation"] == 5.0
    assert b["origin_status"] == "same-state"


@pytest.mark.parametrize(
    "variety,expected",
    [
        ({"name": "Pokkali", "category": "Landrace"}, "Traditional"),
        ({"name": "Kalanamak", "category": "Landrace"}, "Traditional"),
        ({"name": "Sahbhagi Dhan", "category": "Farmer Variety"}, "Released"),
        ({"name": "HD-2967", "category": "Released Cultivar"}, "Released"),
        ({"name": "Mystery Seed", "category": ""}, "Unclassified"),
    ],
)
def test_variety_classification(variety, expected):
    label, note = get_variety_class(variety)
    assert label == expected
    assert note


def test_geo_normalization_handles_ampersand():
    assert _normalize_geo_name("Jammu & Kashmir") == "jammu and kashmir"
    assert _normalize_geo_name(None) == ""


def test_recommendations_can_be_limited_to_traditional_varieties(
    rice_variety, kerala_drought_region
):
    traditional = {
        **rice_variety,
        "name": "Kerala Landrace",
        "category": "Landrace",
    }

    result = get_recommendations(
        [kerala_drought_region],
        [rice_variety, traditional],
        {
            "state": "Kerala",
            "district": "Palakkad",
            "crop_type": "Rice",
            "variety_class": "traditional",
        },
    )

    assert [item["name"] for item in result["recommendations"]] == [
        "Kerala Landrace"
    ]


@pytest.mark.parametrize(
    "region_overrides",
    [
        {},
        {"secondary_stresses": [], "primary_stress": "flood"},
        {"current_crops": []},
        {"dominant_soil": "Black", "primary_season": "Rabi", "state": "Punjab"},
        {"secondary_stresses": "salinity,cold", "current_crops": "Wheat, Mustard"},
    ],
)
@pytest.mark.parametrize("origin_state", ["Bihar", "Kerala", "Punjab", ""])
def test_fast_scoring_matches_detailed_breakdown(
    rice_variety, wheat_variety, kerala_drought_region, region_overrides, origin_state
):
    from recommendation_engine import (
        count_qualifying_matches,
        count_qualifying_matches_fast,
    )

    rice_variety["origin_state"] = origin_state
    wheat_variety["origin_state"] = origin_state
    region = {**kerala_drought_region, **region_overrides}
    varieties = [rice_variety, wheat_variety]
    assert count_qualifying_matches(varieties, region) == count_qualifying_matches_fast(
        varieties, region
    )
