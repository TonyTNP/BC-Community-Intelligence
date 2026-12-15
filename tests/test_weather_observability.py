
"""Behavioural tests for weather service observability."""

import logging

import httpx
import pytest

from app.clients import weather


LATITUDE = 49.24966
LONGITUDE = -123.11934

LOGGER_NAME = "app.clients.weather"


@pytest.fixture
def mock_weather_http(monkeypatch):
    """Capture HTTP requests without contacting Open-Meteo."""

    original_client = httpx.AsyncClient

    def install(handler):
        requests = []

        def capture(request):
            requests.append(request)
            return handler(request)

        transport = httpx.MockTransport(capture)

        def client_factory(*args, **kwargs):
            kwargs["transport"] = transport
            return original_client(*args, **kwargs)

        monkeypatch.setattr(
            weather.httpx,
            "AsyncClient",
            client_factory,
        )

        return requests

    return install


@pytest.fixture
def fake_clock(monkeypatch):
    """Control cooldown timing without real waiting."""

    clock = {
        "monotonic": 1000.0,
        "wall": 1800000000.0,
    }

    monkeypatch.setattr(
        weather,
        "_monotonic",
        lambda: clock["monotonic"],
    )

    monkeypatch.setattr(
        weather,
        "_wall_time",
        lambda: clock["wall"],
    )

    return clock


@pytest.fixture
def capture_weather_logs(caplog):
    """Capture all diagnostic levels from the weather client."""

    caplog.set_level(
        logging.DEBUG,
        logger=LOGGER_NAME,
    )

    return caplog


def successful_payload():
    """Provide valid current weather and forecast data."""

    return {
        "current": {
            "temperature_2m": 7.2,
            "wind_speed_10m": 12.5,
            "weather_code": 3,
        },
        "daily": {
            "time": [
                "2026-12-12",
                "2026-12-13",
                "2026-12-14",
                "2026-12-15",
                "2026-12-16",
                "2026-12-17",
                "2026-12-18",
            ],
            "temperature_2m_max": [
                8.0, 9.0, 7.0, 6.0,
                8.0, 9.0, 10.0,
            ],
        },
    }


async def retrieve_weather():
    """Exercise the public combined retrieval function."""

    return await weather.get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )


def event_records(caplog, event):
    """Find records belonging to a particular weather event."""

    return [
        record
        for record in caplog.records
        if record.name == LOGGER_NAME
        and record.getMessage().split(" ", 1)[0]
        == f"event={event}"
    ]


def assert_event(caplog, event, level):
    """Require exactly one event at the expected severity."""

    records = event_records(caplog, event)

    assert len(records) == 1, (
        f"Expected one {event} event, "
        f"found {len(records)}"
    )

    record = records[0]

    assert record.levelno == level

    return record.getMessage()


def assert_unavailable(current, forecast, error):
    """Verify the existing public response contract."""

    assert current == {
        "status": "unavailable",
        "error": f"Weather {error}",
    }

    assert forecast == {
        "status": "unavailable",
        "error": f"Forecast {error}",
    }


# ==========================================
# UPSTREAM RATE-LIMIT OBSERVABILITY
# ==========================================


@pytest.mark.asyncio
async def test_upstream_429_logs_rate_limit_headers(
    mock_weather_http,
    fake_clock,
    capture_weather_logs,
):
    headers = {
        "Retry-After": "60",
        "X-RateLimit-Cost": "1.0",
        "X-RateLimit-Limit": "600",
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": "1800000060",
        "X-RateLimit-Window": "60",
    }

    requests = mock_weather_http(
        lambda request: httpx.Response(
            429,
            headers=headers,
        )
    )

    current, forecast = await retrieve_weather()

    assert len(requests) == 1

    assert_unavailable(
        current,
        forecast,
        "service returned HTTP 429",
    )

    message = assert_event(
        capture_weather_logs,
        "weather_upstream_rate_limited",
        logging.WARNING,
    )

    assert "status_code=429" in message
    assert "retry_after='60'" in message
    assert "rate_limit_cost='1.0'" in message
    assert "rate_limit_limit='600'" in message
    assert "rate_limit_remaining='0'" in message
    assert "rate_limit_reset='1800000060'" in message
    assert "rate_limit_window='60'" in message

    cooldown = assert_event(
        capture_weather_logs,
        "weather_cooldown_activated",
        logging.WARNING,
    )

    assert "cooldown_seconds=60.0" in cooldown

    assert not event_records(
        capture_weather_logs,
        "weather_request_suppressed",
    )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "headers",
    [
        {},
        {
            "Retry-After": "invalid",
            "X-RateLimit-Reset": "invalid",
        },
    ],
    ids=["missing-headers", "invalid-headers"],
)
async def test_default_cooldown_is_logged(
    mock_weather_http,
    fake_clock,
    capture_weather_logs,
    headers,
):
    requests = mock_weather_http(
        lambda request: httpx.Response(
            429,
            headers=headers,
        )
    )

    current, forecast = await retrieve_weather()

    assert len(requests) == 1

    assert_unavailable(
        current,
        forecast,
        "service returned HTTP 429",
    )

    message = assert_event(
        capture_weather_logs,
        "weather_upstream_rate_limited",
        logging.WARNING,
    )

    assert (
        f"retry_after={headers.get('Retry-After')!r}"
        in message
    )

    assert (
        f"rate_limit_reset="
        f"{headers.get('X-RateLimit-Reset')!r}"
        in message
    )

    assert "rate_limit_remaining=None" in message

    cooldown = assert_event(
        capture_weather_logs,
        "weather_cooldown_activated",
        logging.WARNING,
    )

    assert "cooldown_seconds=60.0" in cooldown


