"""
Unit tests for Community Compass weather and forecast clients.

The external HTTP boundary is mocked using HTTPX MockTransport.
Production request construction, response parsing, validation,
and exception handling remain active during testing.
"""

import httpx
import pytest

from app.clients.weather import (
    WEATHER_URL,
    get_weather,
    get_daily_forecast,
)


# ==========================================
# SHARED TEST DATA
# ==========================================

LATITUDE = 48.4359
LONGITUDE = -123.35155

DATES = [
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
    "2026-12-06",
    "2026-12-07",
]

TEMPERATURES = [
    8.5,
    9.2,
    7.1,
    6.0,
    10.4,
    11.2,
    8.8,
]


# ==========================================
# HTTP MOCKING INFRASTRUCTURE
# ==========================================

@pytest.fixture
def mock_http(monkeypatch):
    """
    Replace the HTTPX client constructor with one that
    uses an in-memory transport.

    No external network requests are performed.
    """

    original_client = httpx.AsyncClient

    def configure(handler):

        transport = httpx.MockTransport(handler)

        def create_client(*args, **kwargs):

            kwargs["transport"] = transport

            return original_client(*args, **kwargs)

        monkeypatch.setattr(
            httpx,
            "AsyncClient",
            create_client,
        )

    return configure


def mock_json_response(mock_http, payload, status=200):
    """Configure a predetermined JSON response."""

    def handler(request):

        return httpx.Response(
            status_code=status,
            json=payload,
        )

    mock_http(handler)


def forecast_payload():
    """Return a fresh valid seven-day forecast."""

    return {
        "daily": {
            "time": DATES.copy(),
            "temperature_2m_max": TEMPERATURES.copy(),
        }
    }


# ==========================================
# CURRENT WEATHER — SUCCESSFUL RESPONSES
# ==========================================

@pytest.mark.asyncio
async def test_weather_success(mock_http):

    mock_json_response(
        mock_http,
        {
            "current": {
                "temperature_2m": 7.2,
                "wind_speed_10m": 23.5,
                "weather_code": 3,
            }
        },
    )

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "available",
        "temperature_c": 7.2,
        "wind_speed_kmh": 23.5,
        "weather_code": 3,
    }


@pytest.mark.asyncio
async def test_weather_request_contract(mock_http):

    requests = []

    def handler(request):

        requests.append(request)

        return httpx.Response(
            200,
            json={
                "current": {
                    "temperature_2m": 7.2,
                    "wind_speed_10m": 23.5,
                    "weather_code": 3,
                }
            },
        )

    mock_http(handler)

    await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 1

    request = requests[0]

    assert request.method == "GET"

    assert str(
        request.url.copy_with(query=None)
    ) == WEATHER_URL

    assert float(
        request.url.params["latitude"]
    ) == LATITUDE

    assert float(
        request.url.params["longitude"]
    ) == LONGITUDE

    assert request.url.params["current"] == (
        "temperature_2m,wind_speed_10m,weather_code"
    )

    assert request.url.params["timezone"] == "auto"

    assert request.extensions["timeout"] == {
        "connect": 10.0,
        "read": 10.0,
        "write": 10.0,
        "pool": 10.0,
    }


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "temperature,wind_speed,weather_code",
    [
        (0, 0, 0),
        (-15.5, 12.4, 71),
        (35.8, 45.2, 95),
        (7.25, 13.75, 45),
    ],
)
async def test_weather_preserves_measurements(
    mock_http,
    temperature,
    wind_speed,
    weather_code,
):

    mock_json_response(
        mock_http,
        {
            "current": {
                "temperature_2m": temperature,
                "wind_speed_10m": wind_speed,
                "weather_code": weather_code,
            }
        },
    )

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result["status"] == "available"

    assert result["temperature_c"] == temperature

    assert result["wind_speed_kmh"] == wind_speed

    assert result["weather_code"] == weather_code


