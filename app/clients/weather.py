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