"""
Advanced fuzzy-search edge-case tests for Community Compass.

Verify geographic alias deduplication, normalized name
validation, edit-distance enforcement and best-match
selection using deterministic geographic datasets.
"""

import pytest

from app.services import fuzzy_search as service


# ==========================================
# GEOGRAPHIC TEST DATA FACTORY
# ==========================================

def create_location(
    location_id=101,
    city="Vancouver",
    ascii_name=None,
    population=100000,
):

    return {
        "id": location_id,
        "city": city,
        "ascii_name": ascii_name,
        "province": "British Columbia",
        "region": "Test Region",
        "country": "Canada",
        "latitude": 49.24966,
        "longitude": -123.11934,
        "population": population,
        "timezone": "America/Vancouver",
        "feature_code": "PPL",
    }


# ==========================================
# CACHE ISOLATION
# ==========================================

@pytest.fixture(autouse=True)
def isolate_search_cache():

    service.load_location_index.cache_clear()
    service.build_search_candidates.cache_clear()

    yield

    service.load_location_index.cache_clear()
    service.build_search_candidates.cache_clear()


@pytest.fixture
def install_locations(monkeypatch):

    def install(*locations):

        monkeypatch.setattr(
            service,
            "load_location_index",
            lambda: tuple(locations),
        )

        service.build_search_candidates.cache_clear()

    return install


# ==========================================
# EMPTY NORMALIZED GEOGRAPHIC NAMES
# ==========================================

@pytest.mark.parametrize(
    "invalid_name",
    [
        "",
        " ",
        "   ",
        "---",
        "...",
        "!!!",
        "@#$%",
    ],
)
def test_empty_normalized_names_are_excluded(
    install_locations,
    invalid_name,
):

    install_locations(
        create_location(
            location_id=101,
            city=invalid_name,
            ascii_name=invalid_name,
        ),
        create_location(
            location_id=102,
            city="Victoria",
        ),
    )

    names, positions = (
        service.build_search_candidates()
    )

    assert names == ("victoria",)

    assert positions == (1,)


def test_valid_alias_survives_empty_primary_name(
    install_locations,
):

    install_locations(
        create_location(
            city="---",
            ascii_name="Victoria",
        ),
    )

    names, positions = (
        service.build_search_candidates()
    )

    assert names == ("victoria",)

    assert positions == (0,)


def test_valid_primary_name_survives_invalid_alias(
    install_locations,
):

    install_locations(
        create_location(
            city="Victoria",
            ascii_name="!!!",
        ),
    )

    names, positions = (
        service.build_search_candidates()
    )

    assert names == ("victoria",)

    assert positions == (0,)


def test_all_normalized_names_empty(
    install_locations,
):

    install_locations(
        create_location(
            city="---",
            ascii_name="...",
        ),
    )

    names, positions = (
        service.build_search_candidates()
    )

    assert names == ()
    assert positions == ()

    assert (
        service.fuzzy_search_locations("Victoria")
        == []
    )


# ==========================================
# MAXIMUM EDIT DISTANCE ENFORCEMENT
# ==========================================

@pytest.mark.parametrize(
    "query,candidate",
    [
        (
            "abcdefghijklmnopqrst",
            "abcdefghijklmnopqrstuvw",
        ),
        (
            "abcdefghijklmno",
            "xbcdyfghzjklmno",
        ),
        (
            "abcdefghijklmnopqrst",
            "xbcdxfghxjklmnopqrst",
        ),
    ],
)

def test_similarity_does_not_override_edit_distance(
    install_locations,
    query,
    candidate,
):

    install_locations(
        create_location(city=candidate),
    )

    similarity = (
        service.DamerauLevenshtein
        .normalized_similarity(query, candidate)
    )

    distance = (
        service.DamerauLevenshtein
        .distance(query, candidate)
    )

    assert similarity >= service.MIN_SIMILARITY

    assert (
        distance
        > service.get_max_edit_distance(query)
    )

    results = service.fuzzy_search_locations(
        query
    )

    assert results == []


def test_excessive_distance_does_not_hide_valid_match(
    install_locations,
):

    query = "abcdefghijklmno"

    install_locations(
        create_location(
            location_id=101,
            city="xbcdyfghzjklmno",
        ),
        create_location(
            location_id=102,
            city=query,
        ),
    )

    results = service.fuzzy_search_locations(
        query
    )

    assert len(results) == 1
    assert results[0]["id"] == 102
    assert results[0]["similarity"] == 1.0
    assert results[0]["edit_distance"] == 0


# ==========================================
# BEST MATCH REPLACEMENT
# ==========================================

