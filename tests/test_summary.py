
"""
Comprehensive unit tests for Community Compass summary generation.

Tests cover environmental classifications, boundary values,
forecast calculations, graceful degradation, date formatting,
defensive validation, and preservation of input data.

No external services or network requests are required.
"""

from copy import deepcopy
from itertools import product

import pytest

from app.services.summary import build_summary


# ==========================================
# SHARED TEST FIXTURES
# ==========================================

@pytest.fixture
def weather():
    return {
        "status": "available",
        "temperature_c": 7.2,
        "wind_speed_kmh": 23.5,
    }


@pytest.fixture
def air_quality():
    return {
        "status": "available",
        "european_aqi": 22,
    }


@pytest.fixture
def forecast():
    return {
        "status": "available",
        "daily": [
            {
                "date": "2026-11-22",
                "temperature_c": 9.0,
            },
            {
                "date": "2026-11-23",
                "temperature_c": 10.6,
            },
            {
                "date": "2026-11-24",
                "temperature_c": 8.5,
            },
            {
                "date": "2026-11-25",
                "temperature_c": 11.7,
            },
            {
                "date": "2026-11-26",
                "temperature_c": 11.1,
            },
            {
                "date": "2026-11-27",
                "temperature_c": 11.1,
            },
            {
                "date": "2026-11-28",
                "temperature_c": 10.9,
            },
        ],
    }


# ==========================================
# ORIGINAL REGRESSION TESTS
# ==========================================

def test_summary_includes_forecast_outlook(
    weather,
    air_quality,
    forecast,
):
    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast,
    )

    assert (
        "Victoria currently has a temperature of 7.2°C"
        in summary
    )

    assert "European AQI of 22" in summary

    assert "8.5°C to 11.7°C" in summary

    assert "November 25" in summary


def test_summary_without_forecast():
    summary = build_summary(
        "Victoria",
        {"status": "unavailable"},
        {"status": "unavailable"},
    )

    assert (
        "Weather data for Victoria is currently unavailable"
        in summary
    )

    assert (
        "Air-quality data is currently unavailable"
        in summary
    )

    assert "daily high temperatures" not in summary


# ==========================================
# COMPLETE SUMMARY CONTRACT
# ==========================================

def test_complete_summary(
    weather,
    air_quality,
    forecast,
):
    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast,
    )

    expected = (
        "Victoria currently has a temperature of 7.2°C "
        "with winds around 23.5 km/h. "
        "Air quality is currently fair, "
        "with a European AQI of 22. "
        "Over the next 7 days, "
        "daily high temperatures are forecast to range "
        "from 8.5°C to 11.7°C, "
        "with the warmest day expected on November 25."
    )

    assert summary == expected


# ==========================================
# CURRENT WEATHER
# ==========================================

@pytest.mark.parametrize(
    "temperature,wind_speed",
    [
        (0, 0),
        (-15.5, 12.4),
        (35.8, 45.2),
        (7.25, 13.75),
        (10, 20),
    ],
)
def test_weather_measurements(
    weather,
    air_quality,
    temperature,
    wind_speed,
):
    weather["temperature_c"] = temperature
    weather["wind_speed_kmh"] = wind_speed

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
    )

    assert (
        f"Victoria currently has a temperature of "
        f"{temperature}°C with winds around "
        f"{wind_speed} km/h."
    ) in summary


@pytest.mark.parametrize(
    "weather_data",
    [
        {},
        {"status": "unavailable"},
        {"status": "unknown"},
        {"status": None},
    ],
)
def test_unavailable_weather(
    weather_data,
    air_quality,
):
    summary = build_summary(
        "Victoria",
        weather_data,
        air_quality,
    )

    assert (
        "Weather data for Victoria is currently unavailable."
        in summary
    )

    assert "European AQI of 22" in summary

    assert "currently has a temperature" not in summary


# ==========================================
# EUROPEAN AQI CLASSIFICATIONS
# ==========================================

