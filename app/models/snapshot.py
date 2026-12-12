from typing import Literal

from pydantic import BaseModel, Field


class LocationData(BaseModel):
    id: int | None = Field(default=None, gt=0)
    city: str
    latitude: float
    longitude: float
    country: str | None = None
    province: str | None = None
    region: str | None = None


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


class DailyForecastData(BaseModel):
    """A single day's forecast maximum temperature."""

    date: str
    temperature_c: float


class ForecastData(BaseModel):
    """Forecast information included in a community snapshot."""

    status: Literal["available", "unavailable"]
    daily: list[DailyForecastData] = Field(default_factory=list)
    error: str | None = None



class CommunitySnapshot(BaseModel):
    """Combined environmental intelligence for a community."""

    location: LocationData
    weather: WeatherData
    air_quality: AirQualityData
    forecast: ForecastData | None = None
    execution: ExecutionMetadata
    summary: str
