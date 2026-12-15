"""
Human-readable environmental summaries for Community Compass.

Converts validated weather, air-quality, and forecast data
into concise, deterministic community intelligence reports.
"""

from datetime import date

from app.utils.environmental_validation import (
    is_valid_temperature,
    is_valid_nonnegative_measurement,
    is_valid_forecast_date,
)


def _summarize_weather(
    city: str,
    weather: dict,
) -> str:
    """Describe available current weather measurements."""

    if weather.get("status") != "available":
        return (
            f"Weather data for {city} is currently unavailable."
        )

    temperature = weather.get("temperature_c")
    wind_speed = weather.get("wind_speed_kmh")

    temperature_valid = is_valid_temperature(
        temperature
    )

    wind_speed_valid = is_valid_nonnegative_measurement(
        wind_speed
    )

    if temperature_valid and wind_speed_valid:
        return (
            f"{city} currently has a temperature of "
            f"{temperature}°C with winds around "
            f"{wind_speed} km/h."
        )

    if temperature_valid:
        return (
            f"{city} currently has a temperature of "
            f"{temperature}°C. "
            "Current wind speed is unavailable."
        )

    if wind_speed_valid:
        return (
            f"Current temperature data for {city} "
            "is unavailable, but winds are around "
            f"{wind_speed} km/h."
        )

    return (
        "Current temperature and wind speed data "
        f"for {city} are unavailable."
    )


def _summarize_air_quality(
    air_quality: dict,
) -> str:
    """Describe the validated European Air Quality Index."""

    if air_quality.get("status") != "available":
        return (
            "Air-quality data is currently unavailable."
        )

    aqi = air_quality.get("european_aqi")

    if not is_valid_nonnegative_measurement(aqi):
        return (
            "The current air-quality index is unavailable."
        )

    if aqi <= 20:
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

    return (
        f"Air quality is currently {description}, "
        f"with a European AQI of {aqi}."
    )


def _summarize_forecast(
    forecast: dict,
) -> str:
    """Describe valid daily maximum-temperature forecasts."""

    unavailable_message = (
        "The temperature forecast is currently unavailable."
    )

    if forecast.get("status") != "available":
        return unavailable_message

    daily = forecast.get("daily", [])

    if not isinstance(daily, list):
        return unavailable_message

    valid_days = [
        day
        for day in daily
        if isinstance(day, dict)
        and is_valid_temperature(
            day.get("temperature_c")
        )
        and is_valid_forecast_date(
            day.get("date")
        )
    ]

    if not valid_days:
        return unavailable_message

    if len(valid_days) == 1:
        day = valid_days[0]

        forecast_date = date.fromisoformat(
            day["date"]
        ).strftime("%B %d").replace(" 0", " ")

        temperature = day["temperature_c"]

        return (
            f"The forecast daily high for "
            f"{forecast_date} is {temperature:g}°C."
        )

    lowest = min(
        day["temperature_c"]
        for day in valid_days
    )

    warmest = max(
        valid_days,
        key=lambda day: day["temperature_c"],
    )

    highest = warmest["temperature_c"]

    warmest_date = date.fromisoformat(
        warmest["date"]
    ).strftime("%B %d").replace(" 0", " ")

    parsed_dates = [
        date.fromisoformat(day["date"])
        for day in valid_days
    ]

    consecutive = all(
        (next_day - current_day).days == 1
        for current_day, next_day in zip(
            parsed_dates,
            parsed_dates[1:],
        )
    )

    if consecutive:
        introduction = (
            f"Over the next {len(valid_days)} days"
        )

    else:
        introduction = (
            f"Across {len(valid_days)} available forecast days"
        )

    return (
        f"{introduction}, "
        "daily high temperatures are forecast to range "
        f"from {lowest:g}°C to {highest:g}°C, "
        "with the warmest day expected on "
        f"{warmest_date}."
    )


def build_summary(
    city: str,
    weather: dict,
    air_quality: dict,
    forecast: dict | None = None,
) -> str:
    """
    Generate a readable environmental summary.

    Preserve available measurements, communicate unavailable
    information, and avoid misleading environmental claims.
    """

    parts = [
        _summarize_weather(
            city,
            weather,
        ),
        _summarize_air_quality(
            air_quality,
        ),
    ]

    if forecast is not None:
        parts.append(
            _summarize_forecast(forecast)
        )

    return " ".join(parts)
