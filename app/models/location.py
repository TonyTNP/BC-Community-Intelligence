from typing import Literal

from pydantic import BaseModel, Field


class LocationSuggestion(BaseModel):

    id: int = Field(gt=0)

    city: str = Field(min_length=1)

    province: str | None = None

    region: str | None = None

    country: str | None = None

    latitude: float = Field(
        ge=-90,
        le=90,
    )

    longitude: float = Field(
        ge=-180,
        le=180,
    )

    population: int | None = Field(
        default=None,
        ge=0,
    )

    timezone: str | None = None

    feature_code: str

    similarity: float | None = Field(
        default=None,
        ge=0,
        le=1,
    )

    edit_distance: int | None = Field(
        default=None,
        ge=0,
    )


class LocationSearchResponse(BaseModel):

    query: str

    count: int = Field(ge=0)

    results: list[LocationSuggestion] = Field(
        default_factory=list
    )

    strategy: Literal[
        "primary",
        "fuzzy",
        "none",
    ] = "primary"
