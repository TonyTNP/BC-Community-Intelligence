
# Community Compass — Frontend

The Community Compass frontend provides an interactive interface for discovering Canadian communities and exploring their environmental conditions.

It communicates with the FastAPI backend through REST endpoints and presents validated geographic, weather, air-quality and forecast information.

## Technology Stack

- React
- TypeScript
- Vite
- Tailwind CSS
- Vitest
- React Testing Library
- Oxlint

## Features

- Intelligent geographic search.
- Geographic disambiguation using provincial and regional information.
- Fuzzy-search fallback through the backend.
- Persistent recent searches.
- Current weather visualization.
- Air-quality measurements and classification.
- Seven-day temperature forecast charts.
- Environmental summaries.
- Defensive rendering of incomplete or unavailable data.
- Responsive application layout.

## Architecture

```mermaid
flowchart TD
    U[User] --> S[Geographic Search]
    S --> A[Backend Search API]
    A --> R[Matching Communities]
    R --> L[Selected Location]
    L --> C[Community Snapshot API]
    C --> V[Defensive Data Validation]
    V --> D[Environmental Dashboard]
    V --> H[Recent Search History]
    D --> W[Weather]
    D --> Q[Air Quality]
    D --> F[Temperature Forecast]
    D --> N[Environmental Summary]
```

The frontend separates geographic discovery from environmental snapshot retrieval.

A selected community is identified using its unique location identifier rather than relying exclusively on a city name.

This reduces geographic ambiguity and ensures that environmental information corresponds to the selected community.

## Local Development

### Prerequisites

- Node.js 26.13.1
- npm 11.20.0
- Running Community Compass backend

From the frontend directory, install dependencies:

```bash
npm ci
```

Start the development server:

```bash
VITE_API_BASE_URL=http://127.0.0.1:8000 npm run dev
```

Open:

http://localhost:5173

The backend must be running separately.

See the [root README](../README.md) for backend installation and startup instructions.

## Environment Configuration

The frontend uses the following environment variable:

| Variable | Purpose |
|---|---|
| VITE_API_BASE_URL | Base URL of the FastAPI backend |

Example local configuration:

```text
VITE_API_BASE_URL=http://127.0.0.1:8000
```

Vite exposes variables prefixed with VITE_ to the browser.

Do not store API keys, credentials or other sensitive information in these variables.

## Backend Integration

The primary endpoints consumed by the frontend are:

| Endpoint | Purpose |
|---|---|
| GET /locations/search | Discover matching communities |
| GET /community-snapshot | Retrieve environmental information |

The frontend uses geographic identifiers when requesting community snapshots.

An HTTP 200 response does not necessarily indicate that every environmental dataset is available.

Each dataset is inspected independently before rendering.

## Data Validation and Resilience

The frontend defensively validates environmental information before displaying it.

Validation includes:

- Finite numerical measurements.
- Non-negative measurements where applicable.
- Supported weather condition codes.
- Valid forecast dates.
- Valid forecast temperature values.
- Environmental availability states.

Unavailable or malformed information is handled without unnecessarily preventing the display of valid independent datasets.

## Recent Searches

Recent community searches are persisted using browser local storage.

This allows users to revisit previously selected communities across browser sessions.

Recent searches are stored locally and do not require a user account or backend database.

## Quality Assurance

The V2 frontend development baseline contains 769 passing automated tests.

Measured coverage within the configured scope:

| Metric | Coverage |
|---|---:|
| Statements | 100% |
| Branches | 100% |
| Functions | 100% |
| Lines | 100% |

Testing covers geographic search, environmental validation, application state, defensive rendering and user interactions.

Measured coverage does not guarantee the absence of defects.

## Development Commands

| Command | Purpose |
|---|---|
| npm ci | Install locked dependencies |
| npm run dev | Start development server |
| npm run typecheck | Verify TypeScript types |
| npm run lint | Perform static analysis |
| npm run test:coverage | Execute tests and enforce coverage |
| npm run build | Generate production build |

## Production Build

```bash
npm ci
npm run typecheck
npm run lint
npm run test:coverage
npm run build
```

The generated production assets are located in:

```text
dist/
```

## Deployment

The frontend is hosted on Vercel.

Separate preview and production environments allow integration testing before public release.

The configured backend URL must correspond to the intended deployment environment.

The backend CORS allowlist must authorize the exact frontend origin.

A stable preview branch URL is preferred for staging integration because deployment-specific URLs may change after each deployment.

## Known Limitations

- Environmental availability depends on upstream services.
- Free backend hosting may introduce cold-start delays.
- Recent searches are specific to the browser and frontend origin.
- European AQI is not equivalent to the Canadian Air Quality Health Index.

## Data Attribution

Environmental and geographic information is provided through Open-Meteo and GeoNames.

See the [root README](../README.md) for data attribution and provider usage information.

## Author

Ashton Majachani

GitHub: [TonyTNP](https://github.com/TonyTNP)
