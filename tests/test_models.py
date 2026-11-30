import pytest
from pydantic import ValidationError

from app.models.snapshot import (
    AirQualityData,
    ExecutionMetadata,
    LocationData,
    WeatherData,
)


def test_valid_location():
    location = LocationData(
        city="Victoria",
        latitude=48.4359,
        longitude=-123.35155,
        country="Canada",
    )

    assert location.city == "Victoria"
    assert location.country == "Canada"


def test_invalid_latitude_rejected():
    with pytest.raises(ValidationError):
        LocationData(
            city="Victoria",
            latitude="NOT_A_NUMBER",
            longitude=-123.35155,
            country="Canada",
        )


def test_weather_status_validation():
    with pytest.raises(ValidationError):
        WeatherData(
            status="broken",
            temperature_c=14.0,
        )


def test_negative_execution_time_rejected():
    with pytest.raises(ValidationError):
        ExecutionMetadata(
            mode="concurrent",
            duration_seconds=-1,
            services_requested=2,
            services_available=2,
        )


def test_valid_air_quality():
    data = AirQualityData(
        status="available",
        pm10=6.7,
        pm2_5=5.7,
        carbon_monoxide=103,
        european_aqi=21,
    )

    assert data.status == "available"
    assert data.pm2_5 == 5.7

    # Location enrichment tests.

@pytest.mark.parametrize(
    "city, latitude, longitude, province",
    [
        ("Victoria", 48.4359, -123.35155, "British Columbia"),
        ("Calgary", 51.0447, -114.0719, "Alberta"),
        ("Whitehorse", 60.71611, -135.05376, "Yukon"),
    ],
)
def test_location_with_province(
    city, latitude, longitude, province
):
    """
    Verify that provincial and territorial information
    is retained by the location model.
    """
    location = LocationData(
        city=city,
        latitude=latitude,
        longitude=longitude,
        country="Canada",
        province=province,
    )

    assert location.city == city
    assert location.province == province
    assert location.model_dump()["province"] == province


def test_location_without_province():
    """
    Verify backward compatibility when province is omitted.
    """
    location = LocationData(
        city="Victoria",
        latitude=48.4359,
        longitude=-123.35155,
        country="Canada",
    )

    assert location.province is None


def test_location_with_null_province():
    """
    Verify that an explicitly null province is accepted.
    """
    location = LocationData(
        city="Victoria",
        latitude=48.4359,
        longitude=-123.35155,
        country="Canada",
        province=None,
    )

    assert location.province is None
