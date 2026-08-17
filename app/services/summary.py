def build_summary(
    city: str,
    weather: dict,
    air_quality: dict
) -> str:
    parts = []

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

    if air_quality.get("status") == "available":
        aqi = air_quality.get("european_aqi")

        if aqi is not None and aqi <= 20:
            air_quality_description = "good"
        elif aqi is not None and aqi <= 40:
            air_quality_description = "fair"
        elif aqi is not None and aqi <= 60:
            air_quality_description = "moderate"
        else:
            air_quality_description = "elevated"

        parts.append(
            f"Air quality is currently {air_quality_description} "
            f"with an AQI of {aqi}."
        )
    else:
        parts.append(
            "Air-quality data is currently unavailable."
        )

    return " ".join(parts)