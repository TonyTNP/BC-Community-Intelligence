"""
HTTP integration tests for Community Compass snapshots.

Exercise real environmental clients through the FastAPI
endpoint while mocking only geographic resolution and
external HTTP transport.
"""

from collections import Counter
from unittest.mock import AsyncMock

import httpx
import pytest

import app.main as main
from app.clients import weather


COORDINATES = {
    "id": 6173331,
    "city": "Vancouver",
    "latitude": 49.24966,
    "longitude": -123.11934,
    "country": "Canada",
    "province": "British Columbia",
    "region": "Metro Vancouver Regional District",
}


def weather_payload():
    """Return a valid combined upstream weather response."""

    return {
        "current": {
            "temperature_2m": 7.2,
            "wind_speed_10m": 12.5,
            "weather_code": 3,
        },
        "daily": {
            "time": [
                "2026-12-11",
                "2026-12-12",
                "2026-12-13",
                "2026-12-14",
                "2026-12-15",
                "2026-12-16",
                "2026-12-17",
            ],
            "temperature_2m_max": [
                8.0, 9.0, 7.0, 6.0, 8.0, 9.0, 10.0,
            ],
        },
    }


def air_quality_payload():
    """Return valid upstream air-quality measurements."""

    return {
        "current": {
            "pm10": 6.7,
            "pm2_5": 5.7,
            "carbon_monoxide": 103.0,
            "european_aqi": 21.0,
        }
    }


@pytest.fixture
def upstream_http(monkeypatch):
    """Intercept outbound HTTP without replacing real clients."""

    original_client = httpx.AsyncClient

    requests = []

    monkeypatch.setattr(
        main,
        "get_coordinates",
        AsyncMock(return_value=COORDINATES.copy()),
    )

    monkeypatch.setattr(
        main,
        "get_location_by_id",
        AsyncMock(return_value=COORDINATES.copy()),
    )

    def install(handler):

        def capture(request):
            requests.append(request)
            return handler(request)

        transport = httpx.MockTransport(capture)

        def client_factory(*args, **kwargs):
            if "transport" not in kwargs:
                kwargs["transport"] = transport

            return original_client(*args, **kwargs)

        monkeypatch.setattr(
            httpx,
            "AsyncClient",
            client_factory,
        )

        return requests

    return install


async def request_snapshot(params=None):
    """Send an in-process request to the real application."""

    if params is None:
        params = {"location_id": 6173331}

    transport = httpx.ASGITransport(app=main.app)

    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://test",
    ) as client:

        return await client.get(
            "/community-snapshot",
            params=params,
        )


def successful_handler(request):
    """Provide deterministic responses for known upstream APIs."""

    if request.url.host == "api.open-meteo.com":
        return httpx.Response(
            200,
            json=weather_payload(),
        )

    if request.url.host == "air-quality-api.open-meteo.com":
        return httpx.Response(
            200,
            json=air_quality_payload(),
        )

    raise AssertionError(
        f"Unexpected upstream request: {request.url}"
    )


def request_counts(requests):
    """Count actual outbound requests by provider hostname."""

    return Counter(
        request.url.host
        for request in requests
    )


def assert_two_environmental_requests(requests):
    """Verify the optimized physical HTTP request count."""

    assert len(requests) == 2

    assert request_counts(requests) == {
        "api.open-meteo.com": 1,
        "air-quality-api.open-meteo.com": 1,
    }

    for request in requests:
        assert request.method == "GET"

        assert float(
            request.url.params["latitude"]
        ) == COORDINATES["latitude"]

        assert float(
            request.url.params["longitude"]
        ) == COORDINATES["longitude"]

    weather_request = next(
        request
        for request in requests
        if request.url.host == "api.open-meteo.com"
    )

    assert weather_request.url.path == "/v1/forecast"

    assert weather_request.url.params["current"] == (
        "temperature_2m,wind_speed_10m,weather_code"
    )

    assert weather_request.url.params["daily"] == (
        "temperature_2m_max"
    )

    assert weather_request.url.params["forecast_days"] == "7"

    assert weather_request.url.params["timezone"] == "auto"

    assert weather_request.url.params["temperature_unit"] == (
        "celsius"
    )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "params",
    [
        {"city": "Vancouver"},
        {"location_id": 6173331},
    ],
    ids=["city-name", "geographic-id"],
)
async def test_snapshot_physical_request_count(
    upstream_http,
    params,
):
    """Retrieve three logical datasets using two HTTP requests."""

    requests = upstream_http(successful_handler)

    response = await request_snapshot(params)

    assert response.status_code == 200

    assert_two_environmental_requests(requests)

    data = response.json()

    assert data["weather"]["status"] == "available"
    assert data["weather"]["temperature_c"] == 7.2

    assert data["air_quality"]["status"] == "available"
    assert data["air_quality"]["european_aqi"] == 21.0

    assert data["forecast"]["status"] == "available"
    assert len(data["forecast"]["daily"]) == 7

    assert data["execution"]["mode"] == "concurrent"
    assert data["execution"]["services_requested"] == 3
    assert data["execution"]["services_available"] == 3


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "invalid_section,unavailable_service,available_service",
    [
        ("daily", "forecast", "weather"),
        ("current", "weather", "forecast"),
    ],
    ids=["invalid-forecast", "invalid-current-weather"],
)
async def test_snapshot_independent_payload_validation(
    upstream_http,
    invalid_section,
    unavailable_service,
    available_service,
):
    """Preserve valid datasets within a partial upstream response."""

    def handler(request):

        if request.url.host == "api.open-meteo.com":

            payload = weather_payload()

            payload[invalid_section] = {}

            return httpx.Response(200, json=payload)

        return successful_handler(request)

    requests = upstream_http(handler)

    response = await request_snapshot()

    assert response.status_code == 200

    assert_two_environmental_requests(requests)

    data = response.json()

    assert data[unavailable_service]["status"] == "unavailable"
    assert data[unavailable_service]["error"]

    assert data[available_service]["status"] == "available"

    assert data["air_quality"]["status"] == "available"

    assert data["execution"]["services_requested"] == 3
    assert data["execution"]["services_available"] == 2


