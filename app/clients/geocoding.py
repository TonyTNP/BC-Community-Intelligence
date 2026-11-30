import httpx

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"


async def get_coordinates(city: str):
    """
    Resolve a single Canadian location.

    Retained for backward compatibility with existing
    Community Compass API endpoints.
    """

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


async def search_locations(
    query: str,
    limit: int = 10
) -> list[dict]:
    """
    Retrieve matching Canadian communities for intelligent
    search and autocomplete.

    Returns multiple locations with unique identifiers,
    geographic coordinates and administrative information.
    """

    # Normalize the user's search input.
    query = query.strip()

    # Avoid unnecessary requests for very short queries.
    if len(query) < 2:
        return []

    # Validate the requested result limit.
    if not 1 <= limit <= 20:
        raise ValueError("Limit must be between 1 and 20")

    # Retrieve additional candidates because non-community
    # geographic features will be filtered out.
    params = {
        "name": query,
        "count": min(limit * 3, 100),
        "language": "en",
        "format": "json",
        "countryCode": "CA"
    }

    async with httpx.AsyncClient() as client:
        response = await client.get(
            GEOCODING_URL,
            params=params,
            timeout=10.0
        )

        response.raise_for_status()
        data = response.json()

    results = data.get("results") or []

    suggestions = []
    seen_ids = set()

    for location in results:

        # Defensive country filtering.
        if location.get("country_code") != "CA":
            continue

        # Include populated places and exclude unrelated
        # geographic features such as mountains and airports.
        feature_code = location.get("feature_code") or ""

        if not feature_code.startswith("PPL"):
            continue

        # Ensure every suggestion has a unique identifier.
        location_id = location.get("id")

        if location_id is None or location_id in seen_ids:
            continue

        seen_ids.add(location_id)

        suggestions.append({
            "id": location_id,
            "city": location["name"],
            "province": location.get("admin1"),
            "region": location.get("admin2"),
            "country": location.get("country"),
            "latitude": location["latitude"],
            "longitude": location["longitude"],
            "population": location.get("population"),
            "timezone": location.get("timezone"),
            "feature_code": feature_code
        })

        # Stop once the requested number of suggestions
        # has been collected.
        if len(suggestions) >= limit:
            break

    return suggestions
