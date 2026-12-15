"""Behavioural tests for weather API rate-limit protection."""

import httpx
import pytest

from app.clients import weather


LATITUDE = 49.24966
LONGITUDE = -123.11934


@pytest.fixture
def mock_weather_http(monkeypatch):
    """Mock HTTP retrieval without contacting Open-Meteo."""

    original_client = httpx.AsyncClient

    def install(handler):
        transport = httpx.MockTransport(handler)

        def client_factory(*args, **kwargs):
            kwargs["transport"] = transport

            return original_client(*args, **kwargs)

        monkeypatch.setattr(
            weather.httpx,
            "AsyncClient",
            client_factory,
        )

    return install


@pytest.fixture
def rate_limit_requests(mock_weather_http):
    """Capture requests and simulate upstream HTTP 429."""

    requests = []

    def handler(request):
        requests.append(request)

        return httpx.Response(
            429,
            json={"error": True},
        )

    mock_weather_http(handler)

    return requests


@pytest.mark.asyncio
async def test_rate_limit_does_not_retry_immediately(
    rate_limit_requests,
):
    current, forecast = await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(rate_limit_requests) == 1

    assert current == {
        "status": "unavailable",
        "error": "Weather service returned HTTP 429",
    }

    assert forecast == {
        "status": "unavailable",
        "error": "Forecast service returned HTTP 429",
    }


@pytest.mark.asyncio
async def test_rate_limit_suppresses_next_combined_request(
    rate_limit_requests,
):
    await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    current, forecast = await weather.get_weather_and_forecast(
        48.43,
        -123.37,
    )

    assert len(rate_limit_requests) == 1

    assert current["status"] == "unavailable"
    assert forecast["status"] == "unavailable"


@pytest.mark.asyncio
async def test_rate_limit_shared_with_standalone_weather(
    rate_limit_requests,
):
    await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    current = await weather.get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert len(rate_limit_requests) == 1
    assert current["status"] == "unavailable"


@pytest.mark.asyncio
async def test_rate_limit_shared_with_standalone_forecast(
    rate_limit_requests,
):
    await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    forecast = await weather.get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(rate_limit_requests) == 1
    assert forecast["status"] == "unavailable"


@pytest.mark.asyncio
async def test_server_error_does_not_activate_cooldown(
    mock_weather_http,
):
    requests = []

    def handler(request):
        requests.append(request)

        return httpx.Response(
            500,
            json={"error": True},
        )

    mock_weather_http(handler)

    for _ in range(2):
        current, forecast = (
            await weather.get_weather_and_forecast(
                LATITUDE,
                LONGITUDE,
            )
        )

        assert current["status"] == "unavailable"
        assert forecast["status"] == "unavailable"

    assert len(requests) == 2


# ==========================================
# DETERMINISTIC COOLDOWN TIMING
# ==========================================


class FakeClock:
    """Provide controllable monotonic and wall-clock time."""

    def __init__(self):
        self.monotonic_now = 1000.0
        self.wall_now = 1800000000.0

    def monotonic(self):
        return self.monotonic_now

    def time(self):
        return self.wall_now

    def advance(self, seconds):
        self.monotonic_now += seconds
        self.wall_now += seconds


@pytest.fixture
def fake_clock(monkeypatch):
    """Inject a fake clock without changing asyncio's clock."""

    clock = FakeClock()

    monkeypatch.setattr(
        weather,
        "_monotonic",
        clock.monotonic,
        raising=False,
    )

    monkeypatch.setattr(
        weather,
        "_wall_time",
        clock.time,
        raising=False,
    )

    return clock


def successful_weather_payload():
    """Return valid weather and forecast measurements."""

    return {
        "current": {
            "temperature_2m": 7.2,
            "wind_speed_10m": 12.5,
            "weather_code": 3,
        },
        "daily": {
            "time": [
                "2026-12-11",
                "2026-12-12",
                "2026-12-13",
                "2026-12-14",
                "2026-12-15",
                "2026-12-16",
                "2026-12-17",
            ],
            "temperature_2m_max": [
                8.0, 9.0, 7.0, 6.0, 8.0, 9.0, 10.0,
            ],
        },
    }


@pytest.fixture
def throttled_then_success(mock_weather_http):
    """Return HTTP 429 once, then successful responses."""

    def install(headers=None):
        requests = []

        def handler(request):
            requests.append(request)

            if len(requests) == 1:
                return httpx.Response(
                    429,
                    headers=headers or {},
                    json={"error": True},
                )

            return httpx.Response(
                200,
                json=successful_weather_payload(),
            )

        mock_weather_http(handler)

        return requests

    return install


async def assert_cooldown_boundary(
    requests,
    fake_clock,
    duration,
):
    """Verify suppression immediately before expiry and recovery."""

    current, forecast = await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 1

    assert current == {
        "status": "unavailable",
        "error": "Weather service returned HTTP 429",
    }

    assert forecast == {
        "status": "unavailable",
        "error": "Forecast service returned HTTP 429",
    }

    fake_clock.advance(duration - 1)

    current, forecast = await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 1

    assert current == {
        "status": "unavailable",
        "error": "Weather service returned HTTP 429",
    }

    assert forecast == {
        "status": "unavailable",
        "error": "Forecast service returned HTTP 429",
    }

    fake_clock.advance(1)

    current, forecast = await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 2
    assert current["status"] == "available"
    assert forecast["status"] == "available"
    assert len(forecast["daily"]) == 7


