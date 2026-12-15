import json

import pytest

from app.services import fuzzy_search as service


def make_location(
    location_id,
    city,
    province="British Columbia",
    population=1000,
    **overrides,
):
    location = {
        "id": location_id,
        "city": city,
        "ascii_name": city,
        "province": province,
        "region": None,
        "country": "Canada",
        "latitude": 49.0,
        "longitude": -123.0,
        "population": population,
        "timezone": "America/Vancouver",
        "feature_code": "PPL",
    }

    location.update(overrides)

    return location


@pytest.fixture
def search_index(tmp_path, monkeypatch):
    """
    Provide a controlled geographic dataset without
    relying on external APIs or production data.
    """

    locations = [
        make_location(
            6173331,
            "Vancouver",
            population=662248,
        ),
        make_location(
            6174041,
            "Victoria",
            population=91867,
        ),
        make_location(
            5913490,
            "Calgary",
            province="Alberta",
            population=1306784,
        ),
        make_location(
            6167865,
            "Toronto",
            province="Ontario",
            population=2794356,
        ),
        make_location(
            6122085,
            "Richmond",
            population=209937,
        ),
        make_location(
            6122078,
            "Richmond",
            province="Quebec",
            population=3232,
        ),
        make_location(
            6077243,
            "Montréal",
            province="Quebec",
            ascii_name="Montreal",
            population=1762949,
        ),
        make_location(
            900000001,
            "Vancover",
            population=50,
        ),
        make_location(
            900000002,
            "Kelowna",
            population=144576,
        ),
        make_location(
            900000003,
            "Testville",
            ascii_name="Testvil",
        ),
    ]

    index_path = tmp_path / "communities.json"

    index_path.write_text(
        json.dumps(
            locations,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    monkeypatch.setattr(
        service,
        "INDEX_PATH",
        index_path,
    )

    service.build_search_candidates.cache_clear()
    service.load_location_index.cache_clear()

    yield locations

    service.build_search_candidates.cache_clear()
    service.load_location_index.cache_clear()


# ==========================================
# INPUT NORMALIZATION
# ==========================================


@pytest.mark.parametrize(
    "value, expected",
    [
        ("VANCOUVER", "vancouver"),
        ("  Victoria  ", "victoria"),
        ("Montréal", "montreal"),
        ("Québec", "quebec"),
        ("Prince   George", "prince george"),
        ("Trois-Rivières", "trois rivieres"),
        ("", ""),
        ("   ", ""),
        ("!!!", ""),
    ],
)
def test_normalize_text(value, expected):
    assert service.normalize_text(value) == expected


# ==========================================
# SPELLING CORRECTIONS
# ==========================================


@pytest.mark.parametrize(
    "query, expected_id",
    [
        ("Victora", 6174041),
        ("Calgry", 5913490),
        ("Tornto", 6167865),
        ("Vancovuer", 6173331),
        ("Vancouuver", 6173331),
        ("Vancouvar", 6173331),
        ("Kelona", 900000002),
        ("Montral", 6077243),
    ],
)
def test_spelling_corrections(
    search_index,
    query,
    expected_id,
):
    results = service.fuzzy_search_locations(query)

    assert results
    assert results[0]["id"] == expected_id
    assert results[0]["edit_distance"] == 1
    assert results[0]["similarity"] >= 0.80


def test_missing_letter_in_vancouver(search_index):

    results = service.fuzzy_search_locations(
        "Vancover"
    )

    vancouver = next(
        result
        for result in results
        if result["id"] == 6173331
    )

    assert vancouver["edit_distance"] == 1

    assert vancouver["similarity"] == pytest.approx(
        8 / 9
    )


# ==========================================
# GEOGRAPHIC IDENTITY AND RANKING
# ==========================================


def test_duplicate_community_names(search_index):

    results = service.fuzzy_search_locations(
        "Richmond"
    )

    richmond_ids = {
        result["id"]
        for result in results
        if result["city"] == "Richmond"
    }

    assert richmond_ids == {
        6122085,
        6122078,
    }


def test_population_breaks_similarity_tie(
    search_index,
):

    results = service.fuzzy_search_locations(
        "Richmond"
    )

    assert results[0]["id"] == 6122085
    assert results[1]["id"] == 6122078

    assert results[0]["similarity"] == 1.0
    assert results[1]["similarity"] == 1.0


def test_similarity_outweighs_population(
    search_index,
):

    results = service.fuzzy_search_locations(
        "Vancover"
    )

    assert results[0]["id"] == 900000001
    assert results[0]["similarity"] == 1.0

    assert results[0]["population"] == 50

    assert any(
        result["id"] == 6173331
        for result in results
    )


def test_multiple_names_do_not_duplicate_id(
    search_index,
):

    results = service.fuzzy_search_locations(
        "Testville"
    )

    matching_ids = [
        result["id"]
        for result in results
        if result["id"] == 900000003
    ]

    assert matching_ids == [900000003]


def test_accent_insensitive_matching(search_index):

    results = service.fuzzy_search_locations(
        "Montreal"
    )

    assert results[0]["id"] == 6077243
    assert results[0]["similarity"] == 1.0


def test_result_limit(search_index):

    results = service.fuzzy_search_locations(
        "Richmond",
        limit=1,
    )

    assert len(results) == 1
    assert results[0]["id"] == 6122085


def test_deterministic_results(search_index):

    first = service.fuzzy_search_locations(
        "Richmond"
    )

    second = service.fuzzy_search_locations(
        "Richmond"
    )

    assert first == second


# ==========================================
# QUERY VALIDATION AND FILTERING
# ==========================================


@pytest.mark.parametrize(
    "query",
    [
        "",
        " ",
        "Va",
        "Van",
        "!!!",
        "xyzabc123",
        "Vancvr",
    ],
)
def test_no_matching_suggestions(
    search_index,
    query,
):
    assert service.fuzzy_search_locations(query) == []


@pytest.mark.parametrize(
    "limit",
    [0, -1, 21],
)
def test_invalid_result_limit(
    search_index,
    limit,
):
    with pytest.raises(ValueError):
        service.fuzzy_search_locations(
            "Vancouver",
            limit=limit,
        )


def test_query_exceeds_maximum_length(search_index):

    with pytest.raises(ValueError):
        service.fuzzy_search_locations("a" * 101)


@pytest.mark.parametrize(
    "query, expected",
    [
        ("abcd", 1),
        ("abcdefg", 1),
        ("abcdefgh", 2),
        ("vancouver", 2),
    ],
)
def test_maximum_edit_distance(query, expected):

    assert service.get_max_edit_distance(
        query
    ) == expected


# ==========================================
# CACHE BEHAVIOR
# ==========================================


def test_location_index_cache(search_index):

    first = service.load_location_index()
    second = service.load_location_index()

    assert first is second

    cache = service.load_location_index.cache_info()

    assert cache.misses == 1
    assert cache.hits == 1


def test_search_candidate_cache(search_index):

    first = service.build_search_candidates()
    second = service.build_search_candidates()

    assert first is second

    cache = (
        service.build_search_candidates.cache_info()
    )

    assert cache.misses == 1
    assert cache.hits == 1


def test_missing_index_file(
    search_index,
    tmp_path,
    monkeypatch,
):

    monkeypatch.setattr(
        service,
        "INDEX_PATH",
        tmp_path / "missing.json",
    )

    with pytest.raises(FileNotFoundError):
        service.load_location_index()


@pytest.mark.parametrize(
    "payload",
    [
        [],
        {},
    ],
)
def test_invalid_index_structure(
    search_index,
    payload,
):

    service.INDEX_PATH.write_text(
        json.dumps(payload),
        encoding="utf-8",
    )

    with pytest.raises(ValueError):
        service.load_location_index()
