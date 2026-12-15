"""
Environmental measurement validation tests.

Verify that malformed, missing, nonfinite and
scientifically invalid measurements are rejected.
"""

import pytest

from app.utils.environmental_validation import (
    is_valid_number,
    is_valid_temperature,
    is_valid_nonnegative_measurement,
    is_valid_weather_code,
    is_valid_forecast_date,
)


# ==========================================
# GENERAL NUMERIC VALIDATION
# ==========================================

@pytest.mark.parametrize(
    "value",
    [
        0,
        1,
        -1,
        7.25,
        -25.5,
        100.0,
        0.001,
        -0.001,
    ],
)
def test_valid_numbers(value):

    assert is_valid_number(value) is True


@pytest.mark.parametrize(
    "value",
    [
        None,
        True,
        False,
        "",
        "10",
        "invalid",
        [],
        {},
        (),
        float("nan"),
        float("inf"),
        float("-inf"),
    ],
)
def test_invalid_numbers(value):

    assert is_valid_number(value) is False


# ==========================================
# TEMPERATURE VALIDATION
# ==========================================

@pytest.mark.parametrize(
    "temperature",
    [
        -60,
        -40.5,
        -1,
        0,
        5.8,
        25.5,
        45,
        60,
    ],
)
def test_valid_temperatures(temperature):

    assert is_valid_temperature(temperature) is True


@pytest.mark.parametrize(
    "temperature",
    [
        None,
        True,
        False,
        "25",
        float("nan"),
        float("inf"),
        float("-inf"),
        [],
        {},
    ],
)
def test_invalid_temperatures(temperature):

    assert is_valid_temperature(temperature) is False


# ==========================================
# NONNEGATIVE ENVIRONMENTAL MEASUREMENTS
# ==========================================

@pytest.mark.parametrize(
    "value",
    [
        0,
        0.0,
        0.001,
        5.8,
        20,
        100,
        250,
        1000,
    ],
)
def test_valid_nonnegative_measurements(value):

    assert (
        is_valid_nonnegative_measurement(value)
        is True
    )


@pytest.mark.parametrize(
    "value",
    [
        -1,
        -0.001,
        -100,
        None,
        True,
        False,
        "10",
        float("nan"),
        float("inf"),
        float("-inf"),
        [],
        {},
    ],
)
def test_invalid_nonnegative_measurements(value):

    assert (
        is_valid_nonnegative_measurement(value)
        is False
    )


# ==========================================
# WEATHER CODE VALIDATION
# ==========================================

@pytest.mark.parametrize(
    "code",
    [
        0, 1, 2, 3,
        45, 48,
        51, 53, 55, 56, 57,
        61, 63, 65, 66, 67,
        71, 73, 75, 77,
        80, 81, 82,
        85, 86,
        95, 96, 99,
    ],
)
def test_valid_weather_codes(code):

    assert is_valid_weather_code(code) is True


@pytest.mark.parametrize(
    "code",
    [
        None,
        True,
        False,
        -1,
        4,
        10,
        44,
        50,
        100,
        999,
        3.5,
        "3",
        float("nan"),
        float("inf"),
        [],
        {},
    ],
)
def test_invalid_weather_codes(code):

    assert is_valid_weather_code(code) is False


# ==========================================
# FORECAST DATE VALIDATION
# ==========================================

@pytest.mark.parametrize(
    "value",
    [
        "2026-01-01",
        "2026-02-28",
        "2028-02-29",
        "2026-04-30",
        "2026-12-31",
        "2027-01-01",
        "2000-02-29",
    ],
)
def test_valid_forecast_dates(value):

    assert is_valid_forecast_date(value) is True


@pytest.mark.parametrize(
    "value",
    [
        None,
        "",
        "invalid",
        "2026-02-29",
        "2026-02-30",
        "2026-04-31",
        "2026-13-01",
        "2026-00-01",
        "2026-12-00",
        "2026-12-32",
        "2026-2-1",
        "20261201",
        "2026/12/01",
        "2026-12-01T00:00:00",
        " 2026-12-01",
        "2026-12-01 ",
        "1900-02-29",
        20261201,
        True,
        [],
        {},
    ],
)
def test_invalid_forecast_dates(value):

    assert is_valid_forecast_date(value) is False