@pytest.mark.asyncio
async def test_default_cooldown_expires_after_60_seconds(
    fake_clock,
    throttled_then_success,
):
    requests = throttled_then_success()

    await assert_cooldown_boundary(
        requests,
        fake_clock,
        60,
    )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "duration",
    [1, 30, 120, 300],
)
async def test_cooldown_honours_retry_after_seconds(
    fake_clock,
    throttled_then_success,
    duration,
):
    requests = throttled_then_success(
        {"Retry-After": str(duration)}
    )

    await assert_cooldown_boundary(
        requests,
        fake_clock,
        duration,
    )


@pytest.mark.asyncio
async def test_cooldown_honours_retry_after_http_date(
    fake_clock,
    throttled_then_success,
):
    from email.utils import formatdate

    duration = 120

    retry_date = formatdate(
        fake_clock.time() + duration,
        usegmt=True,
    )

    requests = throttled_then_success(
        {"Retry-After": retry_date}
    )

    await assert_cooldown_boundary(
        requests,
        fake_clock,
        duration,
    )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "duration",
    [30, 120, 300],
)
async def test_cooldown_honours_rate_limit_reset(
    fake_clock,
    throttled_then_success,
    duration,
):
    reset = int(fake_clock.time() + duration)

    requests = throttled_then_success(
        {"X-RateLimit-Reset": str(reset)}
    )

    await assert_cooldown_boundary(
        requests,
        fake_clock,
        duration,
    )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "retry_duration,reset_duration",
    [(30, 120), (120, 30)],
)
async def test_cooldown_uses_longer_valid_header(
    fake_clock,
    throttled_then_success,
    retry_duration,
    reset_duration,
):
    requests = throttled_then_success(
        {
            "Retry-After": str(retry_duration),
            "X-RateLimit-Reset": str(
                int(fake_clock.time() + reset_duration)
            ),
        }
    )

    await assert_cooldown_boundary(
        requests,
        fake_clock,
        max(retry_duration, reset_duration),
    )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "value",
    [
        "",
        "invalid",
        "-10",
        "0",
        "NaN",
        "Infinity",
        "1.5",
    ],
)
async def test_invalid_retry_after_uses_default_cooldown(
    fake_clock,
    throttled_then_success,
    value,
):
    requests = throttled_then_success(
        {"Retry-After": value}
    )

    await assert_cooldown_boundary(
        requests,
        fake_clock,
        60,
    )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "value",
    [
        "",
        "invalid",
        "-1",
        "NaN",
        "Infinity",
        "1800000000",
        "1799999999",
    ],
)
async def test_invalid_reset_uses_default_cooldown(
    fake_clock,
    throttled_then_success,
    value,
):
    requests = throttled_then_success(
        {"X-RateLimit-Reset": value}
    )

    await assert_cooldown_boundary(
        requests,
        fake_clock,
        60,
    )


@pytest.mark.asyncio
async def test_expired_retry_after_date_uses_default(
    fake_clock,
    throttled_then_success,
):
    from email.utils import formatdate

    retry_date = formatdate(
        fake_clock.time() - 30,
        usegmt=True,
    )

    requests = throttled_then_success(
        {"Retry-After": retry_date}
    )

    await assert_cooldown_boundary(
        requests,
        fake_clock,
        60,
    )


@pytest.mark.asyncio
async def test_valid_reset_survives_invalid_retry_after(
    fake_clock,
    throttled_then_success,
):
    requests = throttled_then_success(
        {
            "Retry-After": "invalid",
            "X-RateLimit-Reset": str(
                int(fake_clock.time() + 120)
            ),
        }
    )

    await assert_cooldown_boundary(
        requests,
        fake_clock,
        120,
    )


@pytest.mark.asyncio
async def test_valid_retry_after_survives_invalid_reset(
    fake_clock,
    throttled_then_success,
):
    requests = throttled_then_success(
        {
            "Retry-After": "30",
            "X-RateLimit-Reset": "invalid",
        }
    )

    await assert_cooldown_boundary(
        requests,
        fake_clock,
        30,
    )


@pytest.mark.asyncio
async def test_wall_clock_change_does_not_expire_cooldown(
    fake_clock,
    throttled_then_success,
):
    requests = throttled_then_success()

    await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    # Simulate an operating system wall-clock adjustment.
    fake_clock.wall_now += 3600

    await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 1

    fake_clock.advance(60)

    current, forecast = await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 2
    assert current["status"] == "available"
    assert forecast["status"] == "available"


