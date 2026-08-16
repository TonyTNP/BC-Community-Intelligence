import httpx


AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"


async def get_air_quality(latitude: float, longitude: float):
    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": "pm10,pm2_5,carbon_monoxide,european_aqi",
        "timezone": "auto"
    }

    async with httpx.AsyncClient() as client:
        response = await client.get(
            AIR_QUALITY_URL,
            params=params,
            timeout=10.0
        )

        response.raise_for_status()
        data = response.json()

    current = data.get("current")

    if not current:
        return None

    return {
        "pm10": current.get("pm10"),
        "pm2_5": current.get("pm2_5"),
        "carbon_monoxide": current.get("carbon_monoxide"),
        "european_aqi": current.get("european_aqi")
    }