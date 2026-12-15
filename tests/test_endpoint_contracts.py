"""
Endpoint contract tests for Community Compass.

Verify application metadata, location resolution,
weather retrieval, request validation and downstream
service invocation.
"""

from unittest.mock import AsyncMock

import pytest

from fastapi.testclient import TestClient

from app.main import app


# ==========================================
# TEST FIXTURES
# ==========================================

@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def coordinates():
    return {
        "id": 6173331,
        "city": "Vancouver",
        "latitude": 49.24966,
        "longitude": -123.11934,
        "country": "Canada",
        "province": "British Columbia",
        "region": "Metro Vancouver Regional District",
    }


@pytest.fixture
def weather_data():
    return {
        "status": "available",
        "temperature_c": 5.8,
        "wind_speed_kmh": 12.7,
        "weather_code": 3,
        "error": None,
    }


# ==========================================
# APPLICATION METADATA
# ==========================================

def test_root_endpoint(client):

    response = client.get("/")

    assert response.status_code == 200

    assert response.json() == {
        "application": "Community Compass",
        "status": "running",
    }


def test_health_endpoint_contract(client):

    response = client.get("/health")

    assert response.status_code == 200

    assert response.json() == {
        "status": "healthy",
    }


@pytest.mark.parametrize(
    "endpoint",
    [
        "/",
        "/health",
    ],
)
def test_metadata_content_type(client, endpoint):

    response = client.get(endpoint)

    assert response.headers["content-type"].startswith(
        "application/json"
    )


# ==========================================
# LOCATION ENDPOINT
# ==========================================

def test_location_success(
    client,
    monkeypatch,
    coordinates,
):

    geocoding_mock = AsyncMock(
        return_value=coordinates
    )

    monkeypatch.setattr(
        "app.main.get_coordinates",
        geocoding_mock,
    )

    response = client.get(
        "/location",
        params={"city": "Vancouver"},
    )

    assert response.status_code == 200
    assert response.json() == coordinates

    geocoding_mock.assert_awaited_once_with(
        "Vancouver"
    )


@pytest.mark.parametrize(
    "city",
    [
        "UnknownCommunity",
        "NonexistentCity",
        "Atlantis",
    ],
)
def test_location_not_found(
    client,
    monkeypatch,
    city,
):

    geocoding_mock = AsyncMock(
        return_value=None
    )

    monkeypatch.setattr(
        "app.main.get_coordinates",
        geocoding_mock,
    )

    response = client.get(
        "/location",
        params={"city": city},
    )

    assert response.status_code == 404

    assert response.json() == {
        "detail": f"Could not find location: {city}"
    }

    geocoding_mock.assert_awaited_once_with(city)


def test_location_requires_city(
    client,
    monkeypatch,
):

    geocoding_mock = AsyncMock()

    monkeypatch.setattr(
        "app.main.get_coordinates",
        geocoding_mock,
    )

    response = client.get("/location")

    assert response.status_code == 422

    geocoding_mock.assert_not_awaited()


@pytest.mark.parametrize(
    "city",
    [
        "Victoria",
        "Montréal",
        "Québec",
        "St. John's",
        "Fort St. John",
    ],
)
def test_location_preserves_city_name(
    client,
    monkeypatch,
    coordinates,
    city,
):

    location = {
        **coordinates,
        "city": city,
    }

    geocoding_mock = AsyncMock(
        return_value=location
    )

    monkeypatch.setattr(
        "app.main.get_coordinates",
        geocoding_mock,
    )

    response = client.get(
        "/location",
        params={"city": city},
    )

    assert response.status_code == 200

    assert response.json()["city"] == city

    geocoding_mock.assert_awaited_once_with(city)


# ==========================================
# WEATHER ENDPOINT
# ==========================================

def test_weather_success(
    client,
    monkeypatch,
    coordinates,
    weather_data,
):

    geocoding_mock = AsyncMock(
        return_value=coordinates
    )

    weather_mock = AsyncMock(
        return_value=weather_data
    )

    monkeypatch.setattr(
        "app.main.get_coordinates",
        geocoding_mock,
    )

    monkeypatch.setattr(
        "app.main.get_weather",
        weather_mock,
    )

    response = client.get(
        "/weather",
        params={"city": "Vancouver"},
    )

    assert response.status_code == 200

    assert response.json() == {
        "location": coordinates,
        "weather": weather_data,
    }

    geocoding_mock.assert_awaited_once_with(
        "Vancouver"
    )

    weather_mock.assert_awaited_once_with(
        coordinates["latitude"],
        coordinates["longitude"],
    )


