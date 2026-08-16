import httpx

WEATHER_URL = "https://api.open-meteo.com/v1/forecast"


async def get_weather(latitude: float, longitude: float):
    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": "temperature_2m,wind_speed_10m,weather_code",
        "timezone": "auto"
    }

    async with httpx.AsyncClient() as client:
        response = await client.get(
            WEATHER_URL,
            params=params,
            timeout=10.0
        )

        response.raise_for_status()
        data = response.json()

    current = data.get("current")

    if not current:
        return None

    return {
        "temperature_c": current.get("temperature_2m"),
        "wind_speed_kmh": current.get("wind_speed_10m"),
        "weather_code": current.get("weather_code")
    }