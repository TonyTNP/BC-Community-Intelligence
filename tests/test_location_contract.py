"""
Data contract tests for geographic location identity.

Verify that LocationData preserves unique geographic
identifiers, validates new fields and maintains
backward compatibility with city-based searches.
"""

import pytest

from pydantic import ValidationError

from app.models.snapshot import LocationData


def make_location(**overrides):
    """
    Construct representative location model input.
    """

    location = {
        "id": 6122085,
        "city": "Richmond",
        "latitude": 49.17003,
        "longitude": -123.13683,
        "country": "Canada",
        "province": "British Columbia",
        "region": "Metro Vancouver Regional District",
    }

    location.update(overrides)

    return location


def test_location_accepts_valid_geographic_id():
    """
    Verify that a valid geographic identifier and
    administrative metadata are preserved.
    """

    location = LocationData(**make_location())

    assert location.id == 6122085
    assert location.city == "Richmond"
    assert location.province == "British Columbia"
    assert location.region == "Metro Vancouver Regional District"


def test_same_name_communities_have_distinct_identities():
    """
    Verify that communities sharing the same name
    retain their distinct geographic identities.
    """

    richmond_bc = LocationData(**make_location())

    richmond_qc = LocationData(
        **make_location(
            id=6122078,
            province="Quebec",
            region="Estrie",
            latitude=45.66677,
            longitude=-72.1491,
        )
    )

    assert richmond_bc.city == richmond_qc.city

    assert richmond_bc.id != richmond_qc.id
    assert richmond_bc.province != richmond_qc.province
    assert richmond_bc.region != richmond_qc.region

    assert (
        richmond_bc.latitude,
        richmond_bc.longitude,
    ) != (
        richmond_qc.latitude,
        richmond_qc.longitude,
    )


@pytest.mark.parametrize(
    "invalid_id",
    [0, -1, "invalid-id", 12.5],
)
def test_location_rejects_invalid_geographic_id(
    invalid_id,
):
    """
    Verify that invalid geographic identifiers
    fail model validation.
    """

    with pytest.raises(ValidationError) as error:

        LocationData(
            **make_location(id=invalid_id)
        )

    assert any(
        issue["loc"] == ("id",)
        for issue in error.value.errors()
    )


def test_location_without_geographic_id():
    """
    Verify backward compatibility with the original
    city-name-based geocoding response.
    """

    payload = make_location()

    payload.pop("id")

    location = LocationData(**payload)

    assert location.id is None
    assert location.city == "Richmond"
    assert location.province == "British Columbia"


def test_location_accepts_null_geographic_id():
    """
    Verify that an explicitly null identifier
    remains valid.
    """

    location = LocationData(
        **make_location(id=None)
    )

    assert location.id is None


def test_location_without_region():
    """
    Verify that missing regional information
    does not invalidate a location.
    """

    payload = make_location()

    payload.pop("region")

    location = LocationData(**payload)

    assert location.region is None
    assert location.id == 6122085


def test_location_accepts_null_region():
    """
    Verify that explicitly null regional
    information is accepted.
    """

    location = LocationData(
        **make_location(region=None)
    )

    assert location.region is None


def test_location_serialization_preserves_identity():
    """
    Verify that serialization and deserialization
    preserve geographic identity and coordinates.
    """

    original = LocationData(**make_location())

    serialized = original.model_dump_json()

    restored = LocationData.model_validate_json(
        serialized
    )

    assert restored == original
    assert restored.id == 6122085
    assert restored.city == "Richmond"
    assert restored.province == "British Columbia"
    assert restored.latitude == 49.17003
    assert restored.longitude == -123.13683
    assert restored.region == "Metro Vancouver Regional District"
