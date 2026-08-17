from typing import Literal

from pydantic import BaseModel, Field


class LocationData(BaseModel):
    city: str
    latitude: float
    longitude: float
    country: str | None = None


class WeatherData(BaseModel):
    status: Literal["available", "unavailable"]
    temperature_c: float | None = None
    wind_speed_kmh: float | None = None
    weather_code: int | None = None
    error: str | None = None


class AirQualityData(BaseModel):
    status: Literal["available", "unavailable"]
    pm10: float | None = None
    pm2_5: float | None = None
    carbon_monoxide: float | None = None
    european_aqi: float | None = None
    error: str | None = None


class ExecutionMetadata(BaseModel):
    mode: Literal["sequential", "concurrent"]
    duration_seconds: float = Field(ge=0)
    services_requested: int = Field(ge=0)
    services_available: int = Field(ge=0)


class CommunitySnapshot(BaseModel):
    location: LocationData
    weather: WeatherData
    air_quality: AirQualityData
    execution: ExecutionMetadata
    summary: str