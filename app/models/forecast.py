
"""
Forecast response models for Community Compass.

Defines the API contract between FastAPI and the React
environmental visualization components.

Daily temperatures represent forecast maximum temperatures,
measured in degrees Celsius.

Keeping forecast models separate from current-condition models
allows each API contract to evolve independently.
"""

from datetime import date

from pydantic import BaseModel, Field

from app.models.snapshot import LocationData


class DailyTemperatureForecast(BaseModel):
    """A single day's forecast maximum temperature."""

    date: date
    temperature_c: float = Field(
        description="Forecast daily maximum temperature in Celsius"
    )


class TemperatureForecastResponse(BaseModel):
    """Validated seven-day temperature forecast for a community."""

    location: LocationData
    daily: list[DailyTemperatureForecast] = Field(
        min_length=1,
        max_length=7,
        description="Up to seven daily maximum-temperature forecasts",
    )