@pytest.mark.parametrize(
    "city",
    [
        "UnknownCommunity",
        "NonexistentCity",
        "Atlantis",
    ],
)
def test_weather_location_not_found(
    client,
    monkeypatch,
    city,
):

    geocoding_mock = AsyncMock(
        return_value=None
    )

    weather_mock = AsyncMock()

    monkeypatch.setattr(
        "app.main.get_coordinates",
        geocoding_mock,
    )

    monkeypatch.setattr(
        "app.main.get_weather",
        weather_mock,
    )

    response = client.get(
        "/weather",
        params={"city": city},
    )

    assert response.status_code == 404

    assert response.json() == {
        "detail": f"Could not find location: {city}"
    }

    geocoding_mock.assert_awaited_once_with(city)

    weather_mock.assert_not_awaited()


def test_weather_requires_city(
    client,
    monkeypatch,
):

    geocoding_mock = AsyncMock()
    weather_mock = AsyncMock()

    monkeypatch.setattr(
        "app.main.get_coordinates",
        geocoding_mock,
    )

    monkeypatch.setattr(
        "app.main.get_weather",
        weather_mock,
    )

    response = client.get("/weather")

    assert response.status_code == 422

    geocoding_mock.assert_not_awaited()
    weather_mock.assert_not_awaited()


# ==========================================
# GEOGRAPHIC COORDINATE PROPAGATION
# ==========================================

@pytest.mark.parametrize(
    "latitude,longitude",
    [
        (49.24966, -123.11934),
        (48.43294, -123.36930),
        (45.5019, -73.5674),
        (43.6532, -79.3832),
        (63.7467, -68.5170),
    ],
)
def test_weather_coordinate_propagation(
    client,
    monkeypatch,
    coordinates,
    weather_data,
    latitude,
    longitude,
):

    location = {
        **coordinates,
        "latitude": latitude,
        "longitude": longitude,
    }

    geocoding_mock = AsyncMock(
        return_value=location
    )

    weather_mock = AsyncMock(
        return_value=weather_data
    )

    monkeypatch.setattr(
        "app.main.get_coordinates",
        geocoding_mock,
    )

    monkeypatch.setattr(
        "app.main.get_weather",
        weather_mock,
    )

    response = client.get(
        "/weather",
        params={"city": "TestCommunity"},
    )

    assert response.status_code == 200

    assert (
        response.json()["location"]["latitude"]
        == latitude
    )

    assert (
        response.json()["location"]["longitude"]
        == longitude
    )

    weather_mock.assert_awaited_once_with(
        latitude,
        longitude,
    )


# ==========================================
# WEATHER SERVICE DEGRADATION
# ==========================================

@pytest.mark.parametrize(
    "error",
    [
        "Weather service temporarily unavailable",
        "Request timed out",
        "Upstream service error",
        None,
    ],
)
def test_weather_unavailable_response(
    client,
    monkeypatch,
    coordinates,
    error,
):

    unavailable_weather = {
        "status": "unavailable",
        "temperature_c": None,
        "wind_speed_kmh": None,
        "weather_code": None,
        "error": error,
    }

    monkeypatch.setattr(
        "app.main.get_coordinates",
        AsyncMock(return_value=coordinates),
    )

    weather_mock = AsyncMock(
        return_value=unavailable_weather
    )

    monkeypatch.setattr(
        "app.main.get_weather",
        weather_mock,
    )

    response = client.get(
        "/weather",
        params={"city": "Vancouver"},
    )

    assert response.status_code == 200

    assert response.json() == {
        "location": coordinates,
        "weather": unavailable_weather,
    }

    weather_mock.assert_awaited_once_with(
        coordinates["latitude"],
        coordinates["longitude"],
    )


# ==========================================
# ENVIRONMENTAL MEASUREMENT INTEGRITY
# ==========================================

@pytest.mark.parametrize(
    "temperature,wind_speed",
    [
        (0, 0),
        (-25.5, 10.2),
        (35.8, 45.2),
        (7.123, 12.456),
        (None, None),
    ],
)
def test_weather_measurement_preservation(
    client,
    monkeypatch,
    coordinates,
    weather_data,
    temperature,
    wind_speed,
):

    measurements = {
        **weather_data,
        "temperature_c": temperature,
        "wind_speed_kmh": wind_speed,
    }

    monkeypatch.setattr(
        "app.main.get_coordinates",
        AsyncMock(return_value=coordinates),
    )

    monkeypatch.setattr(
        "app.main.get_weather",
        AsyncMock(return_value=measurements),
    )

    response = client.get(
        "/weather",
        params={"city": "Vancouver"},
    )

    assert response.status_code == 200

    assert response.json()["weather"] == measurements