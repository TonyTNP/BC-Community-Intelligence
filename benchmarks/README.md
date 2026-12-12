# Community Compass Architecture Benchmarks

## Purpose

Evaluate the resource efficiency and execution latency of
consolidating current weather and seven-day forecast retrieval
into a single upstream HTTP request.

## Architecture

Original:
- Current weather request
- Air-quality request
- Seven-day forecast request
- Three concurrent environmental operations

Optimized:
- Combined current weather and forecast request
- Independent air-quality request
- Two concurrent environmental operations

Both architectures return three logical environmental datasets.

## Reproduction

From the repository root, activate the Python virtual environment:

    source .venv/bin/activate

Install development dependencies if required:

    python -m pip install -r requirements-dev.txt

Execute the benchmark:

    PYTHONPATH="$PWD" python benchmarks/snapshot_orchestration.py

## Methodology

- Real environmental client implementations
- HTTPX MockTransport for deterministic upstream responses
- Five warm-up runs per architecture per scenario
- Thirty measured runs per architecture per scenario
- Alternating measurement order
- Zero-delay and 100 ms simulated network scenarios
- Dataset equivalence assertions
- Outbound HTTP request count assertions
- No live external network requests

## Recorded Results

Recorded on macOS using Python 3.14.10.

### Local processing overhead

| Metric | Original | Optimized |
|---|---:|---:|
| Mean latency | 0.345 ms | 0.253 ms |
| Median latency | 0.334 ms | 0.249 ms |
| P95 latency | 0.421 ms | 0.269 ms |
| Standard deviation | 0.038 ms | 0.020 ms |

Median latency reduction: 25.59%.

### Simulated network latency

| Metric | Original | Optimized |
|---|---:|---:|
| Mean latency | 103.149 ms | 103.009 ms |
| Median latency | 103.240 ms | 103.179 ms |
| P95 latency | 103.514 ms | 103.348 ms |

Median latency reduction: 0.06%.

### HTTP request efficiency

Per 30 measured snapshots:

| Metric | Original | Optimized |
|---|---:|---:|
| Weather HTTP requests | 60 | 30 |
| Air-quality HTTP requests | 30 | 30 |
| Total environmental requests | 90 | 60 |

Weather request reduction: 50%.

Environmental request reduction: 33.33%.

## Correctness Verification

Both architectures returned identical logical datasets.
All benchmark assertions passed.

The associated backend regression suite passed 929 tests
with 100% measured statement and branch coverage.

## Limitations

The original orchestration is reconstructed using the current
environmental client implementations. This is not an exact
historical commit-to-commit comparison.

The benchmark excludes geographic resolution, frontend rendering,
real network connections, TLS negotiation, provider processing,
deployment cold starts and production traffic variability.

The reported request reductions do not necessarily correspond
to equivalent reductions in provider-weighted quota consumption.

Simulated latency measurements must not be interpreted as
production latency guarantees.

The recorded benchmark output is available in
snapshot_orchestration_results.txt.
