import httpx
import pytest

from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app
from app.clients.geocoding import search_locations
from app.models.location import (
    LocationSuggestion,
    LocationSearchResponse,
)


client = TestClient(app)


# ==========================================
# TEST DATA
# ==========================================

def make_location(**overrides):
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
        "feature_code": "PPL"
    }

    location.update(overrides)

    return location


def mock_geocoding(monkeypatch, payload):

    async def mock_get(self, url, **kwargs):
        return httpx.Response(
            status_code=200,
            request=httpx.Request("GET", url),
            json=payload
        )

    monkeypatch.setattr(
        httpx.AsyncClient,
        "get",
        mock_get
    )


# ==========================================
# GEOCODING UNIT TESTS
# ==========================================

@pytest.mark.asyncio
async def test_multiple_matching_locations(monkeypatch):

    mock_geocoding(monkeypatch, {
        "results": [
            make_location(),
            make_location(
                id=6122078,
                admin1="Quebec",
                latitude=45.66677,
                longitude=-72.1491
            )
        ]
    })

    results = await search_locations("Richmond")

    assert len(results) == 2
    assert results[0]["province"] == "British Columbia"
    assert results[1]["province"] == "Quebec"
    assert results[0]["id"] != results[1]["id"]


@pytest.mark.asyncio
async def test_filters_non_canadian_locations(monkeypatch):

    mock_geocoding(monkeypatch, {
        "results": [
            make_location(),
            make_location(
                id=999999,
                country="United States",
                country_code="US"
            )
        ]
    })

    results = await search_locations("Richmond")

    assert len(results) == 1
    assert results[0]["country"] == "Canada"


@pytest.mark.asyncio
async def test_filters_non_community_features(monkeypatch):

    mock_geocoding(monkeypatch, {
        "results": [
            make_location(),
            make_location(id=1, feature_code="ISL"),
            make_location(id=2, feature_code="MT"),
            make_location(id=3, feature_code="AIRP")
        ]
    })

    results = await search_locations("Richmond")

    assert len(results) == 1
    assert results[0]["feature_code"] == "PPL"


@pytest.mark.asyncio
async def test_removes_duplicate_location_ids(monkeypatch):

    mock_geocoding(monkeypatch, {
        "results": [
            make_location(),
            make_location()
        ]
    })

    results = await search_locations("Richmond")

    assert len(results) == 1


@pytest.mark.asyncio
async def test_missing_location_id(monkeypatch):

    mock_geocoding(monkeypatch, {
        "results": [
            make_location(id=None)
        ]
    })

    results = await search_locations("Richmond")

    assert results == []


@pytest.mark.asyncio
async def test_search_result_limit(monkeypatch):

    mock_geocoding(monkeypatch, {
        "results": [
            make_location(id=1),
            make_location(id=2),
            make_location(id=3)
        ]
    })

    results = await search_locations(
        "Richmond",
        limit=2
    )

    assert len(results) == 2


@pytest.mark.asyncio
@pytest.mark.parametrize("query", ["", "V", "   "])
async def test_short_query_skips_api_request(
    monkeypatch,
    query
):

    async def unexpected_request(*args, **kwargs):
        pytest.fail("An upstream request should not occur")

    monkeypatch.setattr(
        httpx.AsyncClient,
        "get",
        unexpected_request
    )

    assert await search_locations(query) == []


@pytest.mark.asyncio
@pytest.mark.parametrize("payload", [
    {},
    {"results": []},
    {"results": None}
])
async def test_no_matching_locations(
    monkeypatch,
    payload
):

    mock_geocoding(monkeypatch, payload)

    assert await search_locations("Unknown") == []


@pytest.mark.asyncio
@pytest.mark.parametrize("limit", [0, 21])
async def test_invalid_search_limit(limit):

    with pytest.raises(ValueError):
        await search_locations("Richmond", limit=limit)


@pytest.mark.asyncio
async def test_query_normalization(monkeypatch):

    async def mock_get(self, url, **kwargs):

        assert kwargs["params"]["name"] == "Richmond"
        assert kwargs["params"]["countryCode"] == "CA"

        return httpx.Response(
            status_code=200,
            request=httpx.Request("GET", url),
            json={"results": [make_location()]}
        )

    monkeypatch.setattr(
        httpx.AsyncClient,
        "get",
        mock_get
    )

    results = await search_locations("  Richmond  ")

    assert len(results) == 1


# ==========================================
# PYDANTIC MODEL TESTS
# ==========================================

def test_valid_location_suggestion():

    location = LocationSuggestion(
        id=6122085,
        city="Richmond",
        province="British Columbia",
        latitude=49.17003,
        longitude=-123.13683,
        feature_code="PPL"
    )

    assert location.city == "Richmond"
    assert location.population is None
    assert location.region is None


@pytest.mark.parametrize("overrides", [
    {"id": 0},
    {"city": ""},
    {"latitude": 150},
    {"longitude": -200},
    {"population": -1}
])
def test_invalid_location_suggestion(overrides):

    data = {
        "id": 6122085,
        "city": "Richmond",
        "latitude": 49.17003,
        "longitude": -123.13683,
        "feature_code": "PPL"
    }

    data.update(overrides)

    with pytest.raises(ValidationError):
        LocationSuggestion(**data)


def test_empty_search_response():

    response = LocationSearchResponse(
        query="Unknown",
        count=0,
        results=[]
    )

    assert response.count == 0
    assert response.results == []


# ==========================================
# FASTAPI INTEGRATION TESTS
# ==========================================

def test_location_search_endpoint(monkeypatch):

    async def mock_search(query, limit):

        assert query == "Richmond"
        assert limit == 5

        return [{
            "id": 6122085,
            "city": "Richmond",
            "province": "British Columbia",
            "latitude": 49.17003,
            "longitude": -123.13683,
            "feature_code": "PPL"
        }]

    monkeypatch.setattr(
        "app.main.search_locations",
        mock_search
    )

    response = client.get(
        "/locations/search",
        params={"q": "Richmond", "limit": 5}
    )

    assert response.status_code == 200

    data = response.json()

    assert data["query"] == "Richmond"
    assert data["count"] == 1
    assert len(data["results"]) == 1
    assert data["results"][0]["id"] == 6122085


def test_location_search_empty_results(monkeypatch):

    async def mock_search(query, limit):
        return []

    monkeypatch.setattr(
        "app.main.search_locations",
        mock_search
    )

    response = client.get(
        "/locations/search",
        params={"q": "Unknown"}
    )

    assert response.status_code == 200
    assert response.json()["count"] == 0
    assert response.json()["results"] == []


@pytest.mark.parametrize("params", [
    {},
    {"q": "V"},
    {"q": "   "},
    {"q": "a" * 101},
    {"q": "Richmond", "limit": 0},
    {"q": "Richmond", "limit": 21}
])
def test_invalid_search_parameters(params):

    response = client.get(
        "/locations/search",
        params=params
    )

    assert response.status_code == 422


def test_location_search_timeout(monkeypatch):

    async def mock_search(query, limit):
        raise httpx.ReadTimeout("Upstream timeout")

    monkeypatch.setattr(
        "app.main.search_locations",
        mock_search
    )

    response = client.get(
        "/locations/search",
        params={"q": "Richmond"}
    )

    assert response.status_code == 504


def test_location_search_upstream_failure(monkeypatch):

    async def mock_search(query, limit):
        raise httpx.ConnectError("Connection failed")

    monkeypatch.setattr(
        "app.main.search_locations",
        mock_search
    )

    response = client.get(
        "/locations/search",
        params={"q": "Richmond"}
    )

    assert response.status_code == 502