# ==========================================
# CURRENT WEATHER — MISSING DATA
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"current": None},
        {"current": {}},
        {"current": []},
    ],
)
async def test_weather_missing_current_data(
    mock_http,
    payload,
):

    mock_json_response(
        mock_http,
        payload,
    )

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Weather data missing from response",
    }


@pytest.mark.asyncio
async def test_weather_partial_measurements(mock_http):

    mock_json_response(
        mock_http,
        {
            "current": {
                "temperature_2m": 7.2,
            }
        },
    )

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "available",
        "temperature_c": 7.2,
        "wind_speed_kmh": None,
        "weather_code": None,
    }


# ==========================================
# CURRENT WEATHER — HTTP FAILURES
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "status_code",
    [400, 401, 404, 429, 500, 502, 503, 504],
)
async def test_weather_http_failure(
    mock_http,
    status_code,
):

    mock_json_response(
        mock_http,
        {"error": True},
        status=status_code,
    )

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": (
            f"Weather service returned HTTP "
            f"{status_code}"
        ),
    }


# ==========================================
# CURRENT WEATHER — TIMEOUTS
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "exception_type",
    [
        httpx.ConnectTimeout,
        httpx.ReadTimeout,
        httpx.WriteTimeout,
        httpx.PoolTimeout,
    ],
)
async def test_weather_timeout(
    mock_http,
    exception_type,
):

    def handler(request):

        raise exception_type(
            "Simulated timeout",
            request=request,
        )

    mock_http(handler)

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Weather service timed out",
    }


# ==========================================
# CURRENT WEATHER — NETWORK FAILURES
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "exception_type",
    [
        httpx.ConnectError,
        httpx.ReadError,
        httpx.WriteError,
        httpx.RemoteProtocolError,
    ],
)
async def test_weather_network_failure(
    mock_http,
    exception_type,
):

    def handler(request):

        raise exception_type(
            "Simulated network failure",
            request=request,
        )

    mock_http(handler)

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Weather service request failed",
    }


# ==========================================
# FORECAST — SUCCESSFUL RESPONSES
# ==========================================

@pytest.mark.asyncio
async def test_daily_forecast_success(mock_http):

    mock_json_response(
        mock_http,
        forecast_payload(),
    )

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "available",
        "daily": [
            {
                "date": date,
                "temperature_c": temperature,
            }
            for date, temperature in zip(
                DATES,
                TEMPERATURES,
            )
        ],
    }

    assert len(result["daily"]) == 7


@pytest.mark.asyncio
async def test_daily_forecast_request_contract(mock_http):

    requests = []

    def handler(request):

        requests.append(request)

        return httpx.Response(
            200,
            json=forecast_payload(),
        )

    mock_http(handler)

    await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 1

    request = requests[0]

    assert request.method == "GET"

    assert str(
        request.url.copy_with(query=None)
    ) == WEATHER_URL

    assert float(
        request.url.params["latitude"]
    ) == LATITUDE

    assert float(
        request.url.params["longitude"]
    ) == LONGITUDE

    assert request.url.params["daily"] == (
        "temperature_2m_max"
    )

    assert request.url.params["forecast_days"] == "7"

    assert request.url.params["temperature_unit"] == (
        "celsius"
    )

    assert request.url.params["timezone"] == "auto"

    assert request.extensions["timeout"] == {
        "connect": 10.0,
        "read": 10.0,
        "write": 10.0,
        "pool": 10.0,
    }


@pytest.mark.asyncio
async def test_forecast_preserves_zero_and_negative_values(
    mock_http,
):

    payload = forecast_payload()

    temperatures = [
        -15.0,
        -10,
        -0.5,
        0,
        1,
        2.5,
        5,
    ]

    payload["daily"]["temperature_2m_max"] = temperatures

    mock_json_response(
        mock_http,
        payload,
    )

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result["status"] == "available"

    assert [
        day["temperature_c"]
        for day in result["daily"]
    ] == temperatures


