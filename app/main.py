import os
import time
import asyncio
from fastapi import FastAPI, HTTPException
from app.clients.geocoding import get_coordinates
from app.clients.weather import get_weather, get_daily_forecast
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
async def community_snapshot(city: str):
    start_time = time.perf_counter()

    # Step 1: Resolve the city into coordinates.
    # This must happen first because the other APIs need latitude/longitude.
    coordinates = await get_coordinates(city)

    if coordinates is None:
        raise HTTPException(
            status_code=404,
            detail=f"Could not find location: {city}"
        )

    # Step 2: Weather and air quality are independent,
    # Fetch all three environmental datasets concurrently.
    weather_data, air_quality_data, forecast_data = await asyncio.gather(
        get_weather(coordinates["latitude"], coordinates["longitude"]),
        get_air_quality(coordinates["latitude"], coordinates["longitude"]),
        get_daily_forecast(coordinates["latitude"], coordinates["longitude"]),
    )
    # Step 3: Determine how many upstream services succeeded.
    services_available = sum(
    data.get("status") == "available"
    for data in (weather_data, air_quality_data, forecast_data)
)
    summary = build_summary(
    coordinates["city"],
    weather_data,
    air_quality_data,
    forecast_data,
)
    # Step 4: Measure total execution time.
    end_time = time.perf_counter()
    duration = end_time - start_time

    # Step 5: Validate and standardize the final response
    # using our Pydantic models.
    return CommunitySnapshot(
    location=LocationData(**coordinates),
    weather=WeatherData(**weather_data),
    air_quality=AirQualityData(**air_quality_data),
    forecast=ForecastData(**forecast_data),
    execution=ExecutionMetadata(
        mode="concurrent",
        duration_seconds=round(duration, 3),
        services_requested=3,
        services_available=services_available,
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