@pytest.mark.parametrize(
    "aqi,description",
    [
        (0, "good"),
        (19, "good"),
        (20, "good"),
        (20.1, "fair"),
        (21, "fair"),
        (39, "fair"),
        (40, "fair"),
        (40.1, "moderate"),
        (41, "moderate"),
        (59, "moderate"),
        (60, "moderate"),
        (60.1, "poor"),
        (61, "poor"),
        (79, "poor"),
        (80, "poor"),
        (80.1, "very poor"),
        (81, "very poor"),
        (99, "very poor"),
        (100, "very poor"),
        (100.1, "extremely poor"),
        (101, "extremely poor"),
        (150, "extremely poor"),
        (250, "extremely poor"),
    ],
)
def test_aqi_classification(
    weather,
    air_quality,
    aqi,
    description,
):
    air_quality["european_aqi"] = aqi

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
    )

    assert (
        f"Air quality is currently {description}, "
        f"with a European AQI of {aqi}."
    ) in summary


# ==========================================
# MISSING AQI MEASUREMENTS
# ==========================================

@pytest.mark.parametrize(
    "air_data",
    [
        {
            "status": "available",
            "european_aqi": None,
        },
        {
            "status": "available",
        },
    ],
)
def test_missing_aqi(
    weather,
    air_data,
):
    summary = build_summary(
        "Victoria",
        weather,
        air_data,
    )

    assert (
        "The current air-quality index is unavailable."
        in summary
    )

    assert "European AQI of None" not in summary

    assert "Air quality is currently unavailable," not in summary


@pytest.mark.parametrize(
    "air_data",
    [
        {},
        {"status": "unavailable"},
        {"status": "unknown"},
        {"status": None},
    ],
)
def test_unavailable_air_quality(
    weather,
    air_data,
):
    summary = build_summary(
        "Victoria",
        weather,
        air_data,
    )

    assert (
        "Air-quality data is currently unavailable."
        in summary
    )

    assert "European AQI of" not in summary


# ==========================================
# FORECAST AVAILABILITY
# ==========================================

@pytest.mark.parametrize(
    "forecast_data",
    [
        None,
        {},
        {"status": "unavailable"},
        {"status": "unknown"},
        {"status": None},
        {"status": "available"},
        {
            "status": "available",
            "daily": [],
        },
    ],
)
def test_forecast_unavailable_or_empty(
    weather,
    air_quality,
    forecast_data,
):
    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast_data,
    )

    assert "Victoria currently has a temperature" in summary

    assert "European AQI of 22" in summary

    assert "daily high temperatures" not in summary

    assert "warmest day" not in summary


# ==========================================
# FORECAST DATA VALIDATION
# ==========================================

@pytest.mark.parametrize(
    "invalid_day",
    [
        None,
        "invalid",
        123,
        [],
        {},
        {
            "date": "2026-12-01",
        },
        {
            "temperature_c": 8.5,
        },
        {
            "date": "2026-12-01",
            "temperature_c": None,
        },
        {
            "date": "2026-12-01",
            "temperature_c": "8.5",
        },
        {
            "date": "2026-12-01",
            "temperature_c": True,
        },
        {
            "date": "2026-12-01",
            "temperature_c": False,
        },
        {
            "date": "2026-12-01",
            "temperature_c": [],
        },
        {
            "date": "2026-12-01",
            "temperature_c": {},
        },
        {
            "date": None,
            "temperature_c": 8.5,
        },
        {
            "date": 20261201,
            "temperature_c": 8.5,
        },
    ],
)
def test_invalid_forecast_entries_are_ignored(
    weather,
    air_quality,
    invalid_day,
):
    forecast_data = {
        "status": "available",
        "daily": [
            {
                "date": "2026-12-01",
                "temperature_c": 5,
            },
            invalid_day,
            {
                "date": "2026-12-03",
                "temperature_c": 10,
            },
        ],
    }

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast_data,
    )

    assert "Across 2 available forecast days" in summary

    assert "5°C to 10°C" in summary

    assert "December 3" in summary