# ==========================================
# FORECAST — MISSING DAILY OBJECT
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"daily": None},
        {"daily": []},
        {"daily": "invalid"},
        {"daily": 123},
    ],
)
async def test_forecast_missing_daily_object(
    mock_http,
    payload,
):

    mock_json_response(
        mock_http,
        payload,
    )

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Daily forecast data missing from response",
    }


# ==========================================
# FORECAST — INCOMPLETE DATA
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "daily",
    [
        {},
        {
            "time": None,
            "temperature_2m_max": TEMPERATURES,
        },
        {
            "time": DATES,
            "temperature_2m_max": None,
        },
        {
            "time": DATES[:6],
            "temperature_2m_max": TEMPERATURES,
        },
        {
            "time": DATES,
            "temperature_2m_max": TEMPERATURES[:6],
        },
        {
            "time": DATES + ["2026-12-08"],
            "temperature_2m_max": TEMPERATURES,
        },
        {
            "time": DATES,
            "temperature_2m_max": TEMPERATURES + [12],
        },
        {
            "time": [],
            "temperature_2m_max": [],
        },
        {
            "time": "2026-12-01",
            "temperature_2m_max": TEMPERATURES,
        },
        {
            "time": DATES,
            "temperature_2m_max": "8.5",
        },
    ],
)
async def test_forecast_incomplete_data(
    mock_http,
    daily,
):

    mock_json_response(
        mock_http,
        {"daily": daily},
    )

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Incomplete seven-day forecast data",
    }


# ==========================================
# FORECAST — INVALID TEMPERATURE VALUES
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "invalid_value",
    [
        None,
        "8.5",
        True,
        False,
        [],
        {},
    ],
)
async def test_forecast_invalid_temperature(
    mock_http,
    invalid_value,
):

    payload = forecast_payload()

    payload["daily"]["temperature_2m_max"][3] = (
        invalid_value
    )

    mock_json_response(
        mock_http,
        payload,
    )

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Invalid forecast values returned",
    }


# ==========================================
# FORECAST — INVALID DATE TYPES
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "invalid_date",
    [
        None,
        20261201,
        True,
        [],
        {},
    ],
)
async def test_forecast_invalid_date_type(
    mock_http,
    invalid_date,
):

    payload = forecast_payload()

    payload["daily"]["time"][3] = invalid_date

    mock_json_response(
        mock_http,
        payload,
    )

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Invalid forecast values returned",
    }


# ==========================================
# FORECAST — HTTP FAILURES
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "status_code",
    [400, 401, 404, 429, 500, 502, 503, 504],
)
async def test_forecast_http_failure(
    mock_http,
    status_code,
):

    mock_json_response(
        mock_http,
        {"error": True},
        status=status_code,
    )

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": (
            f"Forecast service returned HTTP "
            f"{status_code}"
        ),
    }


# ==========================================
# FORECAST — TIMEOUTS
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "exception_type",
    [
        httpx.ConnectTimeout,
        httpx.ReadTimeout,
        httpx.WriteTimeout,
        httpx.PoolTimeout,
    ],
)
async def test_forecast_timeout(
    mock_http,
    exception_type,
):

    def handler(request):

        raise exception_type(
            "Simulated forecast timeout",
            request=request,
        )

    mock_http(handler)

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Forecast service timed out",
    }


# ==========================================
# FORECAST — NETWORK FAILURES
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "exception_type",
    [
        httpx.ConnectError,
        httpx.ReadError,
        httpx.WriteError,
        httpx.RemoteProtocolError,
    ],
)
async def test_forecast_network_failure(
    mock_http,
    exception_type,
):

    def handler(request):

        raise exception_type(
            "Simulated forecast network failure",
            request=request,
        )

    mock_http(handler)

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Forecast service request failed",
    }


