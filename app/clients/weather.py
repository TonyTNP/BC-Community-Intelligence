from datetime import date

import httpx

from app.utils.environmental_validation import (
    is_valid_temperature,
    is_valid_nonnegative_measurement,
    is_valid_weather_code,
    is_valid_forecast_date,
)

WEATHER_URL = "https://api.open-meteo.com/v1/forecast"


async def get_weather(
    latitude: float,
    longitude: float,
) -> dict:
    """
    Retrieve and validate current weather conditions.

    Preserve valid individual measurements while
    rejecting malformed or invalid environmental data.
    """

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": (
            "temperature_2m,"
            "wind_speed_10m,"
            "weather_code"
        ),
        "timezone": "auto",
    }

    try:

        async with httpx.AsyncClient() as client:

            response = await client.get(
                WEATHER_URL,
                params=params,
                timeout=10.0,
            )

            response.raise_for_status()

            data = response.json()

    except httpx.TimeoutException:

        return {
            "status": "unavailable",
            "error": "Weather service timed out",
        }

    except httpx.HTTPStatusError as exc:

        return {
            "status": "unavailable",
            "error": (
                f"Weather service returned HTTP "
                f"{exc.response.status_code}"
            ),
        }

    except httpx.RequestError:

        return {
            "status": "unavailable",
            "error": "Weather service request failed",
        }

    except ValueError:

        return {
            "status": "unavailable",
            "error": "Weather service returned invalid JSON",
        }

    # Validate the response envelope.

    if not isinstance(data, dict):

        return {
            "status": "unavailable",
            "error": "Invalid weather response structure",
        }

    current = data.get("current")

    if not isinstance(current, dict) or not current:

        return {
            "status": "unavailable",
            "error": "Weather data missing from response",
        }

    # Extract untrusted environmental measurements.

    temperature = current.get("temperature_2m")

    wind_speed = current.get("wind_speed_10m")

    weather_code = current.get("weather_code")

    # Validate each measurement independently.

    if not is_valid_temperature(temperature):

        temperature = None

    if not is_valid_nonnegative_measurement(wind_speed):

        wind_speed = None

    if not is_valid_weather_code(weather_code):

        weather_code = None

    # No usable environmental measurements remain.

    if (
        temperature is None
        and wind_speed is None
        and weather_code is None
    ):

        return {
            "status": "unavailable",
            "error": "No valid weather measurements returned",
        }

    # Preserve all valid measurements.

    return {
        "status": "available",
        "temperature_c": temperature,
        "wind_speed_kmh": wind_speed,
        "weather_code": weather_code,
    }


async def get_daily_forecast(
    latitude: float,
    longitude: float,
) -> dict:
    """
    Retrieve and validate a seven-day maximum-temperature
    forecast from Open-Meteo.

    Require seven consecutive calendar dates and seven
    finite temperature measurements.

    Temperatures are daily maximums in degrees Celsius.
    Dates follow the requested location's local timezone.
    """

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "daily": "temperature_2m_max",
        "temperature_unit": "celsius",
        "forecast_days": 7,
        "timezone": "auto",
    }

    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                WEATHER_URL,
                params=params,
                timeout=10.0,
            )

            response.raise_for_status()

            data = response.json()

    except httpx.TimeoutException:
        return {
            "status": "unavailable",
            "error": "Forecast service timed out",
        }

    except httpx.HTTPStatusError as exc:
        return {
            "status": "unavailable",
            "error": (
                f"Forecast service returned HTTP "
                f"{exc.response.status_code}"
            ),
        }

    except httpx.RequestError:
        return {
            "status": "unavailable",
            "error": "Forecast service request failed",
        }

    except ValueError:
        return {
            "status": "unavailable",
            "error": "Forecast service returned invalid JSON",
        }

    # Validate the response envelope.

    if not isinstance(data, dict):
        return {
            "status": "unavailable",
            "error": "Invalid forecast response structure",
        }

    daily = data.get("daily")

    if not isinstance(daily, dict):
        return {
            "status": "unavailable",
            "error": "Daily forecast data missing from response",
        }

    dates = daily.get("time")

    temperatures = daily.get("temperature_2m_max")

    # Validate the structure and expected dataset size.

    if (
        not isinstance(dates, list)
        or not isinstance(temperatures, list)
        or len(dates) != 7
        or len(temperatures) != 7
    ):
        return {
            "status": "unavailable",
            "error": "Incomplete seven-day forecast data",
        }

    # Validate every date and temperature measurement.

    if any(
        not is_valid_forecast_date(forecast_date)
        or not is_valid_temperature(temperature)
        for forecast_date, temperature in zip(
            dates,
            temperatures,
        )
    ):
        return {
            "status": "unavailable",
            "error": "Invalid forecast values returned",
        }

    # Convert validated date strings into calendar objects.

    parsed_dates = [
        date.fromisoformat(forecast_date)
        for forecast_date in dates
    ]

    # Require consecutive calendar days.

    if any(
        (next_day - current_day).days != 1
        for current_day, next_day in zip(
            parsed_dates,
            parsed_dates[1:],
        )
    ):
        return {
            "status": "unavailable",
            "error": "Forecast dates must be consecutive",
        }

    # Return the validated seven-day forecast.

    return {
        "status": "available",
        "daily": [
            {
                "date": forecast_date,
                "temperature_c": temperature,
            }
            for forecast_date, temperature in zip(
                dates,
                temperatures,
            )
        ],
    }