def test_forecast_all_entries_invalid(
    weather,
    air_quality,
):
    forecast_data = {
        "status": "available",
        "daily": [
            None,
            {},
            "invalid",
            {
                "date": "2026-12-01",
                "temperature_c": True,
            },
        ],
    }

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast_data,
    )

    assert "daily high temperatures" not in summary

    assert "warmest day" not in summary

    assert "European AQI of 22" in summary


# ==========================================
# FORECAST TEMPERATURE CALCULATIONS
# ==========================================

@pytest.mark.parametrize(
    "temperatures,expected_range,warmest_date",
    [
        (
            [5, 10, 7],
            "5°C to 10°C",
            "December 2",
        ),
        (
            [-15, -5, -10],
            "-15°C to -5°C",
            "December 2",
        ),
        (
            [-5, 0, 5],
            "-5°C to 5°C",
            "December 3",
        ),
        (
            [0, 0, 0],
            "0°C to 0°C",
            "December 1",
        ),
        (
            [8, 8, 8],
            "8°C to 8°C",
            "December 1",
        ),
        (
            [12.5, 7.25, 12.5],
            "7.25°C to 12.5°C",
            "December 1",
        ),
        (
            [15, 10, 5],
            "5°C to 15°C",
            "December 1",
        ),
        (
            [5, 10, 15],
            "5°C to 15°C",
            "December 3",
        ),
    ],
)
def test_forecast_temperature_range(
    weather,
    air_quality,
    temperatures,
    expected_range,
    warmest_date,
):
    forecast_data = {
        "status": "available",
        "daily": [
            {
                "date": f"2026-12-{index:02d}",
                "temperature_c": temperature,
            }
            for index, temperature in enumerate(
                temperatures,
                start=1,
            )
        ],
    }

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast_data,
    )

    assert "Over the next 3 days" in summary

    assert expected_range in summary

    assert (
        f"with the warmest day expected on "
        f"{warmest_date}."
    ) in summary


def test_single_day_forecast(
    weather,
    air_quality,
):
    forecast_data = {
        "status": "available",
        "daily": [
            {
                "date": "2026-12-04",
                "temperature_c": 8.5,
            },
        ],
    }

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast_data,
    )

    assert (
        "The forecast daily high for December 4 is 8.5°C."
        in summary
    )

    assert "Over the next 1 days" not in summary


# ==========================================
# FORECAST DATE FORMATTING
# ==========================================

@pytest.mark.parametrize(
    "forecast_date,expected_date",
    [
        ("2026-01-01", "January 1"),
        ("2026-02-09", "February 9"),
        ("2028-02-29", "February 29"),
        ("2026-07-15", "July 15"),
        ("2026-12-31", "December 31"),
    ],
)
def test_forecast_date_formatting(
    weather,
    air_quality,
    forecast_date,
    expected_date,
):
    forecast_data = {
        "status": "available",
        "daily": [
            {
                "date": forecast_date,
                "temperature_c": 10,
            },
        ],
    }

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast_data,
    )

    assert (
        f"The forecast daily high for {expected_date} is 10°C."
        in summary
    )


@pytest.mark.parametrize(
    "invalid_date",
    [
        "",
        "not-a-date",
        "2026-02-30",
        "2026-02-29",
        "2026-04-31",
        "2026-13-01",
        "2026-12-00",
    ],
)
def test_invalid_forecast_date_fallback(
    weather,
    air_quality,
    invalid_date,
):
    forecast_data = {
        "status": "available",
        "daily": [
            {
                "date": invalid_date,
                "temperature_c": 12,
            },
        ],
    }

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast_data,
    )

    assert (
        "The temperature forecast is currently unavailable."
        in summary
    )

    assert "12°C" not in summary

    assert "an upcoming day" not in summary

    assert "warmest day" not in summary


# ==========================================
# SERVICE AVAILABILITY COMBINATIONS
# ==========================================