# ==========================================
# FORECAST — MALFORMED JSON
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "content",
    [
        b"",
        b"not valid JSON",
        b"<html>Service unavailable</html>",
        b'{"daily":',
    ],
)
async def test_forecast_invalid_json(
    mock_http,
    content,
):

    def handler(request):

        return httpx.Response(
            status_code=200,
            content=content,
            headers={
                "Content-Type": "application/json",
            },
        )

    mock_http(handler)

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Forecast service returned invalid JSON",
    }

    # ==========================================
# CURRENT WEATHER — MEASUREMENT VALIDATION
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "invalid_temperature",
    [
        None,
        True,
        False,
        "5.8",
        "invalid",
        [],
        {},
    ],
)
async def test_weather_rejects_invalid_temperature(
    mock_http,
    invalid_temperature,
):

    mock_json_response(
        mock_http,
        {
            "current": {
                "temperature_2m": invalid_temperature,
                "wind_speed_10m": 12.7,
                "weather_code": 3,
            }
        },
    )

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "available",
        "temperature_c": None,
        "wind_speed_kmh": 12.7,
        "weather_code": 3,
    }


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "invalid_wind_speed",
    [
        None,
        -1,
        -12.7,
        True,
        False,
        "12.7",
        [],
        {},
    ],
)
async def test_weather_rejects_invalid_wind_speed(
    mock_http,
    invalid_wind_speed,
):

    mock_json_response(
        mock_http,
        {
            "current": {
                "temperature_2m": 5.8,
                "wind_speed_10m": invalid_wind_speed,
                "weather_code": 3,
            }
        },
    )

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "available",
        "temperature_c": 5.8,
        "wind_speed_kmh": None,
        "weather_code": 3,
    }


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "invalid_weather_code",
    [
        None,
        -1,
        4,
        44,
        100,
        999,
        True,
        False,
        3.5,
        "3",
        [],
        {},
    ],
)
async def test_weather_rejects_invalid_weather_code(
    mock_http,
    invalid_weather_code,
):

    mock_json_response(
        mock_http,
        {
            "current": {
                "temperature_2m": 5.8,
                "wind_speed_10m": 12.7,
                "weather_code": invalid_weather_code,
            }
        },
    )

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "available",
        "temperature_c": 5.8,
        "wind_speed_kmh": 12.7,
        "weather_code": None,
    }


# ==========================================
# CURRENT WEATHER — NONFINITE MEASUREMENTS
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "invalid_number",
    ["NaN", "Infinity", "-Infinity"],
)
@pytest.mark.parametrize(
    "field,output_field",
    [
        ("temperature_2m", "temperature_c"),
        ("wind_speed_10m", "wind_speed_kmh"),
        ("weather_code", "weather_code"),
    ],
)
async def test_weather_rejects_nonfinite_measurements(
    mock_http,
    invalid_number,
    field,
    output_field,
):

    measurements = {
        "temperature_2m": "5.8",
        "wind_speed_10m": "12.7",
        "weather_code": "3",
    }

    measurements[field] = invalid_number

    fields = ",".join(
        f'"{key}":{value}'
        for key, value in measurements.items()
    )

    content = (
        '{"current":{' + fields + '}}'
    ).encode("utf-8")

    def handler(request):

        return httpx.Response(
            200,
            content=content,
            headers={
                "Content-Type": "application/json",
            },
        )

    mock_http(handler)

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    expected = {
        "status": "available",
        "temperature_c": 5.8,
        "wind_speed_kmh": 12.7,
        "weather_code": 3,
    }

    expected[output_field] = None

    assert result == expected


# ==========================================
# CURRENT WEATHER — INVALID RESPONSE SHAPES
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "payload",
    [
        None,
        [],
        [1, 2, 3],
        "invalid",
        123,
        True,
    ],
)
async def test_weather_invalid_response_structure(
    mock_http,
    payload,
):
    import json

    def handler(request):

        return httpx.Response(
            status_code=200,
            content=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
            },
        )

    mock_http(handler)

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Invalid weather response structure",
    }


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "current",
    [
        [1, 2, 3],
        "invalid",
        123,
        True,
    ],
)
async def test_weather_invalid_current_structure(
    mock_http,
    current,
):

    mock_json_response(
        mock_http,
        {"current": current},
    )

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Weather data missing from response",
    }

