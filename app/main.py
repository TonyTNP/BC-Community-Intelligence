import os
import time
import asyncio
import httpx
from fastapi import FastAPI, HTTPException, Query
from app.clients.geocoding import (
    get_coordinates,
    search_locations,
    get_location_by_id,
)
from app.clients.weather import (
    get_weather,
    get_daily_forecast,
    get_weather_and_forecast,
)
from app.clients.air_quality import get_air_quality
from app.services.summary import build_summary
from app.models.snapshot import (
    AirQualityData,
    CommunitySnapshot,
    ExecutionMetadata,
    ForecastData,
    LocationData,
    WeatherData,
)
from fastapi.middleware.cors import CORSMiddleware

from app.models.forecast import TemperatureForecastResponse
from app.models.location import LocationSearchResponse
import logging

from app.services.fuzzy_search import (
    fuzzy_search_locations,
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Community Compass API",
    description="A multi-source community intelligence platform.",
    version="0.2.0"
)

# Configure which frontend origins can access the API.
# In production, CORS_ORIGINS will contain the deployed Vercel URL.
DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

configured_origins = os.getenv("CORS_ORIGINS", "")

allowed_origins = (
    [
        origin.strip().rstrip("/")
        for origin in configured_origins.split(",")
        if origin.strip()
    ]
    if configured_origins.strip()
    else DEFAULT_CORS_ORIGINS
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["*"],
)

@app.get("/")
def root():
    return {
        "application": "Community Compass",
        "status": "running"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy"
    }

@app.get("/location")
async def location(city: str):
    coordinates = await get_coordinates(city)

    if coordinates is None:
        raise HTTPException(
            status_code=404,
            detail=f"Could not find location: {city}"
        )

    return coordinates

# Intelligent community search
@app.get(
    "/locations/search",
    response_model=LocationSearchResponse,
    tags=["Location Search"],
)
async def location_search(
    q: str = Query(
        ...,
        min_length=2,
        max_length=100,
        description="Full or partial Canadian community name",
    ),
    limit: int = Query(
        default=10,
        ge=1,
        le=20,
        description="Maximum number of location suggestions",
    ),
):

    query = q.strip()

    if len(query) < 2:

        raise HTTPException(
            status_code=422,
            detail=(
                "Search query must contain "
                "at least two characters"
            ),
        )

    # Primary search strategy.

    try:

        results = await search_locations(
            query,
            limit,
        )

    except httpx.TimeoutException:

        raise HTTPException(
            status_code=504,
            detail="Location search service timed out",
        )

    except httpx.HTTPError:

        raise HTTPException(
            status_code=502,
            detail=(
                "Location search service is "
                "temporarily unavailable"
            ),
        )

    if results:

        return LocationSearchResponse(
            query=query,
            count=len(results),
            results=results,
            strategy="primary",
        )

    # Secondary strategy: local fuzzy search.

    try:

        results = await asyncio.to_thread(
            fuzzy_search_locations,
            query,
            limit,
        )

        response = LocationSearchResponse(
            query=query,
            count=len(results),
            results=results,
            strategy="fuzzy" if results else "none",
        )

    except (OSError, ValueError, KeyError, TypeError):

        logger.exception(
            "Local geographic search failed"
        )

        raise HTTPException(
            status_code=503,
            detail=(
                "Intelligent location search "
                "is temporarily unavailable"
            ),
        )

    return response


@app.get("/weather")
async def weather(city: str):
    coordinates = await get_coordinates(city)

    if coordinates is None:
        raise HTTPException(
            status_code=404,
            detail=f"Could not find location: {city}"
        )

    weather_data = await get_weather(
        coordinates["latitude"],
        coordinates["longitude"]
    )

    return {
        "location": coordinates,
        "weather": weather_data
    }

