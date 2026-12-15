
# Community Compass

### Intelligent community discovery and environmental insights across Canada

Community Compass is a full-stack application that helps users explore Canadian communities through geographic search, current weather conditions, air-quality measurements and seven-day temperature forecasts.

The platform combines multiple external data sources into a unified, validated environmental snapshot through an asynchronous and resilient backend architecture.

Developed by Ashton Majachani.

## Project Overview

Community information is often distributed across independent services. Community Compass consolidates these services into a single application, allowing users to discover communities and understand their environmental conditions without navigating multiple platforms.

Originally developed as a Python automation and multi-API orchestration project, Community Compass has evolved into a full-stack application with intelligent geographic discovery, defensive data validation, automated quality gates and operational resilience.

## Key Features

### Intelligent Geographic Discovery

- Search for communities across Canada.
- Disambiguate locations using provincial and regional information.
- Resolve locations using unique geographic identifiers.
- Support misspelled community names through local fuzzy-search fallback.
- Preserve recent searches across browser sessions.

### Environmental Intelligence

- Current temperature, wind speed and weather conditions.
- Air-quality measurements and European Air Quality Index.
- Seven-day daily maximum temperature visualization.
- Automatically generated environmental summaries.
- Graceful presentation of unavailable environmental data.

### Reliability and Performance

- Asynchronous API integration using HTTPX.
- Concurrent environmental retrieval using asyncio.
- Consolidated weather and forecast requests.
- Independent validation of environmental datasets.
- HTTP 429 rate-limit protection.
- Upstream-aware cooldown management.
- Structured operational logging.
- Graceful degradation during partial upstream failures.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Python, FastAPI, Pydantic |
| HTTP integration | HTTPX, asyncio |
| Geographic search | Open-Meteo, GeoNames, RapidFuzz |
| Backend testing | Pytest, pytest-asyncio, Coverage.py |
| Frontend testing | Vitest, Testing Library |
| Continuous integration | GitHub Actions |
| Frontend hosting | Vercel |
| Backend hosting | Render |

## System Architecture

```mermaid
flowchart TD
    U[User] --> F[React Frontend]

    F -->|Location search| G[FastAPI Search Endpoint]
    G --> O[Open-Meteo Geocoding]
    O --> P{Primary search outcome}

    P -->|Matches found| R[Location Suggestions]
    P -->|No matches| L[Local GeoNames Fuzzy Search]
    P -->|Upstream error| X[Search Error Response]
    L --> R

    R --> F
    X --> F

    F -->|Selected geographic ID| B[FastAPI Snapshot Endpoint]
    B --> C[Resolve Geographic Coordinates]
    C --> E[Concurrent Environmental Orchestration]

    E --> W[Combined Weather and Forecast Client]
    E --> A[Air Quality Client]

    W --> K{Cooldown active?}
    K -->|No| M[Open-Meteo Weather API]
    K -->|Yes| N[Weather and Forecast Unavailable]

    A --> Q[Open-Meteo Air Quality API]

    M --> V[Independent Dataset Validation]
    N --> V
    Q --> V

    V --> S[Environmental Summary Generation]
    S --> J[Unified Community Snapshot]
    J --> F
```

Geographic resolution establishes the location identity and coordinates before environmental retrieval begins.

Current weather and seven-day forecast data are retrieved through a combined upstream request. Air-quality retrieval executes concurrently as an independent operation.

The resulting datasets are validated and normalized before being assembled into a unified response.

## Engineering Performance

### Initial Concurrency Optimization

The original implementation retrieved environmental information sequentially.

| Architecture | Mean response time |
|---|---:|
| Sequential retrieval | 3.319 seconds |
| Concurrent retrieval | 2.621 seconds |

The initial refactoring reduced measured response time by approximately 21% across five runs per architecture.

### Environmental Request Consolidation

The subsequent architecture combines current weather and forecast retrieval into a single HTTP request.

| Metric | Previous | Optimized |
|---|---:|---:|
| Weather requests per snapshot | 2 | 1 |
| Air-quality requests per snapshot | 1 | 1 |
| Total environmental requests | 3 | 2 |
| Logical environmental datasets | 3 | 3 |

This represents:

- 50% fewer weather HTTP requests.
- 33.33% fewer environmental HTTP requests.
- No reduction in logical environmental datasets.

### Controlled Architecture Benchmark

| Metric | Previous | Optimized |
|---|---:|---:|
| Local median latency | 0.334 ms | 0.249 ms |
| Local P95 latency | 0.421 ms | 0.269 ms |
| Simulated network median | 103.240 ms | 103.179 ms |

The controlled benchmark recorded a 25.59% reduction in median local processing latency.

These measurements use deterministic mocked upstream responses and are not production latency guarantees. Request-count reductions do not necessarily represent equivalent provider-weighted quota savings.

See [Architecture Benchmarks](benchmarks/README.md) for methodology, reproduction instructions and limitations.

## Reliability and Operational Resilience

External services can experience network failures, timeouts, invalid responses and rate limiting.

Community Compass handles these conditions through:

- Explicit HTTP request timeouts.
- Structured error handling.
- Independent environmental validation.
- Partial-service availability reporting.
- Defensive frontend rendering.
- Process-local weather cooldown protection.
- Operational logging for upstream failures and recovery.

When the weather provider returns HTTP 429, the application activates a cooldown based on supported upstream rate-limit headers or a default fallback duration.

Subsequent weather requests are suppressed during the cooldown. Independent services remain available where possible.