@pytest.mark.asyncio
async def test_cooldown_logs_longer_valid_duration(
    mock_weather_http,
    fake_clock,
    capture_weather_logs,
):
    mock_weather_http(
        lambda request: httpx.Response(
            429,
            headers={
                "Retry-After": "30",
                "X-RateLimit-Reset": "1800000120",
            },
        )
    )

    await retrieve_weather()

    message = assert_event(
        capture_weather_logs,
        "weather_cooldown_activated",
        logging.WARNING,
    )

    assert "cooldown_seconds=120.0" in message


# ==========================================
# LOCAL SUPPRESSION AND RECOVERY
# ==========================================


@pytest.mark.asyncio
async def test_suppression_is_distinct_from_upstream_429(
    mock_weather_http,
    fake_clock,
    capture_weather_logs,
):
    requests = mock_weather_http(
        lambda request: httpx.Response(
            429,
            headers={"Retry-After": "60"},
        )
    )

    await retrieve_weather()

    capture_weather_logs.clear()

    fake_clock["monotonic"] += 18
    fake_clock["wall"] += 18

    current, forecast = await retrieve_weather()

    assert len(requests) == 1

    assert_unavailable(
        current,
        forecast,
        "service returned HTTP 429",
    )

    message = assert_event(
        capture_weather_logs,
        "weather_request_suppressed",
        logging.DEBUG,
    )

    assert "remaining_seconds=42.0" in message

    assert not event_records(
        capture_weather_logs,
        "weather_upstream_rate_limited",
    )

    assert not event_records(
        capture_weather_logs,
        "weather_cooldown_activated",
    )


@pytest.mark.asyncio
async def test_recovery_logs_success_after_cooldown(
    mock_weather_http,
    fake_clock,
    capture_weather_logs,
):
    responses = iter([
        httpx.Response(
            429,
            headers={"Retry-After": "60"},
        ),
        httpx.Response(
            200,
            json=successful_payload(),
        ),
    ])

    requests = mock_weather_http(
        lambda request: next(responses)
    )

    await retrieve_weather()

    capture_weather_logs.clear()

    fake_clock["monotonic"] += 60
    fake_clock["wall"] += 60

    current, forecast = await retrieve_weather()

    assert len(requests) == 2
    assert current["status"] == "available"
    assert forecast["status"] == "available"
    assert len(forecast["daily"]) == 7

    message = assert_event(
        capture_weather_logs,
        "weather_upstream_success",
        logging.INFO,
    )

    assert "status_code=200" in message

    assert not event_records(
        capture_weather_logs,
        "weather_request_suppressed",
    )


# ==========================================
# SUCCESS AND OTHER UPSTREAM FAILURES
# ==========================================


@pytest.mark.asyncio
async def test_success_logs_http_status(
    mock_weather_http,
    capture_weather_logs,
):
    requests = mock_weather_http(
        lambda request: httpx.Response(
            200,
            json=successful_payload(),
        )
    )

    current, forecast = await retrieve_weather()

    assert len(requests) == 1
    assert current["status"] == "available"
    assert forecast["status"] == "available"

    message = assert_event(
        capture_weather_logs,
        "weather_upstream_success",
        logging.INFO,
    )

    assert "status_code=200" in message

    assert not event_records(
        capture_weather_logs,
        "weather_cooldown_activated",
    )


