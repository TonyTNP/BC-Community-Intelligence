
"""Unit tests for Community Compass summary generation."""

from app.services.summary import build_summary


def test_summary_includes_forecast_outlook():
    weather = {
        "status": "available",
        "temperature_c": 7.2,
        "wind_speed_kmh": 23.5,
    }

    air_quality = {
        "status": "available",
        "european_aqi": 22,
    }

    forecast = {
        "status": "available",
        "daily": [
            {"date": "2026-11-22", "temperature_c": 9.0},
            {"date": "2026-11-23", "temperature_c": 10.6},
            {"date": "2026-11-24", "temperature_c": 8.5},
            {"date": "2026-11-25", "temperature_c": 11.7},
            {"date": "2026-11-26", "temperature_c": 11.1},
            {"date": "2026-11-27", "temperature_c": 11.1},
            {"date": "2026-11-28", "temperature_c": 10.9},
        ],
    }

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast,
    )

    assert "Victoria currently has a temperature of 7.2°C" in summary
    assert "European AQI of 22" in summary
    assert "8.5°C to 11.7°C" in summary
    assert "November 25" in summary


def test_summary_without_forecast():
    summary = build_summary(
        "Victoria",
        {"status": "unavailable"},
        {"status": "unavailable"},
    )

    assert "Weather data for Victoria is currently unavailable" in summary
    assert "Air-quality data is currently unavailable" in summary
    assert "daily high temperatures" not in summary
