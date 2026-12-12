"""
Open-Meteo weather and forecast client.

Supports standalone and combined retrieval with shared
HTTP handling and independent environmental validation.
"""

from datetime import date, timezone
from email.utils import parsedate_to_datetime
from math import isfinite
from time import monotonic as _monotonic
from time import time as _wall_time

import httpx

from app.utils.environmental_validation import (
    is_valid_temperature,
    is_valid_nonnegative_measurement,
    is_valid_weather_code,
    is_valid_forecast_date,
)


WEATHER_URL = "https://api.open-meteo.com/v1/forecast"

CURRENT_WEATHER_FIELDS = (
    "temperature_2m,wind_speed_10m,weather_code"
)

DAILY_FORECAST_FIELDS = "temperature_2m_max"

REQUEST_TIMEOUT = 10.0

DEFAULT_COOLDOWN_SECONDS = 60.0

# Shared by all weather retrieval functions in this process.
_cooldown_until = 0.0


def _parse_retry_after(value: str) -> float:
    """Convert Retry-After into a positive duration."""

    value = value.strip()

    if value.isascii() and value.isdecimal():
        duration = float(value)

    else:
        try:
            retry_date = parsedate_to_datetime(value)

            if retry_date.tzinfo is None:
                retry_date = retry_date.replace(
                    tzinfo=timezone.utc
                )

            duration = retry_date.timestamp() - _wall_time()

        except (ValueError, TypeError, OverflowError, OSError):
            return 0.0

    if not isfinite(duration) or duration <= 0:
        return 0.0

    return duration


def _parse_rate_limit_reset(value: str) -> float:
    """Convert a Unix reset timestamp into a duration."""

    try:
        reset_timestamp = float(value)

    except (ValueError, OverflowError):
        return 0.0

    duration = reset_timestamp - _wall_time()

    if not isfinite(duration) or duration <= 0:
        return 0.0

    return duration


def _activate_cooldown(headers: httpx.Headers) -> None:
    """Establish a conservative monotonic cooldown deadline."""

    global _cooldown_until

    retry_after = _parse_retry_after(
        headers.get("Retry-After", "")
    )

    rate_limit_reset = _parse_rate_limit_reset(
        headers.get("X-RateLimit-Reset", "")
    )

    duration = max(
        retry_after,
        rate_limit_reset,
    )

    if duration <= 0:
        duration = DEFAULT_COOLDOWN_SECONDS

    # Never shorten a deadline established by another
    # request that was already in flight.
    _cooldown_until = max(
        _cooldown_until,
        _monotonic() + duration,
    )


def _unavailable(error: str) -> dict:
    """Construct an unavailable service result."""

    return {
        "status": "unavailable",
        "error": error,
    }


async def _request_weather_data(
    params: dict,
) -> tuple[object, str | None]:
    """Retrieve data using shared HTTP exception handling."""

    if _monotonic() < _cooldown_until:
        return None, "service returned HTTP 429"

    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                WEATHER_URL,
                params=params,
                timeout=REQUEST_TIMEOUT,
            )

            response.raise_for_status()

            return response.json(), None

    except httpx.TimeoutException:
        return None, "service timed out"

    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 429:
            _activate_cooldown(exc.response.headers)

        return (
            None,
            f"service returned HTTP {exc.response.status_code}",
        )

    except httpx.RequestError:
        return None, "service request failed"

    except ValueError:
        return None, "service returned invalid JSON"


def _parse_weather(data: object) -> dict:
    """Validate current weather independently."""

    if not isinstance(data, dict):
        return _unavailable(
            "Invalid weather response structure"
        )

    current = data.get("current")

    if not isinstance(current, dict) or not current:
        return _unavailable(
            "Weather data missing from response"
        )

    temperature = current.get("temperature_2m")
    wind_speed = current.get("wind_speed_10m")
    weather_code = current.get("weather_code")

    temperature = (
        temperature
        if is_valid_temperature(temperature)
        else None
    )

    wind_speed = (
        wind_speed
        if is_valid_nonnegative_measurement(wind_speed)
        else None
    )

    weather_code = (
        weather_code
        if is_valid_weather_code(weather_code)
        else None
    )

    if (
        temperature is None
        and wind_speed is None
        and weather_code is None
    ):
        return _unavailable(
            "No valid weather measurements returned"
        )

    return {
        "status": "available",
        "temperature_c": temperature,
        "wind_speed_kmh": wind_speed,
        "weather_code": weather_code,
    }


def _parse_forecast(data: object) -> dict:
    """Validate seven consecutive daily temperatures."""

    if not isinstance(data, dict):
        return _unavailable(
            "Invalid forecast response structure"
        )

    daily = data.get("daily")

    if not isinstance(daily, dict):
        return _unavailable(
            "Daily forecast data missing from response"
        )

    dates = daily.get("time")
    temperatures = daily.get("temperature_2m_max")

    if (
        not isinstance(dates, list)
        or not isinstance(temperatures, list)
        or len(dates) != 7
        or len(temperatures) != 7
    ):
        return _unavailable(
            "Incomplete seven-day forecast data"
        )

    if any(
        not is_valid_forecast_date(day)
        or not is_valid_temperature(temperature)
        for day, temperature in zip(
            dates,
            temperatures,
        )
    ):
        return _unavailable(
            "Invalid forecast values returned"
        )

    parsed_dates = [
        date.fromisoformat(day)
        for day in dates
    ]

    if any(
        (current - previous).days != 1
        for previous, current in zip(
            parsed_dates,
            parsed_dates[1:],
        )
    ):
        return _unavailable(
            "Forecast dates must be consecutive"
        )

    return {
        "status": "available",
        "daily": [
            {
                "date": day,
                "temperature_c": temperature,
            }
            for day, temperature in zip(
                dates,
                temperatures,
            )
        ],
    }


async def get_weather(
    latitude: float,
    longitude: float,
) -> dict:
    """Retrieve standalone current weather."""

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": CURRENT_WEATHER_FIELDS,
        "timezone": "auto",
    }

    data, error = await _request_weather_data(params)

    if error is not None:
        return _unavailable(f"Weather {error}")

    return _parse_weather(data)


async def get_daily_forecast(
    latitude: float,
    longitude: float,
) -> dict:
    """Retrieve a standalone seven-day forecast."""

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "daily": DAILY_FORECAST_FIELDS,
        "temperature_unit": "celsius",
        "forecast_days": 7,
        "timezone": "auto",
    }

    data, error = await _request_weather_data(params)

    if error is not None:
        return _unavailable(f"Forecast {error}")

    return _parse_forecast(data)


async def get_weather_and_forecast(
    latitude: float,
    longitude: float,
) -> tuple[dict, dict]:
    """Retrieve current weather and forecast in one request."""

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": CURRENT_WEATHER_FIELDS,
        "daily": DAILY_FORECAST_FIELDS,
        "temperature_unit": "celsius",
        "forecast_days": 7,
        "timezone": "auto",
    }

    data, error = await _request_weather_data(params)

    if error is not None:
        return (
            _unavailable(f"Weather {error}"),
            _unavailable(f"Forecast {error}"),
        )

    return (
        _parse_weather(data),
        _parse_forecast(data),
    )