def test_stronger_alias_replaces_weaker_match(
    install_locations,
):

    install_locations(
        create_location(
            city="Vancouvar",
            ascii_name="Vancouver",
        ),
    )

    names, positions = (
        service.build_search_candidates()
    )

    assert names == (
        "vancouvar",
        "vancouver",
    )

    assert positions == (0, 0)

    results = service.fuzzy_search_locations(
        "Vancouver"
    )

    assert len(results) == 1

    assert results[0]["id"] == 101
    assert results[0]["similarity"] == 1.0
    assert results[0]["edit_distance"] == 0

    # Preserve the original geographic display name.
    assert results[0]["city"] == "Vancouvar"


def test_weaker_alias_does_not_replace_stronger_match(
    install_locations,
):

    install_locations(
        create_location(
            city="Vancouver",
            ascii_name="Vancouvfr",
        ),
    )

    names, positions = (
        service.build_search_candidates()
    )

    assert names == (
        "vancouver",
        "vancouvfr",
    )

    assert positions == (0, 0)

    results = service.fuzzy_search_locations(
        "Vancouver"
    )

    assert len(results) == 1

    assert results[0]["id"] == 101
    assert results[0]["similarity"] == 1.0
    assert results[0]["edit_distance"] == 0


def test_equal_similarity_does_not_duplicate_location(
    install_locations,
):

    install_locations(
        create_location(
            city="Vancouvar",
            ascii_name="Vancouvfr",
        ),
    )

    results = service.fuzzy_search_locations(
        "Vancouver"
    )

    assert len(results) == 1
    assert results[0]["id"] == 101
    assert results[0]["edit_distance"] == 1

    assert results[0]["similarity"] == pytest.approx(
        8 / 9
    )


# ==========================================
# GEOGRAPHIC IDENTITY PRESERVATION
# ==========================================

def test_distinct_ids_with_same_name_are_preserved(
    install_locations,
):

    install_locations(
        create_location(
            location_id=101,
            city="Richmond",
            population=200000,
        ),
        create_location(
            location_id=102,
            city="Richmond",
            population=5000,
        ),
    )

    results = service.fuzzy_search_locations(
        "Richmond"
    )

    assert len(results) == 2

    assert [
        result["id"]
        for result in results
    ] == [101, 102]


def test_alias_deduplication_preserves_distinct_ids(
    install_locations,
):

    install_locations(
        create_location(
            location_id=101,
            city="Vancouvar",
            ascii_name="Vancouver",
        ),
        create_location(
            location_id=102,
            city="Vancouver",
            ascii_name="Vancouvfr",
        ),
    )

    results = service.fuzzy_search_locations(
        "Vancouver"
    )

    assert len(results) == 2

    assert {
        result["id"]
        for result in results
    } == {101, 102}

    assert all(
        result["similarity"] == 1.0
        for result in results
    )

    assert all(
        result["edit_distance"] == 0
        for result in results
    )


# ==========================================
# NORMALIZATION AND ALIAS CONSISTENCY
# ==========================================

@pytest.mark.parametrize(
    "city,ascii_name,query",
    [
        ("Québec", "Quebec", "Quebec"),
        ("Montréal", "Montreal", "Montreal"),
        ("VICTORIA", "Victoria", "victoria"),
        ("Saint-John", "Saint John", "Saint John"),
    ],
)
def test_equivalent_normalized_aliases_are_unique(
    install_locations,
    city,
    ascii_name,
    query,
):

    install_locations(
        create_location(
            city=city,
            ascii_name=ascii_name,
        ),
    )

    names, positions = (
        service.build_search_candidates()
    )

    assert len(names) == 1
    assert positions == (0,)

    results = service.fuzzy_search_locations(
        query
    )

    assert len(results) == 1

    assert results[0]["city"] == city
    assert results[0]["id"] == 101
    assert results[0]["similarity"] == 1.0
    assert results[0]["edit_distance"] == 0


# ==========================================
# RESULT LIMIT AFTER DEDUPLICATION
# ==========================================

@pytest.mark.parametrize(
    "limit",
    [1, 2, 3, 10, 20],
)
def test_result_limit_applies_to_unique_locations(
    install_locations,
    limit,
):

    install_locations(
        create_location(
            location_id=101,
            city="Vancouvar",
            ascii_name="Vancouver",
            population=200000,
        ),
        create_location(
            location_id=102,
            city="Vancouver",
            ascii_name="Vancouvfr",
            population=100000,
        ),
        create_location(
            location_id=103,
            city="Vancouver",
            population=50000,
        ),
    )

    results = service.fuzzy_search_locations(
        "Vancouver",
        limit=limit,
    )

    expected_count = min(limit, 3)

    assert len(results) == expected_count

    ids = [
        result["id"]
        for result in results
    ]

    assert len(ids) == len(set(ids))

    assert ids == [
        101,
        102,
        103,
    ][:expected_count]