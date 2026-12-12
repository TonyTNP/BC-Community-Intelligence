import httpx

from app.utils.environmental_validation import (
    is_valid_nonnegative_measurement,
)


AIR_QUALITY_URL = (
    "https://air-quality-api.open-meteo.com/v1/air-quality"
)


async def get_air_quality(
    latitude: float,
    longitude: float,
) -> dict:
    """
    Retrieve and validate current air-quality measurements.

    Preserve valid measurements when individual values
    are missing or invalid. Return an unavailable status
    when no usable measurements remain.
    """

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": "pm10,pm2_5,carbon_monoxide,european_aqi",
        "timezone": "auto",
    }

    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                AIR_QUALITY_URL,
                params=params,
                timeout=10.0,
            )

            response.raise_for_status()
            data = response.json()

    except httpx.TimeoutException:
        return {
            "status": "unavailable",
            "error": "Air quality service timed out",
        }

    except httpx.HTTPStatusError as exc:
        return {
            "status": "unavailable",
            "error": (
                f"Air quality service returned HTTP "
                f"{exc.response.status_code}"
            ),
        }

    except httpx.RequestError:
        return {
            "status": "unavailable",
            "error": "Air quality service request failed",
        }

    except ValueError:
        return {
            "status": "unavailable",
            "error": "Air quality service returned invalid JSON",
        }

    if not isinstance(data, dict):
        return {
            "status": "unavailable",
            "error": "Invalid air quality response structure",
        }

    current = data.get("current")

    if not isinstance(current, dict) or not current:
        return {
            "status": "unavailable",
            "error": "Air quality data missing from response",
        }

    measurements = {
        "pm10": current.get("pm10"),
        "pm2_5": current.get("pm2_5"),
        "carbon_monoxide": current.get("carbon_monoxide"),
        "european_aqi": current.get("european_aqi"),
    }

    validated_measurements = {
        field: value
        if is_valid_nonnegative_measurement(value)
        else None
        for field, value in measurements.items()
    }

    if all(
        value is None
        for value in validated_measurements.values()
    ):
        return {
            "status": "unavailable",
            "error": "No valid air quality measurements returned",
        }

    return {
        "status": "available",
        **validated_measurements,
    }   