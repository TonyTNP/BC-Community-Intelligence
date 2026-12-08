"""
Unit tests for the Community Compass air-quality client.

External HTTP communication is intercepted using
HTTPX MockTransport, allowing the production client
implementation to execute without network dependencies.
"""

import httpx
import pytest

from app.clients.air_quality import (
    AIR_QUALITY_URL,
    get_air_quality,
)


# ==========================================
# SHARED TEST DATA
# ==========================================

LATITUDE = 48.4359
LONGITUDE = -123.35155


# ==========================================
# HTTP MOCKING INFRASTRUCTURE
# ==========================================

@pytest.fixture
def mock_http(monkeypatch):
    """
    Configure an in-memory HTTP transport
    for deterministic client testing.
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


def mock_json_response(
    mock_http,
    payload,
    status=200,
):
    """Configure a predetermined JSON response."""

    def handler(request):

        return httpx.Response(
            status_code=status,
            json=payload,
        )

    mock_http(handler)


def air_quality_payload():
    """Return a fresh valid air-quality response."""

    return {
        "current": {
            "pm10": 7.9,
            "pm2_5": 7.2,
            "carbon_monoxide": 173.0,
            "european_aqi": 45,
        }
    }


# ==========================================
# SUCCESSFUL AIR-QUALITY RESPONSES
# ==========================================

@pytest.mark.asyncio
async def test_air_quality_success(mock_http):

    mock_json_response(
        mock_http,
        air_quality_payload(),
    )

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "available",
        "pm10": 7.9,
        "pm2_5": 7.2,
        "carbon_monoxide": 173.0,
        "european_aqi": 45,
    }


# ==========================================
# OUTBOUND API REQUEST CONTRACT
# ==========================================

@pytest.mark.asyncio
async def test_air_quality_request_contract(
    mock_http,
):

    requests = []

    def handler(request):

        requests.append(request)

        return httpx.Response(
            200,
            json=air_quality_payload(),
        )

    mock_http(handler)

    await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    assert len(requests) == 1

    request = requests[0]

    assert request.method == "GET"

    assert str(
        request.url.copy_with(query=None)
    ) == AIR_QUALITY_URL

    assert float(
        request.url.params["latitude"]
    ) == LATITUDE

    assert float(
        request.url.params["longitude"]
    ) == LONGITUDE

    assert request.url.params["current"] == (
        "pm10,pm2_5,carbon_monoxide,european_aqi"
    )

    assert request.url.params["timezone"] == "auto"

    assert request.extensions["timeout"] == {
        "connect": 10.0,
        "read": 10.0,
        "write": 10.0,
        "pool": 10.0,
    }


# ==========================================
# MEASUREMENT PRESERVATION
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "pm10,pm2_5,carbon_monoxide,aqi",
    [
        (0, 0, 0, 0),
        (5.2, 2.1, 100.5, 15),
        (20.5, 12.7, 180.0, 40),
        (55.0, 35.0, 300.0, 75),
        (120.5, 85.2, 650.0, 150),
        (7.123, 3.456, 173.789, 22.5),
    ],
)
async def test_air_quality_preserves_measurements(
    mock_http,
    pm10,
    pm2_5,
    carbon_monoxide,
    aqi,
):

    mock_json_response(
        mock_http,
        {
            "current": {
                "pm10": pm10,
                "pm2_5": pm2_5,
                "carbon_monoxide": carbon_monoxide,
                "european_aqi": aqi,
            }
        },
    )

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "available",
        "pm10": pm10,
        "pm2_5": pm2_5,
        "carbon_monoxide": carbon_monoxide,
        "european_aqi": aqi,
    }


# ==========================================
# MISSING AIR-QUALITY DATA
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"current": None},
        {"current": {}},
        {"current": []},
        {"current": ""},
    ],
)
async def test_air_quality_missing_current_data(
    mock_http,
    payload,
):

    mock_json_response(
        mock_http,
        payload,
    )

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": (
            "Air quality data missing from response"
        ),
    }


# ==========================================
# PARTIAL MEASUREMENTS
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "missing_field",
    [
        "pm10",
        "pm2_5",
        "carbon_monoxide",
        "european_aqi",
    ],
)
async def test_air_quality_missing_measurement(
    mock_http,
    missing_field,
):

    payload = air_quality_payload()

    del payload["current"][missing_field]

    mock_json_response(
        mock_http,
        payload,
    )

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    expected = {
        "status": "available",
        "pm10": 7.9,
        "pm2_5": 7.2,
        "carbon_monoxide": 173.0,
        "european_aqi": 45,
    }

    expected[missing_field] = None

    assert result == expected


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "null_field",
    [
        "pm10",
        "pm2_5",
        "carbon_monoxide",
        "european_aqi",
    ],
)
async def test_air_quality_null_measurement(
    mock_http,
    null_field,
):

    payload = air_quality_payload()

    payload["current"][null_field] = None

    mock_json_response(
        mock_http,
        payload,
    )

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    expected = {
        "status": "available",
        "pm10": 7.9,
        "pm2_5": 7.2,
        "carbon_monoxide": 173.0,
        "european_aqi": 45,
    }

    expected[null_field] = None

    assert result == expected


# ==========================================
# HTTP ERROR HANDLING
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "status_code",
    [
        400,
        401,
        404,
        429,
        500,
        502,
        503,
        504,
    ],
)
async def test_air_quality_http_failure(
    mock_http,
    status_code,
):

    mock_json_response(
        mock_http,
        {"error": True},
        status=status_code,
    )

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": (
            f"Air quality service returned HTTP "
            f"{status_code}"
        ),
    }


# ==========================================
# TIMEOUT HANDLING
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
async def test_air_quality_timeout(
    mock_http,
    exception_type,
):

    def handler(request):

        raise exception_type(
            "Simulated air-quality timeout",
            request=request,
        )

    mock_http(handler)

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Air quality service timed out",
    }


# ==========================================
# NETWORK FAILURE HANDLING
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
async def test_air_quality_network_failure(
    mock_http,
    exception_type,
):

    def handler(request):

        raise exception_type(
            "Simulated air-quality network failure",
            request=request,
        )

    mock_http(handler)

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Air quality service request failed",
    }

    # ==========================================
# AIR QUALITY — MEASUREMENT VALIDATION
# ==========================================

AIR_QUALITY_FIELDS = (
    "pm10",
    "pm2_5",
    "carbon_monoxide",
    "european_aqi",
)


@pytest.mark.asyncio
@pytest.mark.parametrize("field", AIR_QUALITY_FIELDS)
@pytest.mark.parametrize(
    "invalid_value",
    [
        -1,
        -12.7,
        True,
        False,
        "7.2",
        "invalid",
        [],
        {},
    ],
)
async def test_air_quality_rejects_invalid_measurement(
    mock_http,
    field,
    invalid_value,
):
    payload = air_quality_payload()
    payload["current"][field] = invalid_value

    mock_json_response(mock_http, payload)

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    expected = {
        "status": "available",
        **air_quality_payload()["current"],
    }

    expected[field] = None

    assert result == expected


# ==========================================
# AIR QUALITY — NONFINITE MEASUREMENTS
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize("field", AIR_QUALITY_FIELDS)
@pytest.mark.parametrize(
    "invalid_number",
    [
        "NaN",
        "Infinity",
        "-Infinity",
    ],
)
async def test_air_quality_rejects_nonfinite_measurement(
    mock_http,
    field,
    invalid_number,
):
    measurements = {
        "pm10": "7.9",
        "pm2_5": "7.2",
        "carbon_monoxide": "173.0",
        "european_aqi": "45",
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
            status_code=200,
            content=content,
            headers={
                "Content-Type": "application/json",
            },
        )

    mock_http(handler)

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    expected = {
        "status": "available",
        **air_quality_payload()["current"],
    }

    expected[field] = None

    assert result == expected


# ==========================================
# AIR QUALITY — INVALID RESPONSE STRUCTURE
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
async def test_air_quality_invalid_response_structure(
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

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Invalid air quality response structure",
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
async def test_air_quality_invalid_current_structure(
    mock_http,
    current,
):
    mock_json_response(
        mock_http,
        {"current": current},
    )

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Air quality data missing from response",
    }


# ==========================================
# AIR QUALITY — MALFORMED JSON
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
async def test_air_quality_invalid_json(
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

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "Air quality service returned invalid JSON",
    }


# ==========================================
# AIR QUALITY — ALL MEASUREMENTS INVALID
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize(
    "current",
    [
        {
            "pm10": None,
            "pm2_5": None,
            "carbon_monoxide": None,
            "european_aqi": None,
        },
        {
            "pm10": -1,
            "pm2_5": "invalid",
            "carbon_monoxide": True,
            "european_aqi": -20,
        },
        {
            "unrelated_field": 100,
        },
    ],
)
async def test_air_quality_all_measurements_invalid(
    mock_http,
    current,
):
    mock_json_response(
        mock_http,
        {"current": current},
    )

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "unavailable",
        "error": "No valid air quality measurements returned",
    }


# ==========================================
# AIR QUALITY — SINGLE VALID MEASUREMENT
# ==========================================

@pytest.mark.asyncio
@pytest.mark.parametrize("field", AIR_QUALITY_FIELDS)
async def test_air_quality_preserves_single_valid_measurement(
    mock_http,
    field,
):
    current = {
        name: None
        for name in AIR_QUALITY_FIELDS
    }

    current[field] = 0

    mock_json_response(
        mock_http,
        {"current": current},
    )

    result = await get_air_quality(
        LATITUDE,
        LONGITUDE,
    )

    assert result == {
        "status": "available",
        **current,
    }   