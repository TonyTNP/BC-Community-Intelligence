# Community Compass — System Architecture

## Architectural Overview

Community Compass follows a layered full-stack architecture
that separates presentation, geographic discovery, environmental
retrieval, validation and response aggregation.

## System Context

```mermaid
flowchart TD
    F[React Frontend]

    subgraph Search[Geographic Discovery]
        G[Search Endpoint] --> O[Open-Meteo Geocoding]
        O --> P{Primary search outcome}

        P -->|Matches found| R[Primary Suggestions]
        P -->|Empty results| L[Local GeoNames RapidFuzz Search]
        P -->|Timeout or upstream failure| X[Search Error Response]

        L --> T[Fuzzy or Empty Suggestions]
    end

    F -->|Search query| G
    R --> F
    T --> F
    X --> F

    subgraph Snapshot[Environmental Snapshot]
        B[Snapshot Endpoint] --> C[Geographic Resolution]
        C --> E[Asyncio Concurrent Orchestration]

        E --> W[Combined Weather and Forecast Client]
        E --> A[Air Quality Client]

        W --> K{Cooldown active?}

        K -->|Yes| N[Unavailable Weather and Forecast]
        K -->|No| M[Open-Meteo Weather API]

        M --> H{HTTP outcome}
        H -->|HTTP 429| D[Activate Cooldown]
        D --> N

        H -->|Other request failure| N
        H -->|Successful JSON response| V[Independent Weather and Forecast Validation]

        A --> Q[Open-Meteo Air Quality API]
        Q --> Y[Air Quality Validation and Failure Handling]

        V --> Z[Dataset Availability and Execution Metadata]
        N --> Z
        Y --> Z

        Z --> S[Environmental Summary Generation]
        S --> J[Unified Community Snapshot]
    end

    F -->|Geographic ID or city| B
    J --> F
```

## Architectural Responsibilities

| Layer | Responsibility |
|---|---|
| Presentation | User interaction and environmental visualization |
| API | Request validation and endpoint contracts |
| Geographic discovery | Location search and identity resolution |
| Service clients | External API communication |
| Orchestration | Concurrent environmental retrieval |
| Validation | Independent dataset normalization |
| Summary | Human-readable environmental interpretation |
| Observability | Operational events and failure diagnostics |

## Geographic Discovery

Primary geographic discovery uses Open-Meteo geocoding.

When primary search returns no matching locations, a local
GeoNames-derived dataset supports fuzzy matching through RapidFuzz.

Unique location identifiers reduce ambiguity between communities
with identical or similar names.

## Environmental Orchestration

Current weather and seven-day forecast retrieval share one
upstream HTTP request.

Air-quality retrieval executes concurrently with the combined
weather request using asyncio.

This preserves three logical environmental datasets while
reducing physical environmental HTTP requests from three to two.

Geographic resolution precedes environmental retrieval because
the downstream services require geographic coordinates.

## Architectural Decision Records

### ADR-001: Asynchronous Environmental Retrieval

Decision:
Execute independent environmental requests concurrently.

Rationale:
Reduce unnecessary sequential network waiting.

Trade-off:
Concurrent execution requires careful handling of partial failures.

### ADR-002: Unique Geographic Identifiers

Decision:
Retrieve community snapshots using selected location identifiers.

Rationale:
Avoid ambiguous city-name resolution.

Trade-off:
Requires a separate geographic discovery workflow.

### ADR-003: Local Fuzzy Search

Decision:
Maintain a GeoNames-derived local geographic dataset.

Rationale:
Support misspelled community names without additional
external fuzzy-search dependencies.

Trade-off:
The local dataset requires periodic maintenance.

### ADR-004: Combined Weather and Forecast Retrieval

Decision:
Consolidate current weather and forecast into one upstream request.

Rationale:
Reduce redundant HTTP requests while preserving public API contracts.

Trade-off:
A shared transport failure can affect both weather and forecast.
Their response payloads remain independently validated.

### ADR-005: Upstream-Aware Cooldown Protection

Decision:
Suppress weather requests during an active rate-limit cooldown.

Rationale:
Avoid unnecessary upstream requests following HTTP 429 responses.

Trade-off:
Cooldown state is process-local and is not coordinated across replicas.

### ADR-006: Independent Dataset Availability

Decision:
Return available environmental datasets when independent services fail.

Rationale:
Preserve useful information rather than failing the entire snapshot.

Trade-off:
Consumers must inspect individual dataset availability states.

### ADR-007: Automated Quality Gates

Decision:
Enforce configured backend and frontend coverage thresholds
through continuous integration.

Rationale:
Prevent regressions and maintain measurable quality standards.

Trade-off:
Comprehensive automated testing requires ongoing maintenance.

Coverage does not guarantee the absence of defects.

## Observability

Weather-client logging distinguishes:

- Successful upstream responses.
- HTTP 429 rate limiting.
- Cooldown activation.
- Suppressed requests.
- Timeouts.
- Network failures.
- Other HTTP failures.
- Invalid JSON responses.

Diagnostic logging is configured through logging.json.

Weather-client events avoid deliberately recording raw response
bodies, request URLs and authentication credentials.

## Current Limitations

- Process-local cooldown state.
- External provider quotas.
- Free hosting cold-start latency.
- No distributed caching or request coalescing.
- No shared HTTP connection pool across incoming requests.
- Geographic dataset maintenance requirements.

These limitations are candidates for subsequent architectural
improvements rather than prerequisites for the V2 release.

## Related Documentation

- [Project README](../README.md)
- [Performance Benchmarks](../benchmarks/README.md)
- [Deployment Runbook](DEPLOYMENT.md)
- [Data Attribution](ATTRIBUTION.md)