@pytest.mark.asyncio
@pytest.mark.parametrize("status_code", [500, 503])
async def test_other_http_errors_are_logged(
    mock_weather_http,
    capture_weather_logs,
    status_code,
):
    requests = mock_weather_http(
        lambda request: httpx.Response(
            status_code,
        )
    )

    current, forecast = await retrieve_weather()

    assert len(requests) == 1

    assert_unavailable(
        current,
        forecast,
        f"service returned HTTP {status_code}",
    )

    message = assert_event(
        capture_weather_logs,
        "weather_upstream_http_error",
        logging.WARNING,
    )

    assert f"status_code={status_code}" in message

    assert not event_records(
        capture_weather_logs,
        "weather_cooldown_activated",
    )


@pytest.mark.asyncio
async def test_timeout_is_logged(
    mock_weather_http,
    capture_weather_logs,
):
    def handler(request):
        raise httpx.ReadTimeout(
            "Simulated timeout",
            request=request,
        )

    requests = mock_weather_http(handler)

    current, forecast = await retrieve_weather()

    assert len(requests) == 1

    assert_unavailable(
        current,
        forecast,
        "service timed out",
    )

    assert_event(
        capture_weather_logs,
        "weather_upstream_timeout",
        logging.WARNING,
    )


@pytest.mark.asyncio
async def test_network_failure_is_logged(
    mock_weather_http,
    capture_weather_logs,
):
    def handler(request):
        raise httpx.ConnectError(
            "Simulated network failure",
            request=request,
        )

    requests = mock_weather_http(handler)

    current, forecast = await retrieve_weather()

    assert len(requests) == 1

    assert_unavailable(
        current,
        forecast,
        "service request failed",
    )

    assert_event(
        capture_weather_logs,
        "weather_upstream_request_failed",
        logging.WARNING,
    )


@pytest.mark.asyncio
async def test_invalid_json_is_logged(
    mock_weather_http,
    capture_weather_logs,
):
    requests = mock_weather_http(
        lambda request: httpx.Response(
            200,
            content=b"invalid-json",
        )
    )

    current, forecast = await retrieve_weather()

    assert len(requests) == 1

    assert_unavailable(
        current,
        forecast,
        "service returned invalid JSON",
    )

    assert_event(
        capture_weather_logs,
        "weather_upstream_invalid_json",
        logging.WARNING,
    )

    assert not event_records(
        capture_weather_logs,
        "weather_upstream_success",
    )


# ==========================================
# LOGGING SECURITY AND DATA MINIMIZATION
# ==========================================


@pytest.mark.asyncio
async def test_sensitive_information_is_not_logged(
    mock_weather_http,
    fake_clock,
    capture_weather_logs,
):
    requests = mock_weather_http(
        lambda request: httpx.Response(
            429,
            headers={
                "Retry-After": "60",
                "Authorization": "Bearer secret-token",
                "Set-Cookie": "session=private-session",
                "X-API-Key": "private-api-key",
            },
            json={
                "error": True,
                "reason": "private-response-body",
            },
        )
    )

    await retrieve_weather()

    assert len(requests) == 1

    assert_event(
        capture_weather_logs,
        "weather_upstream_rate_limited",
        logging.WARNING,
    )

    messages = "\n".join(
        record.getMessage()
        for record in capture_weather_logs.records
        if record.name == LOGGER_NAME
    )

    for sensitive_value in [
        "secret-token",
        "private-session",
        "private-api-key",
        "private-response-body",
        str(LATITUDE),
        str(LONGITUDE),
        "https://api.open-meteo.com",
    ]:
        assert sensitive_value not in messages


@pytest.mark.asyncio
async def test_rate_limit_header_logging_is_bounded(
    mock_weather_http,
    fake_clock,
    capture_weather_logs,
):
    long_value = "9" * 1000

    mock_weather_http(
        lambda request: httpx.Response(
            429,
            headers={"Retry-After": long_value},
        )
    )

    await retrieve_weather()

    message = assert_event(
        capture_weather_logs,
        "weather_upstream_rate_limited",
        logging.WARNING,
    )

    assert f"retry_after={long_value[:128]!r}" in message
    assert long_value not in message

    cooldown = assert_event(
        capture_weather_logs,
        "weather_cooldown_activated",
        logging.WARNING,
    )

    assert "cooldown_seconds=60.0" in cooldown
