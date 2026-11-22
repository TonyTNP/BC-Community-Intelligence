
"""
Human-readable environmental summaries for Community Compass.

Converts weather, air-quality, and optional forecast data into
concise community intelligence reports.
"""

from datetime import date
from typing import Any


def build_summary(
    city: str,
    weather: dict,
    air_quality: dict,
    forecast: dict | None = None,
) -> str:
    """
    Generate a readable environmental summary for a community.

    Args:
        city: Name of the selected community.
        weather: Current weather service response.
        air_quality: Current air-quality service response.
        forecast: Optional seven-day forecast service response.

    Returns:
        A summary describing available environmental conditions.
    """
    parts: list[str] = []

    # Current weather conditions.
    if weather.get("status") == "available":
        temperature = weather.get("temperature_c")
        wind_speed = weather.get("wind_speed_kmh")

        parts.append(
            f"{city} currently has a temperature of {temperature}°C "
            f"with winds around {wind_speed} km/h."
        )
    else:
        parts.append(
            f"Weather data for {city} is currently unavailable."
        )

    # European Air Quality Index.
    if air_quality.get("status") == "available":
        aqi = air_quality.get("european_aqi")

        if aqi is None:
            description = "unavailable"
        elif aqi <= 20:
            description = "good"
        elif aqi <= 40:
            description = "fair"
        elif aqi <= 60:
            description = "moderate"
        elif aqi <= 80:
            description = "poor"
        elif aqi <= 100:
            description = "very poor"
        else:
            description = "extremely poor"

        if aqi is None:
            parts.append(
                "The current air-quality index is unavailable."
            )
        else:
            parts.append(
                f"Air quality is currently {description}, "
                f"with a European AQI of {aqi}."
            )
    else:
        parts.append(
            "Air-quality data is currently unavailable."
        )

    # Optional seven-day temperature outlook.
    if forecast and forecast.get("status") == "available":
        daily: list[dict[str, Any]] = forecast.get("daily", [])

        valid_days = [
            day
            for day in daily
            if isinstance(day, dict)
            and isinstance(day.get("temperature_c"), (int, float))
            and not isinstance(day.get("temperature_c"), bool)
            and isinstance(day.get("date"), str)
        ]

        if valid_days:
            lowest = min(
                day["temperature_c"] for day in valid_days
            )
            warmest = max(
                valid_days,
                key=lambda day: day["temperature_c"],
            )

            highest = warmest["temperature_c"]

            try:
                warmest_date = date.fromisoformat(
                    warmest["date"]
                ).strftime("%B %d").replace(" 0", " ")
            except ValueError:
                warmest_date = "an upcoming day"

            parts.append(
                f"Over the next {len(valid_days)} days, "
                f"daily high temperatures are forecast to range "
                f"from {lowest:g}°C to {highest:g}°C, "
                f"with the warmest day expected on "
                f"{warmest_date}."
            )

    return " ".join(parts)
