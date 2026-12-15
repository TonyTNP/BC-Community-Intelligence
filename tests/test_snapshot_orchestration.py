"""
Integration tests for optimized community snapshot orchestration.

Verify combined weather retrieval, concurrent execution,
geographic coordinate propagation and independent logical
service availability.
"""

import asyncio
from itertools import product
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

LATITUDE = COORDINATES["latitude"]
LONGITUDE = COORDINATES["longitude"]

WEATHER_AVAILABLE = {
    "status": "available",
    "temperature_c": 7.2,
    "wind_speed_kmh": 12.5,
    "weather_code": 3,
}

AIR_QUALITY_AVAILABLE = {
    "status": "available",
    "pm10": 6.7,
    "pm2_5": 5.7,
    "carbon_monoxide": 103.0,
    "european_aqi": 21.0,
}

FORECAST_AVAILABLE = {
    "status": "available",
    "daily": [
        {"date": "2026-12-11", "temperature_c": 8.0},
        {"date": "2026-12-12", "temperature_c": 9.0},
        {"date": "2026-12-13", "temperature_c": 7.0},
        {"date": "2026-12-14", "temperature_c": 6.0},
        {"date": "2026-12-15", "temperature_c": 8.0},
        {"date": "2026-12-16", "temperature_c": 9.0},
        {"date": "2026-12-17", "temperature_c": 10.0},
    ],
}


@pytest.fixture
def snapshot_dependencies(monkeypatch):
    """Install deterministic snapshot service dependencies."""

    dependencies = {
        "get_coordinates": AsyncMock(
            return_value=COORDINATES.copy()
        ),
        "get_location_by_id": AsyncMock(
            return_value=COORDINATES.copy()
        ),
        "get_weather_and_forecast": AsyncMock(
            return_value=(
                WEATHER_AVAILABLE.copy(),
                FORECAST_AVAILABLE.copy(),
            )
        ),
        "get_air_quality": AsyncMock(
            return_value=AIR_QUALITY_AVAILABLE.copy()
        ),
        "get_weather": AsyncMock(
            side_effect=AssertionError(
                "Snapshot must not call standalone weather"
            )
        ),
        "get_daily_forecast": AsyncMock(
            side_effect=AssertionError(
                "Snapshot must not call standalone forecast"
            )
        ),
    }

    for name, dependency in dependencies.items():
        monkeypatch.setattr(
            main,
            name,
            dependency,
            raising=False,
        )

    return dependencies


async def request_snapshot(params):
    """Exercise the actual FastAPI endpoint without network access."""

    transport = httpx.ASGITransport(app=main.app)

    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://test",
    ) as client:
        return await client.get(
            "/community-snapshot",
            params=params,
        )


def assert_optimized_calls(dependencies):
    """Verify exactly two environmental retrieval operations."""

    dependencies[
        "get_weather_and_forecast"
    ].assert_awaited_once_with(
        LATITUDE,
        LONGITUDE,
    )

    dependencies[
        "get_air_quality"
    ].assert_awaited_once_with(
        LATITUDE,
        LONGITUDE,
    )

    dependencies["get_weather"].assert_not_called()
    dependencies["get_daily_forecast"].assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "params,resolver,identifier,unused_resolver",
    [
        (
            {"city": "Vancouver"},
            "get_coordinates",
            "Vancouver",
            "get_location_by_id",
        ),
        (
            {"location_id": 6173331},
            "get_location_by_id",
            6173331,
            "get_coordinates",
        ),
    ],
    ids=["city-name", "geographic-id"],
)
async def test_snapshot_uses_combined_retrieval(
    snapshot_dependencies,
    params,
    resolver,
    identifier,
    unused_resolver,
):
    """Use the combined client for both location mechanisms."""

    response = await request_snapshot(params)

    assert response.status_code == 200

    data = response.json()

    snapshot_dependencies[
        resolver
    ].assert_awaited_once_with(identifier)

    snapshot_dependencies[
        unused_resolver
    ].assert_not_called()

    assert_optimized_calls(snapshot_dependencies)

    assert data["location"]["id"] == 6173331
    assert data["weather"]["temperature_c"] == 7.2
    assert data["air_quality"]["european_aqi"] == 21.0
    assert len(data["forecast"]["daily"]) == 7

    assert data["execution"]["mode"] == "concurrent"
    assert data["execution"]["services_requested"] == 3
    assert data["execution"]["services_available"] == 3


