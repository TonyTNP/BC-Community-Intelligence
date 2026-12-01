"""
Unit tests for precise geographic location resolution.

External Open-Meteo responses are mocked to verify
location identity, geographic filtering, validation
and upstream error handling without network dependencies.
"""

import httpx
import pytest

from app.clients.geocoding import (
    GEOCODING_LOOKUP_URL,
    get_location_by_id,
)


def make_location(**overrides):
    """
    Construct a representative Open-Meteo location response.
    """

    location = {
        "id": 6122085,
        "name": "Richmond",
        "latitude": 49.17003,
        "longitude": -123.13683,
        "country": "Canada",
        "country_code": "CA",
        "admin1": "British Columbia",
        "admin2": "Metro Vancouver Regional District",
        "population": 209937,
        "timezone": "America/Vancouver",
        "feature_code": "PPL",
    }

    location.update(overrides)

    return location


def mock_lookup(monkeypatch, payload, status_code=200):
    """
    Replace the external HTTP request with a controlled
    response and capture the request parameters.
    """

    requests = []

    async def mock_get(self, url, **kwargs):

        requests.append({
            "url": url,
            "params": kwargs.get("params"),
            "timeout": kwargs.get("timeout"),
        })

        return httpx.Response(
            status_code=status_code,
            request=httpx.Request("GET", url),
            json=payload,
        )

    monkeypatch.setattr(
        httpx.AsyncClient,
        "get",
        mock_get,
    )

    return requests


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "location_id, city, province, latitude, longitude, region",
    [
        (
            6122078,
            "Richmond",
            "Quebec",
            45.66677,
            -72.1491,
            "Estrie",
        ),
        (
            6122085,
            "Richmond",
            "British Columbia",
            49.17003,
            -123.13683,
            "Metro Vancouver Regional District",
        ),
        (
            6173331,
            "Vancouver",
            "British Columbia",
            49.24966,
            -123.11934,
            "Metro Vancouver Regional District",
        ),
    ],
)
async def test_lookup_valid_location(
    monkeypatch,
    location_id,
    city,
    province,
    latitude,
    longitude,
    region,
):
    """
    Verify that unique IDs resolve the correct community,
    even when multiple communities share the same name.
    """

    payload = make_location(
        id=location_id,
        name=city,
        admin1=province,
        admin2=region,
        latitude=latitude,
        longitude=longitude,
    )

    requests = mock_lookup(monkeypatch, payload)

    result = await get_location_by_id(location_id)

    assert result is not None
    assert result["id"] == location_id
    assert result["city"] == city
    assert result["province"] == province
    assert result["region"] == region
    assert result["country"] == "Canada"
    assert result["latitude"] == latitude
    assert result["longitude"] == longitude
    assert result["feature_code"] == "PPL"

    assert len(requests) == 1
    assert requests[0]["url"] == GEOCODING_LOOKUP_URL
    assert requests[0]["params"] == {"id": location_id}
    assert requests[0]["timeout"] == 10.0


@pytest.mark.asyncio
async def test_lookup_nonexistent_location(monkeypatch):
    """
    Verify that the observed Open-Meteo not-found
    response is translated into None.
    """

    mock_lookup(
        monkeypatch,
        {
            "error": True,
            "reason": "Location ID not found.",
        },
        status_code=400,
    )

    result = await get_location_by_id(999999999)

    assert result is None


@pytest.mark.asyncio
async def test_lookup_rejects_non_canadian_location(
    monkeypatch,
):
    """
    Verify that international locations are rejected.
    """

    payload = make_location(
        country="United States",
        country_code="US",
    )

    mock_lookup(monkeypatch, payload)

    result = await get_location_by_id(6122085)

    assert result is None


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "feature_code",
    ["AIRP", "ISL", "MT", "", None],
)
async def test_lookup_rejects_non_community_features(
    monkeypatch,
    feature_code,
):
    """
    Verify that airports, islands, mountains and
    missing feature classifications are rejected.
    """

    payload = make_location(
        feature_code=feature_code,
    )

    mock_lookup(monkeypatch, payload)

    result = await get_location_by_id(6122085)

    assert result is None


@pytest.mark.asyncio
async def test_lookup_rejects_mismatched_id(monkeypatch):
    """
    Verify that a response with a different geographic
    identifier cannot be accepted.
    """

    payload = make_location(
        id=6122078,
    )

    mock_lookup(monkeypatch, payload)

    result = await get_location_by_id(6122085)

    assert result is None


@pytest.mark.asyncio
@pytest.mark.parametrize("location_id", [0, -1])
async def test_lookup_rejects_invalid_id(
    monkeypatch,
    location_id,
):
    """
    Verify that invalid IDs are rejected before
    an external HTTP request is made.
    """

    requests = mock_lookup(
        monkeypatch,
        make_location(),
    )

    with pytest.raises(
        ValueError,
        match="Location ID must be positive",
    ):
        await get_location_by_id(location_id)

    assert requests == []


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "status_code, payload",
    [
        (
            400,
            {
                "error": True,
                "reason": "Invalid request parameters.",
            },
        ),
        (
            400,
            {
                "error": False,
                "reason": "Unexpected response.",
            },
        ),
        (
            500,
            {
                "error": True,
                "reason": "Internal server error.",
            },
        ),
        (
            503,
            {
                "error": True,
                "reason": "Service unavailable.",
            },
        ),
    ],
)
async def test_lookup_propagates_unexpected_http_errors(
    monkeypatch,
    status_code,
    payload,
):
    """
    Verify that unexpected upstream errors are not
    incorrectly interpreted as nonexistent locations.
    """

    mock_lookup(
        monkeypatch,
        payload,
        status_code=status_code,
    )

    with pytest.raises(httpx.HTTPStatusError) as error:
        await get_location_by_id(6122085)

    assert error.value.response.status_code == status_code


@pytest.mark.asyncio
async def test_lookup_propagates_timeout(monkeypatch):
    """
    Verify that upstream timeouts remain distinguishable
    from nonexistent geographic locations.
    """

    async def mock_get(self, url, **kwargs):

        raise httpx.ReadTimeout(
            "Location lookup timed out",
            request=httpx.Request("GET", url),
        )

    monkeypatch.setattr(
        httpx.AsyncClient,
        "get",
        mock_get,
    )

    with pytest.raises(httpx.TimeoutException):
        await get_location_by_id(6122085)


@pytest.mark.asyncio
async def test_lookup_missing_optional_metadata(
    monkeypatch,
):
    """
    Verify that missing optional administrative metadata
    does not prevent valid geographic resolution.
    """

    payload = make_location()

    for field in (
        "country",
        "admin1",
        "admin2",
        "population",
        "timezone",
    ):
        payload.pop(field)

    mock_lookup(monkeypatch, payload)

    result = await get_location_by_id(6122085)

    assert result is not None
    assert result["id"] == 6122085
    assert result["city"] == "Richmond"
    assert result["country"] is None
    assert result["province"] is None
    assert result["region"] is None
    assert result["population"] is None
    assert result["timezone"] is None


@pytest.mark.asyncio
async def test_lookup_accepts_populated_place_subtype(
    monkeypatch,
):
    """
    Verify that populated-place subtypes are accepted,
    rather than requiring the exact PPL feature code.
    """

    payload = make_location(
        feature_code="PPLA",
    )

    mock_lookup(monkeypatch, payload)

    result = await get_location_by_id(6122085)

    assert result is not None
    assert result["feature_code"] == "PPLA"
