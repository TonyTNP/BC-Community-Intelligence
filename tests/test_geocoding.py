"""
Unit tests for the Community Compass geocoding client.

External Open-Meteo API responses are mocked to ensure
deterministic testing without network dependencies.
"""

import httpx
import pytest

from app.clients.geocoding import get_coordinates


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "city, province",
    [
        ("Victoria", "British Columbia"),
        ("Calgary", "Alberta"),
        ("Whitehorse", "Yukon"),
    ],
)
async def test_geocoding_with_province(
    monkeypatch, city, province
):
    """
    Verify that provincial and territorial information
    is extracted from the Open-Meteo response.
    """

    async def mock_get(self, url, **kwargs):
        return httpx.Response(
            status_code=200,
            request=httpx.Request("GET", url),
            json={
                "results": [
                    {
                        "name": city,
                        "latitude": 48.4359,
                        "longitude": -123.35155,
                        "country": "Canada",
                        "country_code": "CA",
                        "admin1": province,
                    }
                ]
            },
        )

    monkeypatch.setattr(
        httpx.AsyncClient,
        "get",
        mock_get,
    )

    result = await get_coordinates(city)

    assert result is not None
    assert result["city"] == city
    assert result["country"] == "Canada"
    assert result["province"] == province


@pytest.mark.asyncio
async def test_geocoding_without_province(monkeypatch):
    """
    Verify that missing administrative information
    does not cause a geocoding failure.
    """

    async def mock_get(self, url, **kwargs):
        return httpx.Response(
            status_code=200,
            request=httpx.Request("GET", url),
            json={
                "results": [
                    {
                        "name": "Victoria",
                        "latitude": 48.4359,
                        "longitude": -123.35155,
                        "country": "Canada",
                        "country_code": "CA",
                    }
                ]
            },
        )

    monkeypatch.setattr(
        httpx.AsyncClient,
        "get",
        mock_get,
    )

    result = await get_coordinates("Victoria")

    assert result is not None
    assert result["province"] is None


@pytest.mark.asyncio
async def test_geocoding_no_results(monkeypatch):
    """
    Verify that an unsuccessful location search
    returns None.
    """

    async def mock_get(self, url, **kwargs):
        return httpx.Response(
            status_code=200,
            request=httpx.Request("GET", url),
            json={"results": []},
        )

    monkeypatch.setattr(
        httpx.AsyncClient,
        "get",
        mock_get,
    )

    result = await get_coordinates("UnknownCity123")

    assert result is None


@pytest.mark.asyncio
async def test_geocoding_filters_non_canadian_results(
    monkeypatch,
):
    """
    Verify that Canadian locations are selected over
    international locations with the same name.
    """

    async def mock_get(self, url, **kwargs):
        return httpx.Response(
            status_code=200,
            request=httpx.Request("GET", url),
            json={
                "results": [
                    {
                        "name": "Victoria",
                        "latitude": -37.0,
                        "longitude": 144.0,
                        "country": "Australia",
                        "country_code": "AU",
                        "admin1": "Victoria",
                    },
                    {
                        "name": "Victoria",
                        "latitude": 48.4359,
                        "longitude": -123.35155,
                        "country": "Canada",
                        "country_code": "CA",
                        "admin1": "British Columbia",
                    },
                ]
            },
        )

    monkeypatch.setattr(
        httpx.AsyncClient,
        "get",
        mock_get,
    )

    result = await get_coordinates("Victoria")

    assert result is not None
    assert result["country"] == "Canada"
    assert result["province"] == "British Columbia"


@pytest.mark.asyncio
async def test_geocoding_no_canadian_results(monkeypatch):
    """
    Verify that international-only search results
    are rejected.
    """

    async def mock_get(self, url, **kwargs):
        return httpx.Response(
            status_code=200,
            request=httpx.Request("GET", url),
            json={
                "results": [
                    {
                        "name": "London",
                        "latitude": 51.5072,
                        "longitude": -0.1276,
                        "country": "United Kingdom",
                        "country_code": "GB",
                        "admin1": "England",
                    }
                ]
            },
        )

    monkeypatch.setattr(
        httpx.AsyncClient,
        "get",
        mock_get,
    )

    result = await get_coordinates("London")

    assert result is None
