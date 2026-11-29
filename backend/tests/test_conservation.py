"""Tests for conservation-priority intelligence (Seed Bank Intelligence)."""

from conservation import build_conservation_report, classify_variety

BANKS = [
    {
        "id": "b-kerala",
        "name": "NBPGR Regional Station Thrissur",
        "state": "Kerala",
    },
    {
        "id": "b-mp",
        "name": "District Community Seed Bank, Panna",
        "state": "Madhya Pradesh",
    },
]


def _variety(**overrides):
    base = {
        "id": "v1",
        "name": "Test Landrace",
        "crop_type": "Rice",
        "category": "Landrace",
        "origin_state": "Kerala",
        "drought_tolerance": 5,
        "data_confidence": "Medium",
        "source_reference": "Genesys IRRI evaluation, IRGC 10194",
    }
    base.update(overrides)
    return base


def _classify(variety):
    return classify_variety(
        variety,
        {
            "kerala": BANKS[:1],
            "madhya pradesh": BANKS[1:],
        },
    )


def test_strong_adaptation_with_bank_is_multiply():
    item = _classify(_variety())
    assert item["action"] == "multiply"
    assert item["priority_score"] == 65  # 50 adaptation + 0 coverage + 15 confidence
    assert "NBPGR Regional Station Thrissur" in ", ".join(item["reasons"])
    assert item["banks_in_state"] == 1


def test_strong_adaptation_without_bank_is_conserve():
    item = _classify(_variety(origin_state="Bihar"))
    assert item["action"] == "conserve"
    assert item["priority_score"] == 95  # 50 + 30 + 15
    assert any("No seed bank registered in Bihar" in r for r in item["reasons"])


def test_moderate_tolerance_is_prioritize():
    item = _classify(_variety(drought_tolerance=3))
    assert item["action"] == "prioritize"
    assert any("below the strong-adaptation threshold" in r for r in item["reasons"])


def test_strong_adaptation_without_origin_is_prioritize():
    item = _classify(_variety(origin_state=None))
    assert item["action"] == "prioritize"
    assert item["priority_score"] == 80  # 50 + 15 + 15
    assert any("origin state is missing" in r for r in item["reasons"])


def test_every_registered_bank_counts_as_coverage():
    report = build_conservation_report(
        [_variety(origin_state="Madhya Pradesh")], BANKS
    )
    assert report["summary"]["total_seed_banks"] == 2
    assert report["priorities"][0]["action"] == "multiply"


def test_all_varieties_enter_the_ranking():
    report = build_conservation_report(
        [
            _variety(id="v1"),
            _variety(id="v2", name="Second", origin_state="Bihar"),
        ],
        BANKS,
    )
    assert report["summary"]["total_varieties"] == 2
    assert report["summary"]["conserve"] == 1
    assert report["summary"]["multiply"] == 1


def test_variety_without_traits_or_state_is_unsupported():
    report = build_conservation_report(
        [_variety(drought_tolerance=None, origin_state=None)], BANKS
    )
    assert report["summary"]["unsupported"] == 1
    assert report["priorities"] == []


def test_state_coverage_marks_gaps_and_keeps_bank_only_states():
    varieties = [
        _variety(id="v1", origin_state="Bihar"),
        _variety(id="v2", origin_state="Kerala"),
        _variety(id="v3", origin_state="Madhya Pradesh"),
    ]
    report = build_conservation_report(varieties, BANKS)
    rows = {row["state"]: row for row in report["state_coverage"]}
    assert rows["Bihar"]["coverage_gap"] is True
    assert rows["Bihar"]["catalogue_varieties"] == 1
    assert rows["Kerala"]["coverage_gap"] is False
    assert rows["Kerala"]["seed_banks"] == 1
    assert rows["Madhya Pradesh"]["seed_banks"] == 1


def test_filters_and_limit():
    varieties = [
        _variety(id="v1", name="Alpha", origin_state="Bihar"),
        _variety(id="v2", name="Beta", origin_state="Assam"),
        _variety(id="v3", name="Gamma", origin_state="Kerala"),
    ]
    report = build_conservation_report(varieties, BANKS, action="conserve", limit=1)
    assert report["total_priorities"] == 2
    assert len(report["priorities"]) == 1
    assert report["priorities"][0]["action"] == "conserve"

    report = build_conservation_report(varieties, BANKS, state="Kerala")
    assert [item["variety_id"] for item in report["priorities"]] == ["v3"]

    report = build_conservation_report(varieties, BANKS, crop_type="Millet")
    assert report["priorities"] == []


def test_notes_state_scope_limits_without_provenance_language():
    report = build_conservation_report([_variety()], BANKS)
    joined = " ".join(report["notes"]).lower()
    assert "no per-accession conservation records" in joined
    assert "certify conservation status" in joined
    assert "modeled" not in joined


def test_insights_partition_all_classified_varieties():
    varieties = [
        _variety(id="v1", origin_state="Bihar"),
        _variety(id="v2", name="Second", origin_state="Kerala", crop_type="Millet"),
        _variety(id="v3", name="Third", origin_state="Bihar", drought_tolerance=2),
        _variety(id="v4", name="Fourth", origin_state=None, drought_tolerance=5),
    ]
    report = build_conservation_report(varieties, BANKS)
    insights = report["insights"]
    classified = (
        report["summary"]["conserve"]
        + report["summary"]["multiply"]
        + report["summary"]["prioritize"]
    )
    assert classified == 4
    assert sum(
        row["conserve"] + row["multiply"] + row["prioritize"]
        for row in insights["action_by_crop"]
    ) == classified
    assert sum(
        row["conserve"] + row["multiply"] + row["prioritize"]
        for row in insights["score_bands"]
    ) == classified
    assert sum(row["varieties"] for row in insights["strongest_stress"]) == 4
    assert sum(insights["confidence_mix"].values()) == classified


def test_insights_gap_counts_match_coverage_rows():
    varieties = [
        _variety(id="v1", origin_state="Bihar"),
        _variety(id="v2", origin_state="Assam"),
        _variety(id="v3", origin_state="Kerala"),
    ]
    report = build_conservation_report(varieties, BANKS)
    gap_rows = [row for row in report["state_coverage"] if row["coverage_gap"]]
    assert report["insights"]["coverage_gap_states"] == len(gap_rows)
    assert report["insights"]["coverage_gap_varieties"] == sum(
        row["catalogue_varieties"] for row in gap_rows
    )