AVAILABILITY_CASES = list(
    product([True, False], repeat=3)
)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "weather_ok,air_ok,forecast_ok",
    AVAILABILITY_CASES,
    ids=[
        f"weather-{int(w)}-air-{int(a)}-forecast-{int(f)}"
        for w, a, f in AVAILABILITY_CASES
    ],
)
async def test_snapshot_availability_matrix(
    snapshot_dependencies,
    weather_ok,
    air_ok,
    forecast_ok,
):
    """Preserve all eight logical availability combinations."""

    weather_data = (
        WEATHER_AVAILABLE.copy()
        if weather_ok
        else {
            "status": "unavailable",
            "error": "Weather data unavailable",
        }
    )

    air_data = (
        AIR_QUALITY_AVAILABLE.copy()
        if air_ok
        else {
            "status": "unavailable",
            "error": "Air quality data unavailable",
        }
    )

    forecast_data = (
        FORECAST_AVAILABLE.copy()
        if forecast_ok
        else {
            "status": "unavailable",
            "error": "Forecast data unavailable",
        }
    )

    snapshot_dependencies[
        "get_weather_and_forecast"
    ].return_value = (
        weather_data,
        forecast_data,
    )

    snapshot_dependencies[
        "get_air_quality"
    ].return_value = air_data

    response = await request_snapshot(
        {"location_id": 6173331}
    )

    assert response.status_code == 200

    data = response.json()

    assert_optimized_calls(snapshot_dependencies)

    assert data["weather"]["status"] == weather_data["status"]
    assert data["air_quality"]["status"] == air_data["status"]
    assert data["forecast"]["status"] == forecast_data["status"]

    assert data["execution"]["mode"] == "concurrent"
    assert data["execution"]["services_requested"] == 3

    assert data["execution"]["services_available"] == sum(
        (weather_ok, air_ok, forecast_ok)
    )

    assert data["execution"]["duration_seconds"] >= 0

    assert isinstance(data["summary"], str)
    assert data["summary"]

    if not weather_ok:
        assert data["weather"]["temperature_c"] is None
        assert data["weather"]["error"] == weather_data["error"]

    if not air_ok:
        assert data["air_quality"]["european_aqi"] is None
        assert data["air_quality"]["error"] == air_data["error"]

    if not forecast_ok:
        assert data["forecast"]["daily"] == []
        assert data["forecast"]["error"] == forecast_data["error"]


@pytest.mark.asyncio
async def test_snapshot_preserves_concurrent_execution(
    snapshot_dependencies,
):
    """Prove that both environmental coroutines overlap."""

    weather_started = asyncio.Event()
    air_started = asyncio.Event()

    async def combined_weather(latitude, longitude):
        weather_started.set()

        await asyncio.wait_for(
            air_started.wait(),
            timeout=2,
        )

        return (
            WEATHER_AVAILABLE.copy(),
            FORECAST_AVAILABLE.copy(),
        )

    async def air_quality(latitude, longitude):
        air_started.set()

        await asyncio.wait_for(
            weather_started.wait(),
            timeout=2,
        )

        return AIR_QUALITY_AVAILABLE.copy()

    snapshot_dependencies[
        "get_weather_and_forecast"
    ].side_effect = combined_weather

    snapshot_dependencies[
        "get_air_quality"
    ].side_effect = air_quality

    response = await request_snapshot(
        {"location_id": 6173331}
    )

    assert response.status_code == 200

    assert weather_started.is_set()
    assert air_started.is_set()

    assert_optimized_calls(snapshot_dependencies)

    assert response.json()["execution"]["services_available"] == 3


@pytest.mark.asyncio
async def test_snapshot_rate_limit_preserves_air_quality(
    snapshot_dependencies,
):
    """Preserve air quality when combined weather is rate limited."""

    snapshot_dependencies[
        "get_weather_and_forecast"
    ].return_value = (
        {
            "status": "unavailable",
            "error": "Weather service returned HTTP 429",
        },
        {
            "status": "unavailable",
            "error": "Forecast service returned HTTP 429",
        },
    )

    response = await request_snapshot(
        {"location_id": 6173331}
    )

    assert response.status_code == 200

    data = response.json()

    assert_optimized_calls(snapshot_dependencies)

    assert data["weather"]["status"] == "unavailable"
    assert data["forecast"]["status"] == "unavailable"
    assert data["air_quality"]["status"] == "available"

    assert data["weather"]["error"] == (
        "Weather service returned HTTP 429"
    )

    assert data["forecast"]["error"] == (
        "Forecast service returned HTTP 429"
    )

    assert data["forecast"]["daily"] == []
    assert data["air_quality"]["european_aqi"] == 21.0

    assert data["execution"]["services_requested"] == 3
    assert data["execution"]["services_available"] == 1