Weather retrieval resumes when a subsequent request arrives after the cooldown expires.

This behaviour was verified in the deployed staging environment during an actual upstream rate-limit incident.

## Quality Assurance

The V2 development baseline includes:

| Test suite | Passing tests | Measured coverage |
|---|---:|---:|
| Backend | 943 | 100% |
| Frontend | 769 | 100% |
| Total | 1,712 | |

Backend coverage includes statements and branches. Frontend coverage includes statements, branches, functions and lines within the configured coverage scope.

GitHub Actions enforces backend and frontend quality gates, including automated testing, coverage thresholds, dependency checks, type checking, linting and production build verification.

Measured coverage does not guarantee the absence of defects.

## Getting Started

### Prerequisites

- Git
- Python 3.14.10
- Node.js 26.13.1
- npm 11.20.0

Version configuration is maintained in the repository.

### Clone the Repository

```bash
git clone https://github.com/TonyTNP/BC-Community-Intelligence.git

cd BC-Community-Intelligence
```

### Backend Setup

```bash
python -m venv .venv

source .venv/bin/activate

python -m pip install -r requirements-dev.txt

python -m uvicorn app.main:app --reload
```

The backend is available at:

http://127.0.0.1:8000

Interactive API documentation:

http://127.0.0.1:8000/docs

### Frontend Setup

Open a second terminal from the repository root.

```bash
cd frontend

npm ci

VITE_API_BASE_URL=http://127.0.0.1:8000 npm run dev
```

Open:

http://localhost:5173

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | / | API entry point |
| GET | /health | Service health |
| GET | /locations/search | Geographic discovery |
| GET | /location | Location resolution |
| GET | /weather | Current weather |
| GET | /forecast | Temperature forecast |
| GET | /community-snapshot | Consolidated environmental snapshot |

### Geographic Search

```bash
curl "http://127.0.0.1:8000/locations/search?q=Vancouver&limit=10"
```

### Community Snapshot

```bash
curl "http://127.0.0.1:8000/community-snapshot?location_id=6173331"
```

The snapshot endpoint also supports city-based lookup.

```bash
curl "http://127.0.0.1:8000/community-snapshot?city=Victoria"
```

A snapshot response includes:

- Geographic identity and coordinates.
- Current weather.
- Air-quality measurements.
- Seven-day temperature forecast.
- Execution metadata.
- Environmental summary.

An HTTP 200 response may contain partially unavailable environmental datasets. Consumers should inspect each dataset's availability status.

## Running Tests

### Backend

From the repository root:

```bash
source .venv/bin/activate

python -m pytest --cov=app --cov-report=term-missing
```

### Frontend

```bash
cd frontend

npm ci

npm run typecheck

npm run lint

npm run test:coverage

npm run build
```

## Operational Logging

To start the backend with the diagnostic logging configuration:

```bash
python -m uvicorn app.main:app \
  --host 127.0.0.1 \
  --port 8000 \
  --log-config logging.json
```

Weather-client events distinguish upstream success, rate limiting, cooldown activation, suppressed requests, timeouts and other request failures.

## Deployment

Community Compass uses separate staging and production environments.

- Vercel hosts the frontend.
- Render hosts the FastAPI backend.
- GitHub Actions provides automated quality verification.
- Environment variables configure API connectivity and authorized frontend origins.

Frontend and backend integration is verified in staging before production release.

## Data Sources and Attribution

Environmental and geocoding data are provided by [Open-Meteo](https://open-meteo.com/).

The local geographic search dataset is derived from [GeoNames](https://www.geonames.org/).

These data sources are distributed under the [Creative Commons Attribution 4.0 International licence](https://creativecommons.org/licenses/by/4.0/).

Community Compass transforms source data through geographic filtering, normalization, validation, aggregation and visualization.

The hosted Open-Meteo free API is subject to non-commercial usage restrictions and provider rate limits.

See the [Open-Meteo Terms of Use](https://open-meteo.com/en/terms) and [GeoNames Terms and Conditions](https://www.geonames.org/export/).

## Known Limitations

- External API availability and quotas can affect environmental data retrieval.
- Weather cooldown state is local to the backend process.
- Free hosting infrastructure may introduce cold-start latency.
- Geographic fallback data requires periodic updates.
- European AQI is not equivalent to the Canadian Air Quality Health Index.
- Environmental information is informational and should not replace official weather warnings or public-health guidance.

## Future Roadmap

- Shared HTTP connection pooling.
- Caching and data freshness management.
- Advanced API resilience and request coordination.
- Expanded environmental measurements.
- Enhanced dashboard visualization.
- Community comparisons.
- Saved communities and geographic visualization.
- Progressive Web App capabilities.

## Author

**Ashton Majachani**

Software Engineering, University of Victoria

GitHub: [TonyTNP](https://github.com/TonyTNP)

## Documentation

| Document | Description |
|---|---|
| [System Architecture](docs/ARCHITECTURE.md) | Architecture and engineering decisions |
| [Deployment Runbook](docs/DEPLOYMENT.md) | Deployment, diagnostics and rollback |
| [Data Attribution](docs/ATTRIBUTION.md) | Third-party data sources and usage |
| [Performance Benchmarks](benchmarks/README.md) | Benchmark methodology and results |
| [Frontend Guide](frontend/README.md) | Frontend development and testing |
| [Changelog](CHANGELOG.md) | Application release history |
| [Weather Rate-Limit Incident](docs/incidents/2026-12-12-weather-rate-limit.md) | Operational failure, mitigation and recovery |