@pytest.mark.parametrize(
    "weather_available,air_available,forecast_available",
    list(product([False, True], repeat=3)),
)
def test_all_service_availability_combinations(
    weather,
    air_quality,
    forecast,
    weather_available,
    air_available,
    forecast_available,
):
    weather["status"] = (
        "available"
        if weather_available
        else "unavailable"
    )

    air_quality["status"] = (
        "available"
        if air_available
        else "unavailable"
    )

    forecast["status"] = (
        "available"
        if forecast_available
        else "unavailable"
    )

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast,
    )

    assert (
        "Victoria currently has a temperature" in summary
    ) == weather_available

    assert (
        "Weather data for Victoria is currently unavailable."
        in summary
    ) == (not weather_available)

    assert (
        "European AQI of 22" in summary
    ) == air_available

    assert (
        "Air-quality data is currently unavailable."
        in summary
    ) == (not air_available)

    assert (
        "daily high temperatures" in summary
    ) == forecast_available


# ==========================================
# GEOGRAPHIC LABEL PRESERVATION
# ==========================================

@pytest.mark.parametrize(
    "city",
    [
        "Victoria",
        "Vancouver",
        "Richmond",
        "Montréal",
        "Québec",
        "St. John's",
        "Fort St. John",
    ],
)
def test_summary_preserves_city_name(
    weather,
    air_quality,
    city,
):
    summary = build_summary(
        city,
        weather,
        air_quality,
    )

    assert summary.startswith(
        f"{city} currently has a temperature"
    )


# ==========================================
# INPUT DATA INTEGRITY
# ==========================================

def test_summary_does_not_mutate_inputs(
    weather,
    air_quality,
    forecast,
):
    original_weather = deepcopy(weather)

    original_air_quality = deepcopy(air_quality)

    original_forecast = deepcopy(forecast)

    build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast,
    )

    assert weather == original_weather

    assert air_quality == original_air_quality

    assert forecast == original_forecast


def test_summary_is_deterministic(
    weather,
    air_quality,
    forecast,
):
    first = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast,
    )

    second = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast,
    )

    assert first == second


def test_summary_has_clean_sentence_spacing(
    weather,
    air_quality,
    forecast,
):
    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast,
    )

    assert summary == summary.strip()

    assert "  " not in summary

    assert summary.endswith(".")


# ==========================================
# DEFENSIVE CURRENT WEATHER VALIDATION
# ==========================================

@pytest.mark.parametrize(
    "invalid_temperature",
    [
        None,
        True,
        False,
        "7.2",
        "invalid",
        [],
        {},
        float("nan"),
        float("inf"),
        float("-inf"),
    ],
)
def test_summary_invalid_temperature(
    weather,
    air_quality,
    invalid_temperature,
):
    weather["temperature_c"] = invalid_temperature

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
    )

    assert (
        "Current temperature data for Victoria is unavailable, "
        "but winds are around 23.5 km/h."
        in summary
    )

    assert "European AQI of 22" in summary


@pytest.mark.parametrize(
    "invalid_wind_speed",
    [
        None,
        -1,
        -23.5,
        True,
        False,
        "23.5",
        [],
        {},
        float("nan"),
        float("inf"),
        float("-inf"),
    ],
)
def test_summary_invalid_wind_speed(
    weather,
    air_quality,
    invalid_wind_speed,
):
    weather["wind_speed_kmh"] = invalid_wind_speed

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
    )

    assert (
        "Victoria currently has a temperature of 7.2°C."
        in summary
    )

    assert (
        "Current wind speed is unavailable."
        in summary
    )

    assert "European AQI of 22" in summary


@pytest.mark.parametrize(
    "weather_data",
    [
        {"status": "available"},
        {
            "status": "available",
            "temperature_c": None,
            "wind_speed_kmh": None,
        },
        {
            "status": "available",
            "temperature_c": float("nan"),
            "wind_speed_kmh": -10,
        },
        {
            "status": "available",
            "weather_code": 3,
        },
    ],
)
def test_summary_no_valid_weather_measurements(
    weather_data,
    air_quality,
):
    summary = build_summary(
        "Victoria",
        weather_data,
        air_quality,
    )

    assert (
        "Current temperature and wind speed data "
        "for Victoria are unavailable."
        in summary
    )

    assert "European AQI of 22" in summary


# ==========================================
# DEFENSIVE AIR-QUALITY VALIDATION
# ==========================================

