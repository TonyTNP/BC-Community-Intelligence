"""
API integration tests for Community Compass.

These tests verify the FastAPI endpoints and confirm that
weather, air quality, and forecast services are aggregated
correctly.

External API calls are mocked to ensure tests are reliable
and do not depend on internet connectivity.
"""

from fastapi.testclient import TestClient

from app.main import app


# Create a test client for the FastAPI application.
client = TestClient(app)


def test_health():
    """
    Verify that the health endpoint responds successfully.
    """
    response = client.get("/health")

    assert response.status_code == 200


def test_unknown_city(monkeypatch):
    """
    Verify that an unknown city produces HTTP 404.
    """

    # Simulate an unsuccessful geocoding lookup.
    async def mock_get_coordinates(city: str):
        return None

    monkeypatch.setattr(
        "app.main.get_coordinates",
        mock_get_coordinates,
    )

    response = client.get(
        "/community-snapshot",
        params={"city": "UnknownCity123"},
    )

    assert response.status_code == 404


def test_community_snapshot_success(monkeypatch):
    """
    Verify that the community snapshot successfully aggregates
    weather, air quality, and seven-day forecast information.

    All three services should be available, provincial
    information should be retained, and the summary should
    include forecast insights.
    """

    # Mock the geocoding service.
    async def mock_get_coordinates(city: str):
        return {
            "city": "Victoria",
            "latitude": 48.4359,
            "longitude": -123.35155,
            "country": "Canada",
            "province": "British Columbia",
        }

    # Mock current weather conditions.
    async def mock_get_weather(latitude: float, longitude: float):
        return {
            "status": "available",
            "temperature_c": 14.4,
            "wind_speed_kmh": 10.3,
            "weather_code": 3,
        }

    # Mock current air-quality measurements.
    async def mock_get_air_quality(latitude: float, longitude: float):
        return {
            "status": "available",
            "pm10": 6.7,
            "pm2_5": 5.7,
            "carbon_monoxide": 103.0,
            "european_aqi": 21.0,
        }

    # Mock seven-day maximum-temperature forecast.
    async def mock_get_daily_forecast(
        latitude: float,
        longitude: float,
    ):
        return {
            "status": "available",
            "daily": [
                {"date": "2026-11-22", "temperature_c": 9.0},
                {"date": "2026-11-23", "temperature_c": 10.6},
                {"date": "2026-11-24", "temperature_c": 8.5},
                {"date": "2026-11-25", "temperature_c": 11.7},
                {"date": "2026-11-26", "temperature_c": 11.1},
                {"date": "2026-11-27", "temperature_c": 11.1},
                {"date": "2026-11-28", "temperature_c": 10.9},
            ],
        }

    # Replace external service functions with mocks.
    monkeypatch.setattr(
        "app.main.get_coordinates",
        mock_get_coordinates,
    )


    monkeypatch.setattr(
        "app.main.get_air_quality",
        mock_get_air_quality,
    )

    async def mock_get_weather_and_forecast(
        latitude: float,
        longitude: float,
    ):
        return (
            await mock_get_weather(latitude, longitude),
            await mock_get_daily_forecast(latitude, longitude),
        )

    monkeypatch.setattr(
        "app.main.get_weather_and_forecast",
        mock_get_weather_and_forecast,
    )

    # Request the aggregated community snapshot.
    response = client.get(
        "/community-snapshot",
        params={"city": "Victoria"},
    )

    # Verify HTTP success.
    assert response.status_code == 200

    data = response.json()

    # Verify location data.
    assert data["location"]["city"] == "Victoria"
    assert data["location"]["country"] == "Canada"
    assert data["location"]["province"] == "British Columbia"

    # Verify weather data.
    assert data["weather"]["status"] == "available"
    assert data["weather"]["temperature_c"] == 14.4
    assert data["weather"]["wind_speed_kmh"] == 10.3

    # Verify air-quality data.
    assert data["air_quality"]["status"] == "available"
    assert data["air_quality"]["european_aqi"] == 21.0

    # Verify seven-day forecast data.
    assert data["forecast"]["status"] == "available"
    assert len(data["forecast"]["daily"]) == 7

    assert (
        data["forecast"]["daily"][0]["temperature_c"]
        == 9.0
    )

    # Verify concurrent execution metadata.
    assert data["execution"]["mode"] == "concurrent"
    assert data["execution"]["services_requested"] == 3
    assert data["execution"]["services_available"] == 3

    # Verify the enhanced environmental summary.
    assert (
        "Victoria currently has a temperature of 14.4°C"
        in data["summary"]
    )

    assert "European AQI of 21.0" in data["summary"]
    assert "8.5°C to 11.7°C" in data["summary"]
    assert "November 25" in data["summary"]


