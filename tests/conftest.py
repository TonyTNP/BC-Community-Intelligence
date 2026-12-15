"""Shared backend test fixtures."""

import pytest

from app.clients import weather


@pytest.fixture(autouse=True)
def isolate_weather_cooldown():
    """Isolate weather cooldown state between tests."""

    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(
            weather,
            "_cooldown_until",
            0.0,
            raising=False,
        )

        yield