@pytest.mark.asyncio
async def test_repeated_429_reactivates_cooldown(
    fake_clock,
    mock_weather_http,
):
    requests = []

    def handler(request):
        requests.append(request)

        if len(requests) <= 2:
            return httpx.Response(
                429,
                headers={"Retry-After": "30"},
            )

        return httpx.Response(
            200,
            json=successful_weather_payload(),
        )

    mock_weather_http(handler)

    await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 1

    fake_clock.advance(30)

    await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 2

    fake_clock.advance(29)

    await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 2

    fake_clock.advance(1)

    current, forecast = await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 3
    assert current["status"] == "available"
    assert forecast["status"] == "available"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "function_name",
    ["get_weather", "get_daily_forecast"],
)
async def test_standalone_429_activates_shared_cooldown(
    fake_clock,
    throttled_then_success,
    function_name,
):
    requests = throttled_then_success()

    standalone_function = getattr(
        weather,
        function_name,
    )

    result = await standalone_function(
        LATITUDE,
        LONGITUDE,
    )

    assert result["status"] == "unavailable"

    current, forecast = await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 1
    assert current["status"] == "unavailable"
    assert forecast["status"] == "unavailable"


@pytest.mark.asyncio
async def test_successful_requests_do_not_activate_cooldown(
    fake_clock,
    mock_weather_http,
):
    requests = []

    def handler(request):
        requests.append(request)

        return httpx.Response(
            200,
            json=successful_weather_payload(),
        )

    mock_weather_http(handler)

    for _ in range(2):
        current, forecast = (
            await weather.get_weather_and_forecast(
                LATITUDE,
                LONGITUDE,
            )
        )

        assert current["status"] == "available"
        assert forecast["status"] == "available"

    assert len(requests) == 2


# ==========================================
# RATE-LIMIT COVERAGE AND EDGE CASES
# ==========================================


@pytest.mark.asyncio
async def test_extremely_large_retry_after_uses_default(
    fake_clock,
    throttled_then_success,
):
    """Reject numeric durations that convert to infinity."""

    requests = throttled_then_success(
        {"Retry-After": "9" * 1000}
    )

    await assert_cooldown_boundary(
        requests,
        fake_clock,
        60,
    )


@pytest.mark.asyncio
async def test_timezone_naive_retry_after_assumes_utc(
    fake_clock,
    throttled_then_success,
):
    """Normalize a timezone-naive provider date to UTC."""

    from datetime import datetime, timezone

    duration = 120

    retry_date = datetime.fromtimestamp(
        fake_clock.time() + duration,
        tz=timezone.utc,
    ).strftime("%a, %d %b %Y %H:%M:%S")

    requests = throttled_then_success(
        {"Retry-After": retry_date}
    )

    await assert_cooldown_boundary(
        requests,
        fake_clock,
        duration,
    )


@pytest.mark.asyncio
async def test_shorter_cooldown_does_not_replace_longer_deadline(
    fake_clock,
    mock_weather_http,
):
    """Preserve the longest deadline from overlapping requests."""

    import asyncio

    first_started = asyncio.Event()
    release_first = asyncio.Event()

    requests = []

    async def handler(request):
        requests.append(request)

        if len(requests) == 1:
            first_started.set()

            await release_first.wait()

            return httpx.Response(
                429,
                headers={"Retry-After": "30"},
            )

        if len(requests) == 2:
            return httpx.Response(
                429,
                headers={"Retry-After": "120"},
            )

        return httpx.Response(
            200,
            json=successful_weather_payload(),
        )

    mock_weather_http(handler)

    first_task = asyncio.create_task(
        weather.get_weather_and_forecast(
            LATITUDE,
            LONGITUDE,
        )
    )

    try:
        await asyncio.wait_for(
            first_started.wait(),
            timeout=2,
        )

        current, forecast = (
            await weather.get_weather_and_forecast(
                LATITUDE,
                LONGITUDE,
            )
        )

        assert current["status"] == "unavailable"
        assert forecast["status"] == "unavailable"

    finally:
        release_first.set()
        await first_task

    assert len(requests) == 2

    fake_clock.advance(30)

    current, forecast = await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 2
    assert current["status"] == "unavailable"
    assert forecast["status"] == "unavailable"

    fake_clock.advance(89)

    await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 2

    fake_clock.advance(1)

    current, forecast = await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 3
    assert current["status"] == "available"
    assert forecast["status"] == "available"


@pytest.mark.asyncio
async def test_timeout_does_not_activate_cooldown(
    fake_clock,
    mock_weather_http,
):
    """Permit subsequent requests after a network timeout."""

    requests = []

    def handler(request):
        requests.append(request)

        if len(requests) == 1:
            raise httpx.ReadTimeout(
                "Simulated timeout",
                request=request,
            )

        return httpx.Response(
            200,
            json=successful_weather_payload(),
        )

    mock_weather_http(handler)

    current, forecast = await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert current == {
        "status": "unavailable",
        "error": "Weather service timed out",
    }

    assert forecast == {
        "status": "unavailable",
        "error": "Forecast service timed out",
    }

    assert len(requests) == 1

    current, forecast = await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 2
    assert current["status"] == "available"
    assert forecast["status"] == "available"
