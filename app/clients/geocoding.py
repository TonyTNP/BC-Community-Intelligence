import httpx

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"


async def get_coordinates(city: str):
    params = {
        "name": city,
        "count": 10,
        "language": "en",
        "format": "json"
    }

    async with httpx.AsyncClient() as client:
        response = await client.get(
            GEOCODING_URL,
            params=params,
            timeout=10.0
        )

        response.raise_for_status()
        data = response.json()

    if not data.get("results"):
        return None

    result = next(
        (
            location
            for location in data["results"]
            if location.get("country_code") == "CA"
        ),
        None
    )

    if result is None:
        return None

    return {
        "city": result["name"],
        "latitude": result["latitude"],
        "longitude": result["longitude"],
        "country": result.get("country"),
        "province": result.get("admin1")
    }