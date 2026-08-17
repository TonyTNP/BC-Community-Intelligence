from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_location_not_found(monkeypatch):
    async def mock_get_coordinates(city: str):
        return None

    monkeypatch.setattr(
        "app.main.get_coordinates",
        mock_get_coordinates
    )

    response = client.get(
        "/location",
        params={"city": "ThisCityShouldNotExistXYZ"}
    )

    assert response.status_code == 404
    assert response.json() == {
        "detail": "Could not find location: ThisCityShouldNotExistXYZ"
    }


def test_community_snapshot_success(monkeypatch):
    async def mock_get_coordinates(city: str):
        return {
            "city": "Victoria",
            "latitude": 48.4359,
            "longitude": -123.35155,
            "country": "Canada"
        }

    async def mock_get_weather(latitude: float, longitude: float):
        return {
            "status": "available",
            "temperature_c": 14.4,
            "wind_speed_kmh": 10.3,
            "weather_code": 3
        }

    async def mock_get_air_quality(latitude: float, longitude: float):
        return {
            "status": "available",
            "pm10": 6.7,
            "pm2_5": 5.7,
            "carbon_monoxide": 103.0,
            "european_aqi": 21.0
        }

    monkeypatch.setattr(
        "app.main.get_coordinates",
        mock_get_coordinates
    )

    monkeypatch.setattr(
        "app.main.get_weather",
        mock_get_weather
    )

    monkeypatch.setattr(
        "app.main.get_air_quality",
        mock_get_air_quality
    )

    response = client.get(
        "/community-snapshot",
        params={"city": "Victoria"}
    )

    assert response.status_code == 200

    data = response.json()

    assert data["location"]["city"] == "Victoria"
    assert data["weather"]["status"] == "available"
    assert data["air_quality"]["status"] == "available"

    assert data["execution"]["mode"] == "concurrent"
    assert data["execution"]["services_requested"] == 2
    assert data["execution"]["services_available"] == 2

    # Verify that the human-readable summary was generated.
    assert "summary" in data
    assert "Victoria" in data["summary"]


def test_partial_service_failure(monkeypatch):
    async def mock_get_coordinates(city: str):
        return {
            "city": "Victoria",
            "latitude": 48.4359,
            "longitude": -123.35155,
            "country": "Canada"
        }

    async def mock_get_weather(latitude: float, longitude: float):
        return {
            "status": "available",
            "temperature_c": 14.4,
            "wind_speed_kmh": 10.3,
            "weather_code": 3
        }

    async def mock_get_air_quality(latitude: float, longitude: float):
        return {
            "status": "unavailable",
            "error": "Air quality service timed out"
        }

    monkeypatch.setattr(
        "app.main.get_coordinates",
        mock_get_coordinates
    )

    monkeypatch.setattr(
        "app.main.get_weather",
        mock_get_weather
    )

    monkeypatch.setattr(
        "app.main.get_air_quality",
        mock_get_air_quality
    )

    response = client.get(
        "/community-snapshot",
        params={"city": "Victoria"}
    )

    assert response.status_code == 200

    data = response.json()

    assert data["weather"]["status"] == "available"
    assert data["air_quality"]["status"] == "unavailable"

    # Only the weather service succeeded.
    assert data["execution"]["services_available"] == 1

    # The application should still generate a useful summary
    # rather than failing the entire request.
    assert "summary" in data
    assert "unavailable" in data["summary"].lower()