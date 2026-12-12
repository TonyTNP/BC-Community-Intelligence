"""
Intelligent fuzzy search service for Community Compass.

Provides typo-tolerant geographic search using a
preprocessed Canadian GeoNames dataset and
Damerau-Levenshtein similarity.

Search suggestions preserve unique geographic IDs
and never automatically select a community.
"""

import json
import unicodedata

from functools import lru_cache
from pathlib import Path

from rapidfuzz import process
from rapidfuzz.distance import DamerauLevenshtein


# Search configuration.

INDEX_PATH = (
    Path(__file__).resolve().parents[1]
    / "data"
    / "canadian_communities.json"
)

MIN_QUERY_LENGTH = 4

MAX_QUERY_LENGTH = 100

DEFAULT_RESULT_LIMIT = 10

MAX_RESULT_LIMIT = 20

MIN_SIMILARITY = 0.80


def normalize_text(value: str) -> str:
    """
    Normalize geographic names for consistent
    case-insensitive and accent-insensitive matching.
    """

    value = unicodedata.normalize(
        "NFKD",
        value.casefold(),
    )

    value = "".join(
        character
        for character in value
        if not unicodedata.combining(character)
    )

    value = "".join(
        character if character.isalnum() else " "
        for character in value
    )

    return " ".join(value.split())


@lru_cache(maxsize=1)
def load_location_index() -> tuple[dict, ...]:
    """
    Load the Canadian geographic index once
    per application process.

    Subsequent searches reuse the cached dataset.
    """

    with INDEX_PATH.open(
        encoding="utf-8"
    ) as file:

        locations = json.load(file)

    if not isinstance(locations, list):
        raise ValueError(
            "Location index must contain a list."
        )

    if not locations:
        raise ValueError(
            "Location index is empty."
        )

    return tuple(locations)


@lru_cache(maxsize=1)
def build_search_candidates() -> tuple[
    tuple[str, ...],
    tuple[int, ...],
]:
    """
    Prepare normalized geographic names and their
    corresponding location record positions.

    Multiple searchable names may refer to the
    same geographic identifier.
    """

    locations = load_location_index()

    names = []
    record_positions = []

    for position, location in enumerate(locations):

        searchable_names = {
            normalize_text(location["city"]),
            normalize_text(
                location.get("ascii_name")
                or location["city"]
            ),
        }

        for name in sorted(searchable_names):

            if not name:
                continue

            names.append(name)
            record_positions.append(position)

    return tuple(names), tuple(record_positions)


def get_max_edit_distance(query: str) -> int:
    """
    Restrict the number of spelling corrections
    according to the length of the search query.
    """

    if len(query) <= 7:
        return 1

    return 2


def fuzzy_search_locations(
    query: str,
    limit: int = DEFAULT_RESULT_LIMIT,
) -> list[dict]:
    """
    Return ranked Canadian community suggestions
    for a potentially misspelled search query.

    Similarity is the primary ranking criterion.
    Population is used only as a tie-breaker.
    """

    if not 1 <= limit <= MAX_RESULT_LIMIT:
        raise ValueError(
            "Limit must be between 1 and 20"
        )

    if len(query) > MAX_QUERY_LENGTH:
        raise ValueError(
            "Search query cannot exceed 100 characters"
        )

    normalized_query = normalize_text(query)

    if len(normalized_query) < MIN_QUERY_LENGTH:
        return []

    locations = load_location_index()

    names, record_positions = (
        build_search_candidates()
    )

    max_distance = get_max_edit_distance(
        normalized_query
    )

    matches = process.extract_iter(
        normalized_query,
        names,
        scorer=DamerauLevenshtein.normalized_similarity,
        score_cutoff=MIN_SIMILARITY,
    )

    best_matches = {}

    for matched_name, similarity, index in matches:

        distance = DamerauLevenshtein.distance(
            normalized_query,
            matched_name,
        )

        if distance > max_distance:
            continue

        location = locations[
            record_positions[index]
        ]

        location_id = location["id"]

        previous_match = best_matches.get(
            location_id
        )

        if previous_match is not None:

            if (
                previous_match["similarity"]
                >= similarity
            ):
                continue

        best_matches[location_id] = {
            "id": location_id,
            "city": location["city"],
            "province": location.get("province"),
            "region": location.get("region"),
            "country": location.get("country"),
            "latitude": location["latitude"],
            "longitude": location["longitude"],
            "population": location.get("population"),
            "timezone": location.get("timezone"),
            "feature_code": location["feature_code"],
            "similarity": similarity,
            "edit_distance": distance,
        }

    ranked_results = sorted(
        best_matches.values(),
        key=lambda location: (
            -location["similarity"],
            location["edit_distance"],
            -(location["population"] or 0),
            location["city"].casefold(),
            location["id"],
        ),
    )

    return ranked_results[:limit]
