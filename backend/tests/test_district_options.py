from fastapi.testclient import TestClient

from main import app


def test_district_options_are_filtered_by_state():
    response = TestClient(app).get("/api/districts", params={"state": "Andhra Pradesh"})

    assert response.status_code == 200
    districts = response.json()
    assert "Anantapur" in districts
    assert districts == sorted(districts, key=str.casefold)


def test_district_options_for_unknown_state_are_empty():
    response = TestClient(app).get("/api/districts", params={"state": "Not a state"})

    assert response.status_code == 200
    assert response.json() == []
