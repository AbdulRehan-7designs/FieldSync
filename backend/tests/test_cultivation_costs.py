import csv

import pytest

import cultivation_costs
from cultivation_costs import estimate_cultivation_cost, load_cost_records


def _write_cost_data(path, rows):
    with path.open("w", encoding="utf-8", newline="") as output:
        writer = csv.DictWriter(
            output,
            fieldnames=["year", "state_name", "crop_name", "cul_cost_c2"],
        )
        writer.writeheader()
        writer.writerows(rows)


def test_cost_estimate_maps_crop_and_scales_area(tmp_path, monkeypatch):
    data_path = tmp_path / "costs.csv"
    _write_cost_data(
        data_path,
        [
            {
                "year": "2021-22",
                "state_name": "Andhra Pradesh",
                "crop_name": "Paddy",
                "cul_cost_c2": "100000",
            },
            {
                "year": "2020-21",
                "state_name": "Andhra Pradesh",
                "crop_name": "Paddy",
                "cul_cost_c2": "90000",
            },
        ],
    )
    monkeypatch.setattr(cultivation_costs, "COST_RECORDS", load_cost_records(data_path))

    estimate = estimate_cultivation_cost("andhra  pradesh", "Rice", 0.25)

    assert estimate["available"] is True
    assert estimate["data_year"] == "2021-22"
    assert estimate["cost_basis"] == "C2"
    assert estimate["cost_per_hectare_inr"] == 100000
    assert estimate["estimated_cost_inr"] == 25000


def test_missing_state_crop_cost_is_explicitly_unavailable():
    estimate = estimate_cultivation_cost("Kerala", "Finger Millet", 0.5)

    assert estimate["available"] is False
    assert estimate["estimated_cost_inr"] is None
    assert "2021-22" in estimate["unavailable_reason"]


@pytest.mark.parametrize("area_hectares", [0, -1, float("inf"), float("nan")])
def test_cost_estimate_rejects_non_positive_or_non_finite_area(area_hectares):
    with pytest.raises(ValueError, match="finite number greater than zero"):
        estimate_cultivation_cost("Andhra Pradesh", "Rice", area_hectares)


def test_duplicate_latest_cost_records_fail_loading(tmp_path):
    data_path = tmp_path / "costs.csv"
    row = {
        "year": "2021-22",
        "state_name": "Andhra Pradesh",
        "crop_name": "Paddy",
        "cul_cost_c2": "100000",
    }
    _write_cost_data(data_path, [row, row])

    with pytest.raises(ValueError, match="Duplicate C2 cultivation-cost record"):
        load_cost_records(data_path)


def test_cost_api_returns_scaled_cost_and_source_metadata():
    from fastapi.testclient import TestClient

    from main import app

    response = TestClient(app).get(
        "/api/cultivation-cost",
        params={
            "state": "Andhra Pradesh",
            "crop_type": "Rice",
            "area_hectares": 0.1,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["available"] is True
    assert data["data_year"] == "2021-22"
    assert data["estimated_cost_inr"] == 10358.78
    assert data["source_url"].startswith("https://")


def test_cost_api_rejects_zero_area():
    from fastapi.testclient import TestClient

    from main import app

    response = TestClient(app).get(
        "/api/cultivation-cost",
        params={"state": "Andhra Pradesh", "crop_type": "Rice", "area_hectares": 0},
    )

    assert response.status_code == 422
