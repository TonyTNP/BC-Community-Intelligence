import time
import asyncio
from fastapi import FastAPI
from app.clients.geocoding import get_coordinates
from app.clients.weather import get_weather
from app.clients.air_quality import get_air_quality

app = FastAPI(
    title="BC Community Intelligence API",
    description="Multi-API automation platform for community information.",
    version="0.1.0"
)


@app.get("/")
def root():
    return {
        "application": "BC Community Intelligence Platform",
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
        return {
            "error": f"Could not find location: {city}"
        }

    return coordinates

@app.get("/weather")
async def weather(city: str):
    coordinates = await get_coordinates(city)

    if coordinates is None:
        return {
            "error": f"Could not find location: {city}"
        }

    weather_data = await get_weather(
        coordinates["latitude"],
        coordinates["longitude"]
    )

    if weather_data is None:
        return {
            "error": "Weather data is unavailable"
        }

    return {
        "location": coordinates,
        "weather": weather_data
    }

@app.get("/community-snapshot")
async def community_snapshot(city: str):
    start_time = time.perf_counter()

    coordinates = await get_coordinates(city)

    if coordinates is None:
        return {
            "error": f"Could not find location: {city}"
        }

    weather_data, air_quality_data = await asyncio.gather(
        get_weather(
            coordinates["latitude"],
            coordinates["longitude"]
        ),
        get_air_quality(
            coordinates["latitude"],
            coordinates["longitude"]
        )
    )

    services_available = sum([
        weather_data.get("status") == "available",
        air_quality_data.get("status") == "available"
    ])

    end_time = time.perf_counter()
    duration = end_time - start_time

    return {
        "location": coordinates,
        "weather": weather_data,
        "air_quality": air_quality_data,
        "execution": {
            "mode": "concurrent",
            "duration_seconds": round(duration, 3),
            "services_requested": 2,
            "services_available": services_available
        }
    }