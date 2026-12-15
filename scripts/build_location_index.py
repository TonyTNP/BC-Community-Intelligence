"""
Build the Canadian geographic search index.

Transforms the raw GeoNames Canadian country extract
into a compact JSON dataset for intelligent community
search and geographic disambiguation.

Data source:
https://download.geonames.org/export/dump/CA.zip

Attribution:
GeoNames - https://www.geonames.org/
"""

import csv
import json

from collections import Counter
from pathlib import Path


# Resolve paths independently of the working directory.

PROJECT_ROOT = Path(__file__).resolve().parents[1]

SOURCE_FILE = PROJECT_ROOT / "data" / "raw" / "CA.txt"

OUTPUT_FILE = (
    PROJECT_ROOT
    / "app"
    / "data"
    / "canadian_communities.json"
)


PROVINCES = {
    "01": "Alberta",
    "02": "British Columbia",
    "03": "Manitoba",
    "04": "New Brunswick",
    "05": "Newfoundland and Labrador",
    "07": "Nova Scotia",
    "08": "Ontario",
    "09": "Prince Edward Island",
    "10": "Quebec",
    "11": "Saskatchewan",
    "12": "Yukon",
    "13": "Northwest Territories",
    "14": "Nunavut",
}


EXCLUDED_FEATURE_CODES = {
    "PPLH",
    "PPLQ",
    "PPLW",
}


def parse_location(row: list[str]) -> dict | None:
    """
    Convert an eligible GeoNames record into a
    Community Compass geographic search record.
    """

    if len(row) != 19:
        return None

    country_code = row[8]
    feature_class = row[6]
    feature_code = row[7]

    if country_code != "CA":
        return None

    if feature_class != "P":
        return None

    if not feature_code.startswith("PPL"):
        return None

    if feature_code in EXCLUDED_FEATURE_CODES:
        return None

    try:
        location_id = int(row[0])
        latitude = float(row[4])
        longitude = float(row[5])
        population = int(row[14] or 0)

    except ValueError:
        return None

    city = row[1].strip()

    if location_id <= 0 or not city:
        return None

    if not -90 <= latitude <= 90:
        return None

    if not -180 <= longitude <= 180:
        return None

    if population < 0:
        return None

    return {
        "id": location_id,
        "city": city,
        "ascii_name": row[2].strip() or city,
        "province": PROVINCES.get(row[10]),
        "region": None,
        "country": "Canada",
        "latitude": latitude,
        "longitude": longitude,
        "population": population,
        "timezone": row[17] or None,
        "feature_code": feature_code,
    }


def build_location_index() -> None:
    """
    Extract, transform and persist Canadian
    geographic search records.
    """

    if not SOURCE_FILE.is_file():
        raise FileNotFoundError(
            f"Source dataset not found: {SOURCE_FILE}"
        )

    locations = []
    seen_ids = set()

    total_records = 0
    rejected_records = 0
    duplicate_records = 0

    with SOURCE_FILE.open(
        encoding="utf-8"
    ) as source:

        reader = csv.reader(
            source,
            delimiter="\t",
            quoting=csv.QUOTE_NONE,
        )

        for row in reader:

            total_records += 1

            location = parse_location(row)

            if location is None:
                rejected_records += 1
                continue

            location_id = location["id"]

            if location_id in seen_ids:
                duplicate_records += 1
                continue

            seen_ids.add(location_id)
            locations.append(location)

    if not locations:
        raise ValueError(
            "No valid Canadian communities were found."
        )

    # Ensure reproducible ordering.

    locations.sort(
        key=lambda location: (
            location["city"].casefold(),
            location["province"] or "",
            location["id"],
        )
    )

    OUTPUT_FILE.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    # Write to a temporary file before replacing
    # the existing index.

    temporary_file = OUTPUT_FILE.with_suffix(
        ".json.tmp"
    )

    with temporary_file.open(
        "w",
        encoding="utf-8",
    ) as output:

        json.dump(
            locations,
            output,
            ensure_ascii=False,
            separators=(",", ":"),
            allow_nan=False,
        )

    temporary_file.replace(OUTPUT_FILE)

    province_counts = Counter(
        location["province"] or "Unknown"
        for location in locations
    )

    output_size = OUTPUT_FILE.stat().st_size

    reduction = (
        1 - len(locations) / total_records
    ) * 100

    print("\n=== LOCATION INDEX BUILD COMPLETE ===")

    print(f"Source records: {total_records:,}")
    print(f"Rejected records: {rejected_records:,}")
    print(f"Duplicate IDs: {duplicate_records:,}")
    print(f"Indexed communities: {len(locations):,}")
    print(f"Record reduction: {reduction:.2f}%")

    print(
        f"Index size: "
        f"{output_size / (1024 ** 2):.2f} MiB"
    )

    print(f"Output: {OUTPUT_FILE}")

    print("\n=== PROVINCIAL DISTRIBUTION ===")

    for province, count in province_counts.most_common():
        print(f"{province:30} {count:>7,}")


if __name__ == "__main__":
    build_location_index()
