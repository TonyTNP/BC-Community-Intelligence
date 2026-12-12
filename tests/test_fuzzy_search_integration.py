import pytest

from app.services.fuzzy_search import (
    fuzzy_search_locations,
    load_location_index,
)


@pytest.mark.parametrize(
    "query, expected_city",
    [
        ("Vancover", "Vancouver"),
        ("Victora", "Victoria"),
        ("Calgry", "Calgary"),
        ("Tornto", "Toronto"),
        ("Edmnton", "Edmonton"),
        ("Kelona", "Kelowna"),
        ("Vancovuer", "Vancouver"),
    ],
)
def test_real_community_corrections(
    query,
    expected_city,
):

    results = fuzzy_search_locations(
        query,
        limit=20,
    )

    assert any(
        result["city"].casefold()
        == expected_city.casefold()
        for result in results
    )


def test_real_index_integrity():

    locations = load_location_index()

    ids = [
        location["id"]
        for location in locations
    ]

    assert len(locations) > 20000
    assert len(ids) == len(set(ids))

    assert all(
        location["country"] == "Canada"
        for location in locations
    )


def test_real_richmond_disambiguation():

    results = fuzzy_search_locations(
        "Richmond",
        limit=20,
    )

    ids = {
        result["id"]
        for result in results
    }

    assert 6122085 in ids
    assert 6122078 in ids


def test_real_dataset_rejects_nonsense():

    assert fuzzy_search_locations(
        "xyzabc123"
    ) == []


def test_real_vancouver_identity():

    results = fuzzy_search_locations(
        "Vancover",
        limit=20,
    )

    vancouver = next(
        result
        for result in results
        if result["id"] == 6173331
    )

    assert vancouver["province"] == "British Columbia"

    assert vancouver["latitude"] == pytest.approx(
        49.24966
    )

    assert vancouver["longitude"] == pytest.approx(
        -123.11934
    )
