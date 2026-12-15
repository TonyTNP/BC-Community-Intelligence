# Changelog

All notable changes to Community Compass are documented here.

## [2.0.0] - Unreleased

### Added

- Intelligent geographic search across Canadian communities.
- Geographic disambiguation using provincial and regional information.
- Unique geographic identifiers for community snapshot retrieval.
- Local GeoNames-derived geographic search dataset.
- RapidFuzz-based fallback for misspelled community names.
- Persistent recent community searches.
- Seven-day daily maximum temperature visualization.
- Environmental summary generation.
- Shared environmental validation utilities.
- Independent environmental dataset availability reporting.
- Upstream-aware HTTP 429 cooldown protection.
- Targeted weather-client operational logging.
- Dedicated runtime logging configuration.
- Backend and frontend automated quality gates.
- Reproducible dependency and runtime version configuration.
- Separate staging infrastructure.
- Architecture decision records.
- Deployment and rollback documentation.
- Data attribution documentation.
- Operational incident documentation.

### Changed

- Rebranded the application as Community Compass.
- Improved geographic discovery and location selection.
- Consolidated current weather and forecast retrieval into
  a single upstream HTTP request.
- Reduced environmental HTTP requests per snapshot from
  three to two.
- Improved defensive frontend rendering.
- Hardened weather, forecast and air-quality response validation.
- Improved environmental summary reliability.
- Expanded backend and frontend automated test coverage.
- Updated project and frontend documentation.

### Fixed

- Ambiguous geographic location selection.
- Invalid environmental measurements reaching presentation logic.
- Malformed and incomplete forecast handling.
- Unnecessary upstream requests during active weather cooldowns.
- Staging cross-origin authorization configuration.

### Performance

- 50% reduction in weather HTTP requests per environmental snapshot.
- 33.33% reduction in total environmental HTTP requests per snapshot.
- 25.59% reduction in median local processing latency in the
  recorded controlled architecture benchmark.

Controlled benchmark results are not production performance
guarantees or equivalent provider-weighted quota savings.

### Quality Assurance

- 943 passing backend automated tests.
- 769 passing frontend automated tests.
- 1,712 passing automated tests in the verified development baseline.
- 100% measured backend statement and branch coverage.
- 100% measured frontend coverage within the configured scope.
- Automated dependency, type, lint and build verification.
- Staging frontend and backend integration acceptance.

### Known Limitations

- External provider quotas and availability.
- Process-local cooldown state.
- Free hosting cold-start latency.
- No distributed caching or request coalescing.
- European AQI is not equivalent to Canadian AQHI.

## Previous Development

Community Compass originated as a Python-based multi-API
automation project focused on geographic resolution,
environmental data retrieval and asynchronous orchestration.

The initial concurrency optimization reduced measured mean
response time by approximately 21% across five runs per
architecture.

Subsequent development introduced a React frontend and
expanded the project into a full-stack application.
