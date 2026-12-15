"""
Shared environmental data validation utilities.

Centralizes measurement and date validation across
Community Compass environmental services.
"""

import math

from datetime import date


VALID_WEATHER_CODES = frozenset({
    0, 1, 2, 3,
    45, 48,
    51, 53, 55, 56, 57,
    61, 63, 65, 66, 67,
    71, 73, 75, 77,
    80, 81, 82,
    85, 86,
    95, 96, 99,
})


def is_valid_number(value: object) -> bool:
    """
    Determine whether a value is a finite number.

    Boolean values are explicitly rejected because
    Python treats bool as a subclass of int.
    """

    if isinstance(value, bool):
        return False

    if isinstance(value, int):
        return True

    if isinstance(value, float):
        return math.isfinite(value)

    return False


def is_valid_temperature(value: object) -> bool:
    """
    Validate a finite temperature measurement.

    Negative temperatures are permitted.
    """

    return is_valid_number(value)


def is_valid_nonnegative_measurement(
    value: object,
) -> bool:
    """
    Validate measurements that cannot be negative.

    Applicable to wind speed, particulate matter,
    carbon monoxide and air-quality indices.
    """

    return (
        is_valid_number(value)
        and value >= 0
    )


def is_valid_weather_code(value: object) -> bool:
    """
    Validate supported WMO weather interpretation codes.
    """

    return (
        isinstance(value, int)
        and not isinstance(value, bool)
        and value in VALID_WEATHER_CODES
    )


def is_valid_forecast_date(value: object) -> bool:
    """
    Validate a real calendar date in YYYY-MM-DD format.
    """

    if not isinstance(value, str):
        return False

    try:
        parsed_date = date.fromisoformat(value)

    except ValueError:
        return False

    return parsed_date.isoformat() == value