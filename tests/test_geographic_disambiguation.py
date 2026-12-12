"""
API integration tests for geographic disambiguation.

Verify that Community Compass resolves the correct
geographic identity, propagates accurate coordinates
to environmental services, maintains backward
compatibility and handles location resolution failures.

External service dependencies are mocked to ensure
deterministic execution without network connectivity.
"""

from unittest.mock import AsyncMock

import httpx
import pytest

from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


# Representative geographic test data.

RICHMOND_BC = {
    "id": 6122085,
    "city": "Richmond",
    "latitude": 49.17003,
    "longitude": -123.13683,
    "country": "Canada",
    "province": "British Columbia",
    "region": "Metro Vancouver Regional District",
}


RICHMOND_QC = {
    "id": 6122078,
    "city": "Richmond",
    "latitude": 45.66677,
    "longitude": -72.1491,
    "country": "Canada",
    "province": "Quebec",
    "region": "Estrie",
}


VICTORIA = {
    "city": "Victoria",
    "latitude": 48.4359,
    "longitude": -123.35155,
    "country": "Canada",
    "province": "British Columbia",
}


@pytest.fixture
def mocked_services(monkeypatch):
    """
    Replace geographic and environmental dependencies
    with reusable asynchronous mocks.

    Each test receives a fresh collection of mocks.
    """

    services = {
        "get_coordinates": AsyncMock(
            return_value=VICTORIA.copy()
        ),

        "get_location_by_id": AsyncMock(
            return_value=RICHMOND_BC.copy()
        ),

        "get_weather": AsyncMock(
            return_value={
                "status": "available",
                "temperature_c": 14.4,
                "wind_speed_kmh": 10.3,
                "weather_code": 3,
            }
        ),

        "get_air_quality": AsyncMock(
            return_value={
                "status": "available",
                "pm10": 6.7,
                "pm2_5": 5.7,
                "carbon_monoxide": 103.0,
                "european_aqi": 21.0,
            }
        ),

        "get_daily_forecast": AsyncMock(
            return_value={
                "status": "available",
                "daily": [
                    {
                        "date": "2026-11-22",
                        "temperature_c": 9.0,
                    },
                    {
                        "date": "2026-11-23",
                        "temperature_c": 10.6,
                    },
                    {
                        "date": "2026-11-24",
                        "temperature_c": 8.5,
                    },
                    {
                        "date": "2026-11-25",
                        "temperature_c": 11.7,
                    },
                    {
                        "date": "2026-11-26",
                        "temperature_c": 11.1,
                    },
                    {
                        "date": "2026-11-27",
                        "temperature_c": 11.1,
                    },
                    {
                        "date": "2026-11-28",
                        "temperature_c": 10.9,
                    },
                ],
            }
        ),
    }

    services["get_weather_and_forecast"] = AsyncMock(
        return_value=(
            services["get_weather"].return_value,
            services["get_daily_forecast"].return_value,
        )
    )

    for service_name, mock in services.items():

        monkeypatch.setattr(
            f"app.main.{service_name}",
            mock,
        )

    return services


def assert_environmental_coordinates(
    services,
    latitude,
    longitude,
):
    """
    Verify that every environmental service receives
    the exact resolved geographic coordinates.
    """

    for service_name in (
        "get_weather_and_forecast",
        "get_air_quality",
    ):

        services[service_name].assert_awaited_once_with(
            latitude,
            longitude,
        )

    services["get_weather"].assert_not_called()
    services["get_daily_forecast"].assert_not_called()


def assert_no_environmental_calls(services):
    """
    Verify that failed geographic resolution prevents
    unnecessary environmental service requests.
    """

    for service_name in (
        "get_weather_and_forecast",
        "get_weather",
        "get_air_quality",
        "get_daily_forecast",
    ):

        services[service_name].assert_not_called()


@pytest.mark.parametrize(
    "location",
    [RICHMOND_BC, RICHMOND_QC],
    ids=["richmond-bc", "richmond-quebec"],
)
def test_snapshot_by_geographic_id(
    mocked_services,
    location,
):
    """
    Verify that communities with identical names
    resolve independently using their unique IDs.
    """

    mocked_services[
        "get_location_by_id"
    ].return_value = location.copy()

    response = client.get(
        "/community-snapshot",
        params={"location_id": location["id"]},
    )

    assert response.status_code == 200

    data = response.json()

    # Verify geographic identity in the response.

    for field, expected_value in location.items():

        assert data["location"][field] == expected_value

    # Verify the correct geographic resolver was used.

    mocked_services[
        "get_location_by_id"
    ].assert_awaited_once_with(location["id"])

    mocked_services[
        "get_coordinates"
    ].assert_not_called()

    # Verify exact downstream coordinate propagation.

    assert_environmental_coordinates(
        mocked_services,
        location["latitude"],
        location["longitude"],
    )

    # Verify environmental aggregation.

    assert data["weather"]["status"] == "available"
    assert data["weather"]["temperature_c"] == 14.4

    assert data["air_quality"]["status"] == "available"
    assert data["air_quality"]["european_aqi"] == 21.0

    assert data["forecast"]["status"] == "available"
    assert len(data["forecast"]["daily"]) == 7

    assert data["execution"]["mode"] == "concurrent"
    assert data["execution"]["services_requested"] == 3
    assert data["execution"]["services_available"] == 3

    assert data["execution"]["duration_seconds"] >= 0

    assert location["city"] in data["summary"]


