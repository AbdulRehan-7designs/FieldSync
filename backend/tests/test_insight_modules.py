"""Tests for climate intelligence, evidence grading and gap analysis."""

from climate_intelligence import build_climate_profile
from evidence import build_evidence_card, build_evidence_cards
from gap_analysis import build_gap_analysis


def _variety(**overrides):
    base = {
        "id": "v1",
        "name": "Test Landrace",
        "crop_type": "Rice",
        "category": "Landrace",
        "origin_state": "Kerala",
        "origin_district": "Ernakulam",
        "drought_tolerance": 4,
        "source_reference": "ICAR accession record",
        "data_confidence": "High",
    }
    base.update(overrides)
    return base


REGION = {
    "id": "r1",
    "name": "Alappuzha Kuttanad Wetlands",
    "state": "Kerala",
    "district": "Alappuzha",
    "primary_stress": "Flood",
    "secondary_stresses": ["Salinity"],
}


def test_evidence_status_scale():
    verified = build_evidence_card(_variety(), "drought")
    reported = build_evidence_card(_variety(data_confidence="Medium"), "drought")
    unsourced = build_evidence_card(_variety(source_reference=None), "drought")
    inferred = build_evidence_card(
        _variety(drought_tolerance=None, origin_state="Kerala"), "drought", REGION
    )
    unknown = build_evidence_card(
        _variety(drought_tolerance=None, origin_state="Punjab", data_confidence="High"), "drought", REGION
    )

    assert verified["status"] == "verified"
    assert reported["status"] == "reported"
    assert unsourced["status"] == "reported"
    assert inferred["status"] == "inferred"
    assert unknown["status"] == "unknown"
    assert "Absence of evidence" in unknown["status_reason"]


def test_evidence_card_reports_missing_metadata():
    card = build_evidence_card(_variety(), "drought")
    assert card["evaluation_location"] is None
    assert card["evaluation_year"] is None
    assert any("Evaluation year" in limitation for limitation in card["limitations"])
    assert card["status_definition"]


def test_evidence_cards_cover_all_stresses_documented_first():
    cards = build_evidence_cards(_variety())
    assert len(cards) == 5
    assert cards[0]["trait_key"] == "drought"
    assert {card["status"] for card in cards[1:]} == {"unknown"}


def test_climate_profile_matches_imd_normals_and_subdivision():
    profile = build_climate_profile(
        {
            "name": "Barmer Arid Zone",
            "state": "Rajasthan",
            "district": "Barmer",
            "primary_stress": "Drought",
            "secondary_stresses": ["Heat"],
            "avg_temperature_c": 28.5,
            "soil_types": ["Sandy"],
        }
    )
    assert profile["rainfall"]["status"] == "available"
    assert 250 <= profile["rainfall"]["annual_mm"] <= 300
    assert profile["rainfall"]["monsoon_share_pct"] > 80
    assert profile["drought"]["status"] == "available"
    assert profile["drought"]["subdivision"] == "WEST RAJASTHAN"
    assert len(profile["drought"]["driest_years"]) == 5
    labels = {concern["label"] for concern in profile["concerns"]}
    assert "Drought exposure" in labels
    assert "Low annual rainfall" in labels


def test_climate_profile_uses_district_alias():
    profile = build_climate_profile(
        {"state": "Karnataka", "district": "Kalaburagi", "primary_stress": "Drought"}
    )
    assert profile["rainfall"]["status"] == "available"
    assert profile["rainfall"]["matched_district"].lower() == "gulbarga"
    assert profile["drought"]["subdivision"] == "NORTH INTERIOR KARNATAKA"


def test_climate_profile_withholds_unmatched_rainfall():
    profile = build_climate_profile(
        {"state": "Atlantis", "district": "Nowhere", "primary_stress": "Drought"}
    )
    assert profile["rainfall"]["status"] == "unavailable"
    assert profile["rainfall"]["reason"]
    assert profile["drought"]["status"] == "unavailable"
    assert profile["data_notes"]


def test_gap_analysis_scopes_to_region_and_crop():
    tracked = _variety(
        id="v1",
        name="Tracked Rice",
        origin_district="Ernakulam",
        drought_tolerance=3,
    )
    untracked = _variety(
        id="v2",
        name="Untracked Rice",
        origin_district=None,
        drought_tolerance=None,
        source_reference=None,
        data_confidence="Low",
    )
    other_state = _variety(
        id="v3",
        name="Punjab Wheat",
        crop_type="Wheat",
        origin_state="Punjab",
        drought_tolerance=None,
    )
    regions = [
        {"id": "r1", "name": "Alappuzha", "state": "Kerala", "primary_stress": "Drought"},
        {"id": "r2", "name": "Leh", "state": "Ladakh", "primary_stress": "Cold"},
    ]

    analysis = build_gap_analysis(
        [tracked, untracked, other_state],
        regions,
        region=regions[0],
        crop="rice",
        stress="drought",
    )

    gaps = {gap["id"]: gap for gap in analysis["gaps"]}
    assert analysis["scope"]["associated_traditional"] == 2
    assert gaps["missing_primary_stress_evidence"]["count"] == 1
    assert gaps["missing_origin_location"]["count"] == 1
    assert gaps["sparse_crops"]["crops"][0]["crop"] == "Wheat"
    flagged = {region["name"] for region in gaps["under_documented_regions"]["regions"]}
    assert "Leh" in flagged
    assert "Alappuzha" not in flagged
    assert "Kerala" in analysis["narrative"] or "Alappuzha" in analysis["narrative"]