@pytest.mark.parametrize(
    "invalid_aqi",
    [
        -1,
        -20.5,
        True,
        False,
        "22",
        "invalid",
        [],
        {},
        float("nan"),
        float("inf"),
        float("-inf"),
    ],
)
def test_summary_invalid_aqi(
    weather,
    air_quality,
    invalid_aqi,
):
    air_quality["european_aqi"] = invalid_aqi

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
    )

    assert (
        "The current air-quality index is unavailable."
        in summary
    )

    assert "European AQI of" not in summary

    assert (
        "Victoria currently has a temperature of 7.2°C"
        in summary
    )


# ==========================================
# DEFENSIVE FORECAST DATASET VALIDATION
# ==========================================

@pytest.mark.parametrize(
    "invalid_daily",
    [
        None,
        {},
        "invalid",
        123,
        True,
    ],
)
def test_summary_invalid_forecast_dataset(
    weather,
    air_quality,
    invalid_daily,
):
    forecast_data = {
        "status": "available",
        "daily": invalid_daily,
    }

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast_data,
    )

    assert (
        "The temperature forecast is currently unavailable."
        in summary
    )

    assert "daily high temperatures" not in summary

    assert "European AQI of 22" in summary


@pytest.mark.parametrize(
    "invalid_temperature",
    [
        float("nan"),
        float("inf"),
        float("-inf"),
    ],
)
def test_summary_ignores_nonfinite_forecast_temperature(
    weather,
    air_quality,
    invalid_temperature,
):
    forecast_data = {
        "status": "available",
        "daily": [
            {
                "date": "2026-12-01",
                "temperature_c": 5,
            },
            {
                "date": "2026-12-02",
                "temperature_c": invalid_temperature,
            },
            {
                "date": "2026-12-03",
                "temperature_c": 10,
            },
        ],
    }

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast_data,
    )

    assert "Across 2 available forecast days" in summary

    assert "5°C to 10°C" in summary

    assert "December 3" in summary


@pytest.mark.parametrize(
    "invalid_date",
    [
        "2026-02-30",
        "2026-02-29",
        "2026-13-01",
        "20261202",
        "2026-12-02T00:00:00",
    ],
)
def test_summary_invalid_date_excluded_from_range(
    weather,
    air_quality,
    invalid_date,
):
    forecast_data = {
        "status": "available",
        "daily": [
            {
                "date": "2026-12-01",
                "temperature_c": 5,
            },
            {
                "date": invalid_date,
                "temperature_c": 999,
            },
            {
                "date": "2026-12-03",
                "temperature_c": 10,
            },
        ],
    }

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast_data,
    )

    assert "Across 2 available forecast days" in summary

    assert "5°C to 10°C" in summary

    assert "999°C" not in summary

    assert "December 3" in summary


# ==========================================
# FORECAST AVAILABILITY AND OPTIONALITY
# ==========================================

def test_summary_explicit_forecast_unavailable(
    weather,
    air_quality,
):
    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        {"status": "unavailable"},
    )

    assert (
        "The temperature forecast is currently unavailable."
        in summary
    )


def test_summary_optional_forecast_omitted(
    weather,
    air_quality,
):
    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
    )

    assert "forecast" not in summary.lower()


def test_summary_all_services_unavailable():
    summary = build_summary(
        "Victoria",
        {"status": "unavailable"},
        {"status": "unavailable"},
        {"status": "unavailable"},
    )

    assert summary == (
        "Weather data for Victoria is currently unavailable. "
        "Air-quality data is currently unavailable. "
        "The temperature forecast is currently unavailable."
    )


def test_summary_nonconsecutive_valid_forecast(
    weather,
    air_quality,
):
    forecast_data = {
        "status": "available",
        "daily": [
            {
                "date": "2026-12-01",
                "temperature_c": 5,
            },
            {
                "date": "2026-12-03",
                "temperature_c": 10,
            },
        ],
    }

    summary = build_summary(
        "Victoria",
        weather,
        air_quality,
        forecast_data,
    )

    assert "Across 2 available forecast days" in summary

    assert "5°C to 10°C" in summary

    assert "Over the next 2 days" not in summary
