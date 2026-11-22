
"""
Automated API tests for the Community Compass forecast endpoint.

External geocoding and weather services are mocked to ensure
deterministic tests without network dependencies.
"""

from fastapi.testclient import TestClient

from app import main

client = TestClient(main.app)


def test_forecast_success(monkeypatch):
    """A valid city returns seven daily maximum temperatures."""

    async def mock_coordinates(city):
        return {
            "city": "Victoria",
            "latitude": 48.4359,
            "longitude": -123.35155,
            "country": "Canada",
        }

    async def mock_forecast(latitude, longitude):
        return {
            "status": "available",
            "daily": [
                {
                    "date": f"2026-11-{day:02d}",
                    "temperature_c": 8.0 + day / 10,
                }
                for day in range(22, 29)
            ],
        }

    monkeypatch.setattr(main, "get_coordinates", mock_coordinates)
    monkeypatch.setattr(main, "get_daily_forecast", mock_forecast)

    response = client.get("/forecast", params={"city": "Victoria"})

    assert response.status_code == 200

    data = response.json()

    assert data["location"]["city"] == "Victoria"
    assert len(data["daily"]) == 7
    assert data["daily"][0]["date"] == "2026-11-22"
    assert data["daily"][0]["temperature_c"] == 10.2


def test_forecast_location_not_found(monkeypatch):
    """An unknown city produces an HTTP 404 response."""

    async def mock_coordinates(city):
        return None

    monkeypatch.setattr(main, "get_coordinates", mock_coordinates)

    response = client.get(
        "/forecast",
        params={"city": "NonexistentCity"},
    )

    assert response.status_code == 404
    assert "Could not find location" in response.json()["detail"]


def test_forecast_service_unavailable(monkeypatch):
    """An upstream forecast failure produces an HTTP 503 response."""

    async def mock_coordinates(city):
        return {
            "city": "Victoria",
            "latitude": 48.4359,
            "longitude": -123.35155,
            "country": "Canada",
        }

    async def mock_forecast(latitude, longitude):
        return {
            "status": "unavailable",
            "error": "Forecast service timed out",
        }

    monkeypatch.setattr(main, "get_coordinates", mock_coordinates)
    monkeypatch.setattr(main, "get_daily_forecast", mock_forecast)

    response = client.get("/forecast", params={"city": "Victoria"})

    assert response.status_code == 503
    assert response.json()["detail"] == "Forecast service timed out"