# ==========================================
# CURRENT WEATHER — MALFORMED JSON
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "content",
    [
        b"",
        b"not valid JSON",
        b"<html>Service unavailable</html>",
        b'{"current":',
    ],
)
async def test_weather_invalid_json(
    mock_http,
    content,
):

    def handler(request):

        return httpx.Response(
            status_code=200,
            content=content,
            headers={
                "Content-Type": "application/json",
            },
        )

    mock_http(handler)

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Weather service returned invalid JSON",
    }


# ==========================================
# CURRENT WEATHER — TOTAL MEASUREMENT FAILURE
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "current",
    [
        {
            "temperature_2m": None,
            "wind_speed_10m": None,
            "weather_code": None,
        },
        {
            "temperature_2m": "invalid",
            "wind_speed_10m": -10,
            "weather_code": 999,
        },
        {
            "unrelated_field": 100,
        },
    ],
)
async def test_weather_all_measurements_invalid(
    mock_http,
    current,
):

    mock_json_response(
        mock_http,
        {"current": current},
    )

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "No valid weather measurements returned",
    }


# ==========================================
# CURRENT WEATHER — PARTIAL AVAILABILITY
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "current,expected",
    [
        (
            {"temperature_2m": 0},
            {
                "temperature_c": 0,
                "wind_speed_kmh": None,
                "weather_code": None,
            },
        ),
        (
            {"wind_speed_10m": 0},
            {
                "temperature_c": None,
                "wind_speed_kmh": 0,
                "weather_code": None,
            },
        ),
        (
            {"weather_code": 0},
            {
                "temperature_c": None,
                "wind_speed_kmh": None,
                "weather_code": 0,
            },
        ),
        (
            {"temperature_2m": -25.5},
            {
                "temperature_c": -25.5,
                "wind_speed_kmh": None,
                "weather_code": None,
            },
        ),
    ],
)
async def test_weather_preserves_single_valid_measurement(
    mock_http,
    current,
    expected,
):

    mock_json_response(
        mock_http,
        {"current": current},
    )

    result = await get_weather(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "available",
        **expected,
    }

    # ==========================================
# FORECAST — INVALID RESPONSE STRUCTURE
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "payload",
    [
        None,
        [],
        [1, 2, 3],
        "invalid",
        123,
        True,
    ],
)
async def test_forecast_invalid_response_structure(
    mock_http,
    payload,
):
    import json

    def handler(request):
        return httpx.Response(
            status_code=200,
            content=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
            },
        )

    mock_http(handler)

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Invalid forecast response structure",
    }


# ==========================================
# FORECAST — INVALID CALENDAR DATES
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "invalid_date",
    [
        "",
        "invalid",
        "2026-02-29",
        "2026-02-30",
        "2026-04-31",
        "2026-13-01",
        "2026-00-01",
        "2026-12-00",
        "2026-12-32",
        "20261204",
        "2026-12-04T00:00:00",
        "2026-12-4",
    ],
)
async def test_forecast_rejects_invalid_calendar_date(
    mock_http,
    invalid_date,
):
    payload = forecast_payload()

    payload["daily"]["time"][3] = invalid_date

    mock_json_response(mock_http, payload)

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Invalid forecast values returned",
    }


# ==========================================
# FORECAST — NONFINITE TEMPERATURES
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "invalid_number",
    [
        "NaN",
        "Infinity",
        "-Infinity",
        "1e309",
        "-1e309",
    ],
)
async def test_forecast_rejects_nonfinite_temperature(
    mock_http,
    invalid_number,
):
    import json

    temperatures = [
        "7.8",
        "8.2",
        "6.5",
        invalid_number,
        "5.2",
        "7.1",
        "8.4",
    ]

    content = (
        '{"daily":{"time":'
        + json.dumps(DATES)
        + ',"temperature_2m_max":['
        + ",".join(temperatures)
        + "]}}"
    ).encode("utf-8")

    def handler(request):
        return httpx.Response(
            status_code=200,
            content=content,
            headers={
                "Content-Type": "application/json",
            },
        )

    mock_http(handler)

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Invalid forecast values returned",
    }