def test_forecast_service_failure(monkeypatch):
    """
    Verify that a forecast-service failure does not prevent
    the community snapshot from returning current conditions.

    Also verify backward compatibility when provincial
    information is missing.
    """

    # Mock geocoding without province information.
    async def mock_get_coordinates(city: str):
        return {
            "city": "Victoria",
            "latitude": 48.4359,
            "longitude": -123.35155,
            "country": "Canada",
        }

    # Mock current weather conditions.
    async def mock_get_weather(latitude: float, longitude: float):
        return {
            "status": "available",
            "temperature_c": 14.4,
            "wind_speed_kmh": 10.3,
            "weather_code": 3,
        }

    # Mock current air-quality measurements.
    async def mock_get_air_quality(latitude: float, longitude: float):
        return {
            "status": "available",
            "pm10": 6.7,
            "pm2_5": 5.7,
            "carbon_monoxide": 103.0,
            "european_aqi": 21.0,
        }

    # Simulate independent forecast payload validation failure.
    async def mock_get_daily_forecast(latitude: float, longitude: float):
        return {
            "status": "unavailable",
            "error": "Incomplete seven-day forecast data",
        }

    # Replace external service functions with mocks.
    monkeypatch.setattr(
        "app.main.get_coordinates",
        mock_get_coordinates,
    )


    monkeypatch.setattr(
        "app.main.get_air_quality",
        mock_get_air_quality,
    )

    async def mock_get_weather_and_forecast(
        latitude: float,
        longitude: float,
    ):
        return (
            await mock_get_weather(latitude, longitude),
            await mock_get_daily_forecast(latitude, longitude),
        )

    monkeypatch.setattr(
        "app.main.get_weather_and_forecast",
        mock_get_weather_and_forecast,
    )

    # Request the aggregated community snapshot.
    response = client.get(
        "/community-snapshot",
        params={"city": "Victoria"},
    )

    # Verify that forecast failure does not fail the endpoint.
    assert response.status_code == 200

    data = response.json()

    # Verify backward compatibility with missing province data.
    assert data["location"]["city"] == "Victoria"
    assert data["location"]["country"] == "Canada"
    assert data["location"]["province"] is None

    # Current environmental data remains available.
    assert data["weather"]["status"] == "available"
    assert data["air_quality"]["status"] == "available"

    # Forecast failure is reported without losing the snapshot.
    assert data["forecast"]["status"] == "unavailable"
    assert data["forecast"]["daily"] == []
    assert data["forecast"]["error"] == "Incomplete seven-day forecast data"

    # Only two of the three services succeeded.
    assert data["execution"]["services_requested"] == 3
    assert data["execution"]["services_available"] == 2

    # The summary retains current conditions.
    assert "14.4°C" in data["summary"]
    assert "European AQI" in data["summary"]

    # No forecast insight should be invented.
    assert "daily high temperatures" not in data["summary"]


def test_partial_service_failure(monkeypatch):
    """
    Verify that Community Compass remains operational when
    the air-quality service is unavailable.

    Weather and forecast data should still be returned.
    """

    # Mock the geocoding service.
    async def mock_get_coordinates(city: str):
        return {
            "city": "Victoria",
            "latitude": 48.4359,
            "longitude": -123.35155,
            "country": "Canada",
        }

    # Weather service succeeds.
    async def mock_get_weather(latitude: float, longitude: float):
        return {
            "status": "available",
            "temperature_c": 14.4,
            "wind_speed_kmh": 10.3,
            "weather_code": 3,
        }

    # Air-quality service fails.
    async def mock_get_air_quality(
        latitude: float,
        longitude: float,
    ):
        return {
            "status": "unavailable",
            "error": "Air quality service timed out",
        }

    # Forecast service succeeds.
    async def mock_get_daily_forecast(
        latitude: float,
        longitude: float,
    ):
        return {
            "status": "available",
            "daily": [
                {
                    "date": "2026-11-22",
                    "temperature_c": 9.0,
                },
            ],
        }

    # Replace real external API calls with mocks.
    monkeypatch.setattr(
        "app.main.get_coordinates",
        mock_get_coordinates,
    )


    monkeypatch.setattr(
        "app.main.get_air_quality",
        mock_get_air_quality,
    )

    async def mock_get_weather_and_forecast(
        latitude: float,
        longitude: float,
    ):
        return (
            await mock_get_weather(latitude, longitude),
            await mock_get_daily_forecast(latitude, longitude),
        )

    monkeypatch.setattr(
        "app.main.get_weather_and_forecast",
        mock_get_weather_and_forecast,
    )

    # Request the community snapshot.
    response = client.get(
        "/community-snapshot",
        params={"city": "Victoria"},
    )

    # Partial upstream failure should not fail the endpoint.
    assert response.status_code == 200

    data = response.json()

    # Verify location.
    assert data["location"]["city"] == "Victoria"

    # Verify successful services.
    assert data["weather"]["status"] == "available"
    assert data["forecast"]["status"] == "available"

    # Verify failed service.
    assert data["air_quality"]["status"] == "unavailable"

    assert (
        data["air_quality"]["error"]
        == "Air quality service timed out"
    )

    # Verify forecast data remains accessible.
    assert len(data["forecast"]["daily"]) == 1

    # Three services requested; two succeeded.
    assert data["execution"]["mode"] == "concurrent"
    assert data["execution"]["services_requested"] == 3
    assert data["execution"]["services_available"] == 2

    # Verify the summary communicates partial failure.
    assert (
        "Air-quality data is currently unavailable."
        in data["summary"]
    )

    # Forecast insights should still be included.
    # A single forecast day uses singular wording.
    assert (
    "The forecast daily high for November 22 is 9°C."
    in data["summary"]
)

    assert "Over the next 1 days" not in data["summary"]
