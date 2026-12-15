import json

import pytest

from scripts import build_location_index as builder


def make_row(**overrides):
    """
    Construct a valid 19-field GeoNames record.
    """

    fields = {
        "id": "6173331",
        "name": "Vancouver",
        "ascii_name": "Vancouver",
        "alternate_names": "",
        "latitude": "49.24966",
        "longitude": "-123.11934",
        "feature_class": "P",
        "feature_code": "PPL",
        "country_code": "CA",
        "alternate_countries": "",
        "admin1": "02",
        "admin2": "",
        "admin3": "",
        "admin4": "",
        "population": "662248",
        "elevation": "",
        "dem": "70",
        "timezone": "America/Vancouver",
        "modified": "2026-01-01",
    }

    fields.update(overrides)

    return list(fields.values())


def test_valid_location():

    result = builder.parse_location(make_row())

    assert result["id"] == 6173331
    assert result["city"] == "Vancouver"
    assert result["province"] == "British Columbia"
    assert result["country"] == "Canada"
    assert result["population"] == 662248
    assert result["latitude"] == 49.24966
    assert result["longitude"] == -123.11934


@pytest.mark.parametrize(
    "feature_code",
    ["PPLH", "PPLQ", "PPLW"],
)
def test_excluded_feature_codes(feature_code):

    row = make_row(feature_code=feature_code)

    assert builder.parse_location(row) is None


@pytest.mark.parametrize(
    "feature_code",
    ["PPL", "PPLL", "PPLX", "PPLA", "PPLC"],
)
def test_supported_feature_codes(feature_code):

    row = make_row(feature_code=feature_code)

    assert builder.parse_location(row) is not None


def test_non_canadian_location():

    row = make_row(country_code="US")

    assert builder.parse_location(row) is None


def test_non_populated_feature_class():

    row = make_row(feature_class="H")

    assert builder.parse_location(row) is None


def test_non_populated_feature_code():

    row = make_row(feature_code="AIRP")

    assert builder.parse_location(row) is None


def test_invalid_field_count():

    row = make_row()[:-1]

    assert builder.parse_location(row) is None


@pytest.mark.parametrize(
    "overrides",
    [
        {"id": "invalid"},
        {"id": "0"},
        {"id": "-1"},
        {"latitude": "invalid"},
        {"latitude": "91"},
        {"latitude": "nan"},
        {"longitude": "-181"},
        {"population": "-1"},
        {"population": "invalid"},
        {"name": "   "},
    ],
)
def test_invalid_geographic_data(overrides):

    row = make_row(**overrides)

    assert builder.parse_location(row) is None


def test_missing_province():

    result = builder.parse_location(
        make_row(admin1="")
    )

    assert result is not None
    assert result["province"] is None


def test_missing_population():

    result = builder.parse_location(
        make_row(population="")
    )

    assert result["population"] == 0


def test_missing_ascii_name():

    result = builder.parse_location(
        make_row(
            name="Montréal",
            ascii_name="",
        )
    )

    assert result["ascii_name"] == "Montréal"


def test_accented_community_name():

    result = builder.parse_location(
        make_row(
            name="Montréal",
            ascii_name="Montreal",
            admin1="10",
        )
    )

    assert result["city"] == "Montréal"
    assert result["ascii_name"] == "Montreal"
    assert result["province"] == "Quebec"


def test_index_generation(
    tmp_path,
    monkeypatch,
):

    source = tmp_path / "CA.txt"

    output = tmp_path / "communities.json"

    rows = [
        make_row(
            id="6122085",
            name="Richmond",
            ascii_name="Richmond",
            admin1="02",
        ),
        make_row(
            id="6122078",
            name="Richmond",
            ascii_name="Richmond",
            admin1="10",
        ),
        make_row(
            id="6122085",
            name="Richmond",
            ascii_name="Richmond",
            admin1="02",
        ),
        make_row(
            id="999",
            feature_code="PPLH",
        ),
    ]

    source.write_text(
        "\n".join(
            "\t".join(row)
            for row in rows
        ),
        encoding="utf-8",
    )

    monkeypatch.setattr(
        builder,
        "SOURCE_FILE",
        source,
    )

    monkeypatch.setattr(
        builder,
        "OUTPUT_FILE",
        output,
    )

    builder.build_location_index()

    locations = json.loads(
        output.read_text(encoding="utf-8")
    )

    assert len(locations) == 2

    assert {
        location["id"]
        for location in locations
    } == {
        6122085,
        6122078,
    }

    assert not output.with_suffix(
        ".json.tmp"
    ).exists()

    # Verify reproducible output.

    first_output = output.read_bytes()

    builder.build_location_index()

    assert output.read_bytes() == first_output


def test_missing_source_file(
    tmp_path,
    monkeypatch,
):

    monkeypatch.setattr(
        builder,
        "SOURCE_FILE",
        tmp_path / "missing.txt",
    )

    with pytest.raises(FileNotFoundError):
        builder.build_location_index()


def test_empty_valid_dataset(
    tmp_path,
    monkeypatch,
):

    source = tmp_path / "CA.txt"

    source.write_text(
        "\t".join(
            make_row(feature_code="PPLH")
        ),
        encoding="utf-8",
    )

    monkeypatch.setattr(
        builder,
        "SOURCE_FILE",
        source,
    )

    monkeypatch.setattr(
        builder,
        "OUTPUT_FILE",
        tmp_path / "communities.json",
    )

    with pytest.raises(ValueError):
        builder.build_location_index()