@app.get("/community-snapshot", response_model=CommunitySnapshot)
async def community_snapshot(
    city: str | None = Query(
        default=None,
        min_length=1,
        max_length=100,
        description="Canadian community name"
    ),
    location_id: int | None = Query(
        default=None,
        gt=0,
        description="Unique geographic location identifier"
    )
):
    start_time = time.perf_counter()

    # Require exactly one location identification mechanism.
    if (city is None) == (location_id is None):
        raise HTTPException(
            status_code=422,
            detail="Provide either city or location_id, but not both"
        )

    # Normalize and validate manually entered community names.
    if city is not None:
        city = city.strip()

        if not city:
            raise HTTPException(
                status_code=422,
                detail="Community name cannot be empty"
            )

    # Resolve the requested geographic location.
    try:
        if location_id is not None:
            coordinates = await get_location_by_id(location_id)
        else:
            coordinates = await get_coordinates(city)

    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="Location resolution service timed out"
        )

    except httpx.HTTPError:
        raise HTTPException(
            status_code=502,
            detail="Location resolution service is temporarily unavailable"
        )

    # Handle locations that could not be resolved.
    if coordinates is None:
        identifier = location_id if location_id is not None else city

        raise HTTPException(
            status_code=404,
            detail=f"Could not find location: {identifier}"
        )

    # Retrieve environmental data concurrently.
    # Weather and forecast share one upstream HTTP request.
    weather_result, air_quality_data = await asyncio.gather(
        get_weather_and_forecast(
            coordinates["latitude"],
            coordinates["longitude"],
        ),
        get_air_quality(
            coordinates["latitude"],
            coordinates["longitude"],
        ),
    )

    # Preserve independent logical weather and forecast datasets.
    weather_data, forecast_data = weather_result

    # Calculate service availability.
    services_available = sum(
        data.get("status") == "available"
        for data in (
            weather_data,
            air_quality_data,
            forecast_data
        )
    )

    # Generate the community intelligence summary.
    summary = build_summary(
        coordinates["city"],
        weather_data,
        air_quality_data,
        forecast_data
    )

    # Measure total backend execution time.
    end_time = time.perf_counter()
    duration = end_time - start_time

    # Construct the validated API response.
    return CommunitySnapshot(
        location=LocationData(**coordinates),
        weather=WeatherData(**weather_data),
        air_quality=AirQualityData(**air_quality_data),
        forecast=ForecastData(**forecast_data),
        execution=ExecutionMetadata(
            mode="concurrent",
            duration_seconds=round(duration, 3),
            services_requested=3,
            services_available=services_available
        ),
        summary=summary,
    )


@app.get("/forecast", response_model=TemperatureForecastResponse)
async def forecast(city: str):
    """
    Retrieve a seven-day maximum-temperature forecast for a city.

    The endpoint resolves the requested city into coordinates,
    retrieves daily temperature forecasts from Open-Meteo,
    and validates the response using a Pydantic model.

    Args:
        city: Name of the city to retrieve forecast data for.

    Returns:
        TemperatureForecastResponse containing location information
        and seven daily maximum-temperature forecasts.

    Raises:
        HTTPException: 404 if the city cannot be resolved.
        HTTPException: 503 if the forecast service is unavailable.
    """

    # Step 1: Resolve the city into geographic coordinates.
    coordinates = await get_coordinates(city)

    if coordinates is None:
        raise HTTPException(
            status_code=404,
            detail=f"Could not find location: {city}",
        )

    # Step 2: Request daily temperature forecasts.
    forecast_data = await get_daily_forecast(
        coordinates["latitude"],
        coordinates["longitude"],
    )

    # Step 3: Handle upstream forecast service failures.
    if forecast_data.get("status") != "available":
        raise HTTPException(
            status_code=503,
            detail=forecast_data.get(
                "error",
                "Forecast service unavailable",
            ),
        )

    # Step 4: Validate and standardize the API response.
    return TemperatureForecastResponse(
        location=LocationData(**coordinates),
        daily=forecast_data["daily"],
    )
