# BC Community Intelligence Platform

A Python/FastAPI automation project that integrates multiple external APIs into a single workflow, validates and normalizes the returned data, executes independent API calls concurrently, handles partial service failures gracefully, and produces a summarized community snapshot.

## Problem

Community information is often spread across separate services. This project demonstrates how multiple APIs can be orchestrated into one product so a user can request a city and receive consolidated location, weather, and air-quality information in a single response.

## Architecture

```text
User Request
    ↓
FastAPI Endpoint
    ↓
Geocoding API
    ↓
Latitude / Longitude
    ↓
┌─────────────────┐
│                 │
Weather API   Air Quality API
│                 │
└────────┬────────┘
         ↓
Concurrent Aggregation
         ↓
Pydantic Validation
         ↓
Summary Generation
         ↓
Unified JSON Response
```

## APIs Used

* Open-Meteo Geocoding API
* Open-Meteo Weather API
* Open-Meteo Air Quality API

## Key Features

* Multi-API orchestration
* Asynchronous HTTP requests using `httpx`
* Concurrent downstream API execution using `asyncio.gather()`
* Pydantic data validation
* Structured error handling
* Graceful degradation when an upstream service fails
* Execution-time benchmarking
* Human-readable summary generation
* Automated testing with Pytest
* FastAPI Swagger/OpenAPI documentation

## Performance

The original implementation called the downstream APIs sequentially.

Five sequential runs produced an average response time of approximately:

```text
3.319 seconds
```

After refactoring the independent weather and air-quality requests to execute concurrently using `asyncio.gather()`, five runs averaged:

```text
2.621 seconds
```

This reduced end-to-end response time by approximately 21%.

Geocoding remains sequential because the downstream APIs depend on the latitude and longitude returned by that service.

## Reliability

Each external API client handles:

* request timeouts
* HTTP errors
* network failures
* missing response data

If one downstream service fails, the application still returns useful information from the remaining service rather than failing the entire workflow.

## Validation

Pydantic models define and validate the internal data contract for:

* location data
* weather data
* air-quality data
* execution metadata
* the final community snapshot

## Testing

The project includes automated Pytest coverage for:

* valid model creation
* invalid data rejection
* invalid status values
* negative execution times
* health endpoint behaviour
* location-not-found responses
* successful community snapshots
* partial upstream service failures

Run tests with:

```bash
python -m pytest -v
```

## Run Locally

Install dependencies:

```bash
python -m pip install -r requirements.txt
```

Start the application:

```bash
python -m uvicorn app.main:app --reload
```

Open the interactive API documentation:

```text
http://127.0.0.1:8000/docs
```

## Example Request

```text
GET /community-snapshot?city=Victoria
```

## Example Response

```json
{
  "location": {
    "city": "Victoria",
    "latitude": 48.4359,
    "longitude": -123.35155,
    "country": "Canada"
  },
  "weather": {
    "status": "available",
    "temperature_c": 14.4,
    "wind_speed_kmh": 10.3,
    "weather_code": 3
  },
  "air_quality": {
    "status": "available",
    "pm10": 6.7,
    "pm2_5": 5.7,
    "carbon_monoxide": 103.0,
    "european_aqi": 21.0
  },
  "execution": {
    "mode": "concurrent",
    "duration_seconds": 2.621,
    "services_requested": 2,
    "services_available": 2
  },
  "summary": "Victoria currently has a temperature of 14.4°C with winds around 10.3 km/h. Air quality is currently fair with an AQI of 21."
}
```

## Future Improvements

* Connection pooling with a shared HTTP client
* Retry logic with exponential backoff
* Structured logging and monitoring
* Caching
* Docker deployment
* Authentication or API gateway
* Additional BC government and public-service data sources
