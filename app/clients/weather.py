import httpx

WEATHER_URL = "https://api.open-meteo.com/v1/forecast"


async def get_weather(latitude: float, longitude: float):
    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": "temperature_2m,wind_speed_10m,weather_code",
        "timezone": "auto"
    }

    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                WEATHER_URL,
                params=params,
                timeout=10.0
            )

            response.raise_for_status()
            data = response.json()

    except httpx.TimeoutException:
        return {
            "status": "unavailable",
            "error": "Weather service timed out"
        }

    except httpx.HTTPStatusError as exc:
        return {
            "status": "unavailable",
            "error": f"Weather service returned HTTP {exc.response.status_code}"
        }

    except httpx.RequestError:
        return {
            "status": "unavailable",
            "error": "Weather service request failed"
        }

    current = data.get("current")

    if not current:
        return {
            "status": "unavailable",
            "error": "Weather data missing from response"
        }

    return {
        "status": "available",
        "temperature_c": current.get("temperature_2m"),
        "wind_speed_kmh": current.get("wind_speed_10m"),
        "weather_code": current.get("weather_code")
    }


async def get_daily_forecast(latitude: float, longitude: float):
    """
    Retrieve a seven-day maximum-temperature forecast from Open-Meteo.

    Args:
        latitude: Geographic latitude of the requested location.
        longitude: Geographic longitude of the requested location.

    Returns:
        A dictionary containing the forecast status and daily data.
        On failure, returns an unavailable status and an error message.

    Notes:
        Temperatures are daily maximums in degrees Celsius.
        Dates follow the location's local timezone.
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

    daily = data.get("daily")

    if not isinstance(daily, dict):
        return {
            "status": "unavailable",
            "error": "Daily forecast data missing from response",
        }

    dates = daily.get("time")
    temperatures = daily.get("temperature_2m_max")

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

    if any(
        not isinstance(date, str)
        or not isinstance(temp, (int, float))
        or isinstance(temp, bool)
        for date, temp in zip(dates, temperatures)
    ):
        return {
            "status": "unavailable",
            "error": "Invalid forecast values returned",
        }

    return {
        "status": "available",
        "daily": [
            {
                "date": date,
                "temperature_c": temperature,
            }
            for date, temperature in zip(dates, temperatures)
        ],
    }
