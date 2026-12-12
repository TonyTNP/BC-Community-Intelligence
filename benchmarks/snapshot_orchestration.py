"""
Controlled architectural benchmark for Community Compass.

Compare three-operation environmental retrieval against
two-operation combined retrieval using real clients and
simulated HTTP transport.

No live external network requests are performed.
"""

import asyncio
import statistics
import time
from collections import Counter
from unittest.mock import patch

import httpx

from app.clients import weather
from app.clients.weather import (
    get_weather,
    get_daily_forecast,
    get_weather_and_forecast,
)
from app.clients.air_quality import get_air_quality


LATITUDE = 49.24966
LONGITUDE = -123.11934

WARMUP_RUNS = 5
MEASURED_RUNS = 30

WEATHER_PAYLOAD = {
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

AIR_QUALITY_PAYLOAD = {
    "current": {
        "pm10": 6.7,
        "pm2_5": 5.7,
        "carbon_monoxide": 103.0,
        "european_aqi": 21.0,
    }
}


async def original_architecture():
    """Reproduce the original three-operation orchestration."""

    return await asyncio.gather(
        get_weather(LATITUDE, LONGITUDE),
        get_air_quality(LATITUDE, LONGITUDE),
        get_daily_forecast(LATITUDE, LONGITUDE),
    )


async def optimized_architecture():
    """Execute the new two-operation orchestration."""

    weather_result, air_quality = await asyncio.gather(
        get_weather_and_forecast(LATITUDE, LONGITUDE),
        get_air_quality(LATITUDE, LONGITUDE),
    )

    current_weather, forecast = weather_result

    return current_weather, air_quality, forecast


async def benchmark_scenario(name, delay):

    requests = []

    original_client = httpx.AsyncClient

    async def handler(request):

        requests.append(request)

        if delay:
            await asyncio.sleep(delay)

        if request.url.host == "api.open-meteo.com":

            payload = {}

            if "current" in request.url.params:
                payload["current"] = WEATHER_PAYLOAD["current"]

            if "daily" in request.url.params:
                payload["daily"] = WEATHER_PAYLOAD["daily"]

            assert payload

            return httpx.Response(200, json=payload)

        if request.url.host == "air-quality-api.open-meteo.com":

            return httpx.Response(
                200,
                json=AIR_QUALITY_PAYLOAD,
            )

        raise AssertionError(
            f"Unexpected outbound request: {request.url}"
        )

    transport = httpx.MockTransport(handler)

    def client_factory(*args, **kwargs):

        kwargs["transport"] = transport

        return original_client(*args, **kwargs)

    measurements = {
        "Original": [],
        "Optimized": [],
    }

    request_totals = {
        "Original": Counter(),
        "Optimized": Counter(),
    }

    async def measure(label, operation, record=True):

        requests.clear()

        started = time.perf_counter()

        result = await operation()

        elapsed_ms = (
            time.perf_counter() - started
        ) * 1000

        assert len(result) == 3

        assert all(
            dataset["status"] == "available"
            for dataset in result
        )

        expected_requests = (
            3 if label == "Original" else 2
        )

        assert len(requests) == expected_requests

        counts = Counter(
            request.url.host
            for request in requests
        )

        assert counts["api.open-meteo.com"] == (
            2 if label == "Original" else 1
        )

        assert counts["air-quality-api.open-meteo.com"] == 1

        if record:

            measurements[label].append(elapsed_ms)

            request_totals[label].update(counts)

        return tuple(result)

    with (
        patch.object(
            httpx,
            "AsyncClient",
            client_factory,
        ),
        patch.object(
            weather,
            "_cooldown_until",
            0.0,
        ),
    ):

        # Warm up both execution paths.

        for _ in range(WARMUP_RUNS):

            old_result = await measure(
                "Original",
                original_architecture,
                record=False,
            )

            new_result = await measure(
                "Optimized",
                optimized_architecture,
                record=False,
            )

            assert old_result == new_result

        # Alternate execution order to reduce ordering bias.

        for index in range(MEASURED_RUNS):

            if index % 2 == 0:

                old_result = await measure(
                    "Original",
                    original_architecture,
                )

                new_result = await measure(
                    "Optimized",
                    optimized_architecture,
                )

            else:

                new_result = await measure(
                    "Optimized",
                    optimized_architecture,
                )

                old_result = await measure(
                    "Original",
                    original_architecture,
                )

            assert old_result == new_result

    print("\n" + "=" * 68)
    print(name)
    print("=" * 68)

    print(
        f"Simulated HTTP delay: {delay * 1000:.0f} ms"
    )

    print(f"Warm-up runs per architecture: {WARMUP_RUNS}")
    print(f"Measured runs per architecture: {MEASURED_RUNS}")

    print(
        f"\n{'Metric':<34}"
        f"{'Original':>16}"
        f"{'Optimized':>16}"
    )

    print("-" * 66)

    for metric, function in [
        ("Mean latency (ms)", statistics.mean),
        ("Median latency (ms)", statistics.median),
        ("Minimum latency (ms)", min),
        ("Maximum latency (ms)", max),
        (
            "P95 latency (ms)",
            lambda values: statistics.quantiles(
                values,
                n=100,
                method="inclusive",
            )[94],
        ),
        (
            "Standard deviation (ms)",
            statistics.stdev,
        ),
    ]:

        old = function(measurements["Original"])
        new = function(measurements["Optimized"])

        print(
            f"{metric:<34}"
            f"{old:>16.3f}"
            f"{new:>16.3f}"
        )

    old_counts = request_totals["Original"]
    new_counts = request_totals["Optimized"]

    for metric, old, new in [
        (
            "Total HTTP requests",
            sum(old_counts.values()),
            sum(new_counts.values()),
        ),
        (
            "Weather HTTP requests",
            old_counts["api.open-meteo.com"],
            new_counts["api.open-meteo.com"],
        ),
        (
            "Air-quality HTTP requests",
            old_counts["air-quality-api.open-meteo.com"],
            new_counts["air-quality-api.open-meteo.com"],
        ),
    ]:

        print(
            f"{metric:<34}"
            f"{old:>16}"
            f"{new:>16}"
        )

    old_median = statistics.median(
        measurements["Original"]
    )

    new_median = statistics.median(
        measurements["Optimized"]
    )

    latency_change = (
        (old_median - new_median)
        / old_median
        * 100
    )

    request_reduction = (
        (
            sum(old_counts.values())
            - sum(new_counts.values())
        )
        / sum(old_counts.values())
        * 100
    )

    print(
        f"\nMedian latency reduction: "
        f"{latency_change:.2f}%"
    )

    print(
        f"HTTP request reduction: "
        f"{request_reduction:.2f}%"
    )

    print("PASS: Identical logical datasets")
    print("PASS: Expected HTTP request counts")
    print("PASS: No live external network requests")


async def main():

    await benchmark_scenario(
        "SCENARIO 1: Local processing overhead",
        delay=0.0,
    )

    await benchmark_scenario(
        "SCENARIO 2: Simulated network latency",
        delay=0.1,
    )

    print("\nAll benchmark assertions passed.")


if __name__ == "__main__":
    asyncio.run(main())
