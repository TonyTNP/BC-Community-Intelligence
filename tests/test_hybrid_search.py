import httpx
import pytest

from unittest.mock import AsyncMock, Mock

from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


VANCOUVER = {
    "id": 6173331,
    "city": "Vancouver",
    "province": "British Columbia",
    "region": "Metro Vancouver Regional District",
    "country": "Canada",
    "latitude": 49.24966,
    "longitude": -123.11934,
    "population": 662248,
    "timezone": "America/Vancouver",
    "feature_code": "PPL",
}


FUZZY_VANCOUVER = {
    **VANCOUVER,
    "similarity": 8 / 9,
    "edit_distance": 1,
}


RICHMOND_BC = {
    **VANCOUVER,
    "id": 6122085,
    "city": "Richmond",
    "latitude": 49.17003,
    "longitude": -123.13683,
    "population": 209937,
    "similarity": 0.875,
    "edit_distance": 1,
}


RICHMOND_QC = {
    **VANCOUVER,
    "id": 6122078,
    "city": "Richmond",
    "province": "Quebec",
    "region": "Estrie",
    "latitude": 45.66677,
    "longitude": -72.1491,
    "population": 3232,
    "timezone": "America/Toronto",
    "similarity": 0.875,
    "edit_distance": 1,
}


@pytest.fixture
def search_services(monkeypatch):
    """
    Isolate the hybrid search endpoint from external
    APIs and the local geographic dataset.
    """

    primary = AsyncMock(return_value=[])
    fuzzy = Mock(return_value=[])

    monkeypatch.setattr(
        "app.main.search_locations",
        primary,
    )

    monkeypatch.setattr(
        "app.main.fuzzy_search_locations",
        fuzzy,
    )

    return primary, fuzzy


# ==========================================
# PRIMARY SEARCH
# ==========================================


def test_primary_search_success(search_services):

    primary, fuzzy = search_services

    primary.return_value = [VANCOUVER]

    response = client.get(
        "/locations/search",
        params={"q": "Vanc", "limit": 5},
    )

    assert response.status_code == 200

    data = response.json()

    assert data["strategy"] == "primary"
    assert data["query"] == "Vanc"
    assert data["count"] == 1
    assert data["results"][0]["id"] == 6173331

    primary.assert_awaited_once_with("Vanc", 5)

    fuzzy.assert_not_called()


def test_primary_similarity_metadata(search_services):

    primary, fuzzy = search_services

    primary.return_value = [VANCOUVER]

    response = client.get(
        "/locations/search",
        params={"q": "Vancouver"},
    )

    assert response.status_code == 200

    result = response.json()["results"][0]

    assert result["similarity"] is None
    assert result["edit_distance"] is None

    fuzzy.assert_not_called()


# ==========================================
# FUZZY FALLBACK
# ==========================================


def test_fuzzy_fallback_success(search_services):

    primary, fuzzy = search_services

    fuzzy.return_value = [FUZZY_VANCOUVER]

    response = client.get(
        "/locations/search",
        params={"q": "Vancover", "limit": 5},
    )

    assert response.status_code == 200

    data = response.json()

    assert data["strategy"] == "fuzzy"
    assert data["query"] == "Vancover"
    assert data["count"] == 1

    result = data["results"][0]

    assert result["id"] == 6173331
    assert result["city"] == "Vancouver"

    assert result["similarity"] == pytest.approx(
        8 / 9
    )

    assert result["edit_distance"] == 1

    primary.assert_awaited_once_with("Vancover", 5)

    fuzzy.assert_called_once_with("Vancover", 5)


def test_multiple_fuzzy_matches(search_services):

    primary, fuzzy = search_services

    fuzzy.return_value = [
        RICHMOND_BC,
        RICHMOND_QC,
    ]

    response = client.get(
        "/locations/search",
        params={"q": "Richmod"},
    )

    assert response.status_code == 200

    data = response.json()

    assert data["strategy"] == "fuzzy"
    assert data["count"] == 2

    assert [
        result["id"]
        for result in data["results"]
    ] == [
        6122085,
        6122078,
    ]

    assert [
        result["province"]
        for result in data["results"]
    ] == [
        "British Columbia",
        "Quebec",
    ]


def test_no_matching_communities(search_services):

    primary, fuzzy = search_services

    response = client.get(
        "/locations/search",
        params={"q": "xyzabc123"},
    )

    assert response.status_code == 200

    assert response.json() == {
        "query": "xyzabc123",
        "count": 0,
        "results": [],
        "strategy": "none",
    }

    primary.assert_awaited_once_with(
        "xyzabc123", 10
    )

    fuzzy.assert_called_once_with(
        "xyzabc123", 10
    )


def test_query_normalization(search_services):

    primary, fuzzy = search_services

    fuzzy.return_value = [FUZZY_VANCOUVER]

    response = client.get(
        "/locations/search",
        params={"q": "  Vancover  "},
    )

    assert response.status_code == 200

    assert response.json()["query"] == "Vancover"

    primary.assert_awaited_once_with(
        "Vancover", 10
    )

    fuzzy.assert_called_once_with(
        "Vancover", 10
    )


# ==========================================
# UPSTREAM FAILURE HANDLING
# ==========================================


@pytest.mark.parametrize(
    "exception, expected_status",
    [
        (
            httpx.ReadTimeout("Timed out"),
            504,
        ),
        (
            httpx.ConnectError("Connection failed"),
            502,
        ),
    ],
)
def test_primary_service_failure(
    search_services,
    exception,
    expected_status,
):

    primary, fuzzy = search_services

    primary.side_effect = exception

    response = client.get(
        "/locations/search",
        params={"q": "Vancouver"},
    )

    assert response.status_code == expected_status

    primary.assert_awaited_once()

    fuzzy.assert_not_called()


# ==========================================
# LOCAL SEARCH FAILURE HANDLING
# ==========================================


@pytest.mark.parametrize(
    "exception",
    [
        FileNotFoundError("Missing index"),
        ValueError("Invalid index"),
        KeyError("Missing geographic field"),
        TypeError("Invalid record structure"),
    ],
)
def test_fuzzy_service_failure(
    search_services,
    exception,
):

    primary, fuzzy = search_services

    fuzzy.side_effect = exception

    response = client.get(
        "/locations/search",
        params={"q": "Vancover"},
    )

    assert response.status_code == 503

    assert response.json()["detail"] == (
        "Intelligent location search "
        "is temporarily unavailable"
    )

    primary.assert_awaited_once()

    fuzzy.assert_called_once()


def test_invalid_fuzzy_response(search_services):

    primary, fuzzy = search_services

    fuzzy.return_value = [
        {
            **FUZZY_VANCOUVER,
            "similarity": 1.5,
        }
    ]

    response = client.get(
        "/locations/search",
        params={"q": "Vancover"},
    )

    assert response.status_code == 503


# ==========================================
# REQUEST VALIDATION
# ==========================================


@pytest.mark.parametrize(
    "params",
    [
        {},
        {"q": "V"},
        {"q": "  "},
        {"q": "a" * 101},
        {"q": "Vancouver", "limit": 0},
        {"q": "Vancouver", "limit": 21},
    ],
)
def test_invalid_search_parameters(
    search_services,
    params,
):

    primary, fuzzy = search_services

    response = client.get(
        "/locations/search",
        params=params,
    )

    assert response.status_code == 422

    primary.assert_not_called()
    fuzzy.assert_not_called()