# ==========================================
# FORECAST — DATE SEQUENCE INTEGRITY
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "dates",
    [
        pytest.param(
            [
                "2026-12-01",
                "2026-12-02",
                "2026-12-03",
                "2026-12-03",
                "2026-12-05",
                "2026-12-06",
                "2026-12-07",
            ],
            id="duplicate-date",
        ),
        pytest.param(
            [
                "2026-12-01",
                "2026-12-02",
                "2026-12-04",
                "2026-12-03",
                "2026-12-05",
                "2026-12-06",
                "2026-12-07",
            ],
            id="out-of-order-dates",
        ),
        pytest.param(
            [
                "2026-12-07",
                "2026-12-06",
                "2026-12-05",
                "2026-12-04",
                "2026-12-03",
                "2026-12-02",
                "2026-12-01",
            ],
            id="reverse-order",
        ),
        pytest.param(
            [
                "2026-12-01",
                "2026-12-02",
                "2026-12-03",
                "2026-12-05",
                "2026-12-06",
                "2026-12-07",
                "2026-12-08",
            ],
            id="missing-calendar-day",
        ),
    ],
)
async def test_forecast_rejects_invalid_date_sequence(
    mock_http,
    dates,
):
    payload = forecast_payload()

    payload["daily"]["time"] = dates

    mock_json_response(mock_http, payload)

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Forecast dates must be consecutive",
    }


# ==========================================
# FORECAST — VALID CALENDAR TRANSITIONS
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "start_date",
    [
        pytest.param(
            "2028-02-26",
            id="leap-year-transition",
        ),
        pytest.param(
            "2026-04-28",
            id="month-transition",
        ),
        pytest.param(
            "2026-12-29",
            id="year-transition",
        ),
    ],
)
async def test_forecast_preserves_valid_calendar_transition(
    mock_http,
    start_date,
):
    from datetime import date, timedelta

    first_day = date.fromisoformat(start_date)

    dates = [
        (first_day + timedelta(days=offset)).isoformat()
        for offset in range(7)
    ]

    temperatures = [
        -5.2,
        -2.5,
        0,
        1.5,
        3.2,
        4.1,
        5.8,
    ]

    mock_json_response(
        mock_http,
        {
            "daily": {
                "time": dates,
                "temperature_2m_max": temperatures,
            }
        },
    )

    result = await get_daily_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "available",
        "daily": [
            {
                "date": forecast_date,
                "temperature_c": temperature,
            }
            for forecast_date, temperature in zip(
                dates,
                temperatures,
            )
        ],
    }

# ==========================================
# COMBINED WEATHER AND FORECAST RETRIEVAL
# ==========================================


def combined_weather_payload():
    """Return valid current weather and seven-day forecast."""

    return {
        "current": {
            "temperature_2m": 7.2,
            "wind_speed_10m": 23.5,
            "weather_code": 3,
        },
        **forecast_payload(),
    }


def expected_combined_weather():
    return {
        "status": "available",
        "temperature_c": 7.2,
        "wind_speed_kmh": 23.5,
        "weather_code": 3,
    }


def expected_combined_forecast():
    return {
        "status": "available",
        "daily": [
            {
                "date": date,
                "temperature_c": temperature,
            }
            for date, temperature in zip(
                DATES,
                TEMPERATURES,
            )
        ],
    }


@pytest.mark.asyncio
async def test_combined_weather_success(mock_http):
    from app.clients.weather import get_weather_and_forecast

    mock_json_response(
        mock_http,
        combined_weather_payload(),
    )

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert weather == expected_combined_weather()
    assert forecast == expected_combined_forecast()