@pytest.mark.asyncio
async def test_snapshot_air_quality_http_failure(
    upstream_http,
):
    """Preserve weather and forecast during air-quality failure."""

    def handler(request):

        if request.url.host == "air-quality-api.open-meteo.com":

            return httpx.Response(
                503,
                json={"error": True},
            )

        return successful_handler(request)

    requests = upstream_http(handler)

    response = await request_snapshot()

    assert response.status_code == 200

    assert_two_environmental_requests(requests)

    data = response.json()

    assert data["weather"]["status"] == "available"
    assert data["forecast"]["status"] == "available"

    assert data["air_quality"]["status"] == "unavailable"

    assert data["air_quality"]["error"] == (
        "Air quality service returned HTTP 503"
    )

    assert data["execution"]["services_available"] == 2


@pytest.mark.asyncio
async def test_snapshot_combined_weather_timeout(
    upstream_http,
):
    """Preserve air quality during a combined transport timeout."""

    def handler(request):

        if request.url.host == "api.open-meteo.com":

            raise httpx.ReadTimeout(
                "Simulated upstream timeout",
                request=request,
            )

        return successful_handler(request)

    requests = upstream_http(handler)

    response = await request_snapshot()

    assert response.status_code == 200

    assert_two_environmental_requests(requests)

    data = response.json()

    assert data["weather"]["status"] == "unavailable"
    assert data["forecast"]["status"] == "unavailable"

    assert data["weather"]["error"] == (
        "Weather service timed out"
    )

    assert data["forecast"]["error"] == (
        "Forecast service timed out"
    )

    assert data["air_quality"]["status"] == "available"

    assert data["execution"]["services_available"] == 1


@pytest.mark.asyncio
async def test_snapshot_http_cooldown_and_recovery(
    upstream_http,
    monkeypatch,
):
    """Suppress weather HTTP requests until cooldown expires."""

    clock = {"now": 1000.0}

    monkeypatch.setattr(
        weather,
        "_monotonic",
        lambda: clock["now"],
    )

    weather_calls = 0

    def handler(request):

        nonlocal weather_calls

        if request.url.host == "api.open-meteo.com":

            weather_calls += 1

            if weather_calls == 1:

                return httpx.Response(
                    429,
                    headers={"Retry-After": "60"},
                    json={"error": True},
                )

        return successful_handler(request)

    requests = upstream_http(handler)

    # First snapshot: upstream rate limiting activates cooldown.

    first = await request_snapshot()

    assert first.status_code == 200

    assert_two_environmental_requests(requests)

    first_data = first.json()

    assert first_data["weather"]["status"] == "unavailable"
    assert first_data["forecast"]["status"] == "unavailable"
    assert first_data["air_quality"]["status"] == "available"

    assert first_data["weather"]["error"] == (
        "Weather service returned HTTP 429"
    )

    assert first_data["forecast"]["error"] == (
        "Forecast service returned HTTP 429"
    )

    assert first_data["execution"]["services_available"] == 1

    # Second snapshot: weather remains in cooldown.

    clock["now"] += 59

    second = await request_snapshot()

    assert second.status_code == 200

    assert len(requests) == 3

    assert request_counts(requests) == {
        "api.open-meteo.com": 1,
        "air-quality-api.open-meteo.com": 2,
    }

    second_data = second.json()

    assert second_data["weather"]["status"] == "unavailable"
    assert second_data["forecast"]["status"] == "unavailable"
    assert second_data["air_quality"]["status"] == "available"

    assert second_data["execution"]["services_available"] == 1

    # Third snapshot: cooldown expires and retrieval resumes.

    clock["now"] += 1

    third = await request_snapshot()

    assert third.status_code == 200

    assert len(requests) == 5

    assert request_counts(requests) == {
        "api.open-meteo.com": 2,
        "air-quality-api.open-meteo.com": 3,
    }

    third_data = third.json()

    assert third_data["weather"]["status"] == "available"
    assert third_data["forecast"]["status"] == "available"
    assert third_data["air_quality"]["status"] == "available"

    assert third_data["execution"]["services_requested"] == 3
    assert third_data["execution"]["services_available"] == 3