def test_snapshot_legacy_city_search(mocked_services):
    """
    Verify that existing city-name searches remain
    operational after introducing geographic IDs.
    """

    response = client.get(
        "/community-snapshot",
        params={"city": "Victoria"},
    )

    assert response.status_code == 200

    data = response.json()

    assert data["location"]["city"] == "Victoria"
    assert data["location"]["id"] is None
    assert data["location"]["region"] is None

    assert (
        data["location"]["province"]
        == "British Columbia"
    )

    mocked_services[
        "get_coordinates"
    ].assert_awaited_once_with("Victoria")

    mocked_services[
        "get_location_by_id"
    ].assert_not_called()

    assert_environmental_coordinates(
        mocked_services,
        VICTORIA["latitude"],
        VICTORIA["longitude"],
    )


def test_snapshot_normalizes_city_name(mocked_services):
    """
    Verify that surrounding whitespace is removed
    before resolving manually entered city names.
    """

    response = client.get(
        "/community-snapshot",
        params={"city": "  Victoria  "},
    )

    assert response.status_code == 200

    mocked_services[
        "get_coordinates"
    ].assert_awaited_once_with("Victoria")

    mocked_services[
        "get_location_by_id"
    ].assert_not_called()

    assert_environmental_coordinates(
        mocked_services,
        VICTORIA["latitude"],
        VICTORIA["longitude"],
    )


@pytest.mark.parametrize(
    "params",
    [
        {
            "city": "Richmond",
            "location_id": 6122085,
        },
        {},
        {"location_id": 0},
        {"location_id": -1},
        {"location_id": "invalid-id"},
        {"location_id": "12.5"},
        {"city": ""},
        {"city": "   "},
        {"city": "A" * 101},
    ],
    ids=[
        "both-identifiers",
        "neither-identifier",
        "zero-id",
        "negative-id",
        "non-numeric-id",
        "fractional-id",
        "empty-city",
        "whitespace-city",
        "oversized-city",
    ],
)
def test_snapshot_rejects_invalid_parameters(
    mocked_services,
    params,
):
    """
    Verify that invalid requests fail before any
    geographic or environmental service is called.
    """

    response = client.get(
        "/community-snapshot",
        params=params,
    )

    assert response.status_code == 422

    mocked_services[
        "get_coordinates"
    ].assert_not_called()

    mocked_services[
        "get_location_by_id"
    ].assert_not_called()

    assert_no_environmental_calls(mocked_services)


@pytest.mark.parametrize(
    "params, resolver, identifier, unused_resolver",
    [
        (
            {"location_id": 999999999},
            "get_location_by_id",
            999999999,
            "get_coordinates",
        ),
        (
            {"city": "UnknownCity123"},
            "get_coordinates",
            "UnknownCity123",
            "get_location_by_id",
        ),
    ],
    ids=["unknown-id", "unknown-city"],
)
def test_snapshot_unknown_location(
    mocked_services,
    params,
    resolver,
    identifier,
    unused_resolver,
):
    """
    Verify that unresolved locations return HTTP 404
    without requesting environmental information.
    """

    mocked_services[resolver].return_value = None

    response = client.get(
        "/community-snapshot",
        params=params,
    )

    assert response.status_code == 404

    assert response.json()["detail"] == (
        f"Could not find location: {identifier}"
    )

    mocked_services[
        resolver
    ].assert_awaited_once_with(identifier)

    mocked_services[
        unused_resolver
    ].assert_not_called()

    assert_no_environmental_calls(mocked_services)


@pytest.mark.parametrize(
    "params, resolver, identifier, unused_resolver",
    [
        (
            {"location_id": 6122085},
            "get_location_by_id",
            6122085,
            "get_coordinates",
        ),
        (
            {"city": "Victoria"},
            "get_coordinates",
            "Victoria",
            "get_location_by_id",
        ),
    ],
    ids=["id-resolution", "city-resolution"],
)
@pytest.mark.parametrize(
    "exception, expected_status, expected_detail",
    [
        (
            httpx.ReadTimeout("Geocoding timed out"),
            504,
            "Location resolution service timed out",
        ),
        (
            httpx.ConnectError("Connection failed"),
            502,
            "Location resolution service is temporarily unavailable",
        ),
    ],
    ids=["timeout", "connection-error"],
)
def test_snapshot_geographic_service_failure(
    mocked_services,
    params,
    resolver,
    identifier,
    unused_resolver,
    exception,
    expected_status,
    expected_detail,
):
    """
    Verify that upstream geographic failures produce
    appropriate HTTP responses and prevent unnecessary
    environmental service requests.
    """

    mocked_services[resolver].side_effect = exception

    response = client.get(
        "/community-snapshot",
        params=params,
    )

    assert response.status_code == expected_status

    assert (
        response.json()["detail"]
        == expected_detail
    )

    mocked_services[
        resolver
    ].assert_awaited_once_with(identifier)

    mocked_services[
        unused_resolver
    ].assert_not_called()

    assert_no_environmental_calls(mocked_services)