@pytest.mark.asyncio
async def test_combined_weather_request_contract(mock_http):
    from app.clients.weather import get_weather_and_forecast

    requests = []

    def handler(request):
        requests.append(request)

        return httpx.Response(
            200,
            json=combined_weather_payload(),
        )

    mock_http(handler)

    await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 1

    request = requests[0]

    assert request.method == "GET"

    assert str(
        request.url.copy_with(query=None)
    ) == WEATHER_URL

    assert float(
        request.url.params["latitude"]
    ) == LATITUDE

    assert float(
        request.url.params["longitude"]
    ) == LONGITUDE

    assert request.url.params["current"] == (
        "temperature_2m,wind_speed_10m,weather_code"
    )

    assert request.url.params["daily"] == (
        "temperature_2m_max"
    )

    assert request.url.params["forecast_days"] == "7"

    assert request.url.params["temperature_unit"] == (
        "celsius"
    )

    assert request.url.params["timezone"] == "auto"

    assert request.extensions["timeout"] == {
        "connect": 10.0,
        "read": 10.0,
        "write": 10.0,
        "pool": 10.0,
    }


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "current",
    [None, {}, [], "invalid", 123, True],
)
async def test_combined_weather_preserves_valid_forecast(
    mock_http,
    current,
):
    from app.clients.weather import get_weather_and_forecast

    payload = combined_weather_payload()
    payload["current"] = current

    mock_json_response(mock_http, payload)

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert weather == {
        "status": "unavailable",
        "error": "Weather data missing from response",
    }

    assert forecast == expected_combined_forecast()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "daily",
    [None, [], "invalid", 123, True],
)
async def test_combined_weather_preserves_valid_current(
    mock_http,
    daily,
):
    from app.clients.weather import get_weather_and_forecast

    payload = combined_weather_payload()
    payload["daily"] = daily

    mock_json_response(mock_http, payload)

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert weather == expected_combined_weather()

    assert forecast == {
        "status": "unavailable",
        "error": "Daily forecast data missing from response",
    }


@pytest.mark.asyncio
async def test_combined_weather_preserves_partial_measurements(
    mock_http,
):
    from app.clients.weather import get_weather_and_forecast

    payload = combined_weather_payload()

    payload["current"] = {
        "temperature_2m": -5.5,
        "wind_speed_10m": -10,
        "weather_code": 999,
    }

    mock_json_response(mock_http, payload)

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert weather == {
        "status": "available",
        "temperature_c": -5.5,
        "wind_speed_kmh": None,
        "weather_code": None,
    }

    assert forecast == expected_combined_forecast()


@pytest.mark.asyncio
async def test_combined_weather_rejects_all_invalid_measurements(
    mock_http,
):
    from app.clients.weather import get_weather_and_forecast

    payload = combined_weather_payload()

    payload["current"] = {
        "temperature_2m": "invalid",
        "wind_speed_10m": -10,
        "weather_code": 999,
    }

    mock_json_response(mock_http, payload)

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert weather == {
        "status": "unavailable",
        "error": "No valid weather measurements returned",
    }

    assert forecast == expected_combined_forecast()


@pytest.mark.asyncio
async def test_combined_weather_incomplete_forecast(mock_http):
    from app.clients.weather import get_weather_and_forecast

    payload = combined_weather_payload()
    payload["daily"]["time"] = DATES[:6]

    mock_json_response(mock_http, payload)

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert weather == expected_combined_weather()

    assert forecast == {
        "status": "unavailable",
        "error": "Incomplete seven-day forecast data",
    }


@pytest.mark.asyncio
async def test_combined_weather_invalid_forecast_value(mock_http):
    from app.clients.weather import get_weather_and_forecast

    payload = combined_weather_payload()
    payload["daily"]["temperature_2m_max"][3] = True

    mock_json_response(mock_http, payload)

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert weather == expected_combined_weather()

    assert forecast == {
        "status": "unavailable",
        "error": "Invalid forecast values returned",
    }


