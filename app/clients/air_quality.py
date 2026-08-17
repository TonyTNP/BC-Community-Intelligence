import httpx

AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
# AIR_QUALITY_URL = "https://invalid-air-quality-service.example.com" --Deliberately broke one API to test error handling


async def get_air_quality(latitude: float, longitude: float):
    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": "pm10,pm2_5,carbon_monoxide,european_aqi",
        "timezone": "auto"
    }

    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                AIR_QUALITY_URL,
                params=params,
                timeout=10.0
            )

            response.raise_for_status()
            data = response.json()

    except httpx.TimeoutException:
        return {
            "status": "unavailable",
            "error": "Air quality service timed out"
        }

    except httpx.HTTPStatusError as exc:
        return {
            "status": "unavailable",
            "error": f"Air quality service returned HTTP {exc.response.status_code}"
        }

    except httpx.RequestError:
        return {
            "status": "unavailable",
            "error": "Air quality service request failed"
        }

    current = data.get("current")

    if not current:
        return {
            "status": "unavailable",
            "error": "Air quality data missing from response"
        }

    return {
        "status": "available",
        "pm10": current.get("pm10"),
        "pm2_5": current.get("pm2_5"),
        "carbon_monoxide": current.get("carbon_monoxide"),
        "european_aqi": current.get("european_aqi")
    }