@pytest.mark.asyncio
async def test_combined_weather_invalid_date_sequence(mock_http):
    from app.clients.weather import get_weather_and_forecast

    payload = combined_weather_payload()
    payload["daily"]["time"][3] = DATES[2]

    mock_json_response(mock_http, payload)

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert weather == expected_combined_weather()

    assert forecast == {
        "status": "unavailable",
        "error": "Forecast dates must be consecutive",
    }


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "status_code",
    [400, 401, 404, 429, 500, 502, 503, 504],
)
async def test_combined_weather_http_failure(
    mock_http,
    status_code,
):
    from app.clients.weather import get_weather_and_forecast

    requests = []

    def handler(request):
        requests.append(request)

        return httpx.Response(
            status_code,
            json={"error": True},
        )

    mock_http(handler)

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 1

    assert weather == {
        "status": "unavailable",
        "error": f"Weather service returned HTTP {status_code}",
    }

    assert forecast == {
        "status": "unavailable",
        "error": f"Forecast service returned HTTP {status_code}",
    }


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "exception_type",
    [
        httpx.ConnectTimeout,
        httpx.ReadTimeout,
        httpx.WriteTimeout,
        httpx.PoolTimeout,
    ],
)
async def test_combined_weather_timeout(
    mock_http,
    exception_type,
):
    from app.clients.weather import get_weather_and_forecast

    def handler(request):
        raise exception_type(
            "Simulated timeout",
            request=request,
        )

    mock_http(handler)

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert weather == {
        "status": "unavailable",
        "error": "Weather service timed out",
    }

    assert forecast == {
        "status": "unavailable",
        "error": "Forecast service timed out",
    }


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "exception_type",
    [
        httpx.ConnectError,
        httpx.ReadError,
        httpx.WriteError,
        httpx.RemoteProtocolError,
    ],
)
async def test_combined_weather_network_failure(
    mock_http,
    exception_type,
):
    from app.clients.weather import get_weather_and_forecast

    def handler(request):
        raise exception_type(
            "Simulated network failure",
            request=request,
        )

    mock_http(handler)

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert weather == {
        "status": "unavailable",
        "error": "Weather service request failed",
    }

    assert forecast == {
        "status": "unavailable",
        "error": "Forecast service request failed",
    }


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "content",
    [
        b"",
        b"not valid JSON",
        b"<html>Service unavailable</html>",
        b'{"current":',
    ],
)
async def test_combined_weather_invalid_json(
    mock_http,
    content,
):
    from app.clients.weather import get_weather_and_forecast

    def handler(request):
        return httpx.Response(
            200,
            content=content,
            headers={
                "Content-Type": "application/json",
            },
        )

    mock_http(handler)

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert weather == {
        "status": "unavailable",
        "error": "Weather service returned invalid JSON",
    }

    assert forecast == {
        "status": "unavailable",
        "error": "Forecast service returned invalid JSON",
    }


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "payload",
    [None, [], [1, 2, 3], "invalid", 123, True],
)
async def test_combined_weather_invalid_response_structure(
    mock_http,
    payload,
):
    import json

    from app.clients.weather import get_weather_and_forecast

    def handler(request):
        return httpx.Response(
            200,
            content=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
            },
        )

    mock_http(handler)

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert weather == {
        "status": "unavailable",
        "error": "Invalid weather response structure",
    }

    assert forecast == {
        "status": "unavailable",
        "error": "Invalid forecast response structure",
    }


@pytest.mark.asyncio
async def test_combined_weather_missing_both_datasets(mock_http):
    from app.clients.weather import get_weather_and_forecast

    mock_json_response(mock_http, {})

    weather, forecast = await get_weather_and_forecast(
        LATITUDE,
        LONGITUDE,
    )

    assert weather == {
        "status": "unavailable",
        "error": "Weather data missing from response",
    }

    assert forecast == {
        "status": "unavailable",
        "error": "Daily forecast data missing from response",
    }
