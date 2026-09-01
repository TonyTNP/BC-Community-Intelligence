import { useState } from "react";
import "./App.css";

type Snapshot = {
  location: {
    city: string;
    latitude: number;
    longitude: number;
    country: string | null;
  };

  weather: {
    status: "available" | "unavailable";
    temperature_c: number | null;
    wind_speed_kmh: number | null;
    weather_code: number | null;
    error?: string | null;
  };

  air_quality: {
    status: "available" | "unavailable";
    pm10: number | null;
    pm2_5: number | null;
    carbon_monoxide: number | null;
    european_aqi: number | null;
    error?: string | null;
  };

  execution: {
    mode: string;
    duration_seconds: number;
    services_requested: number;
    services_available: number;
  };

  summary: string;
};

/*
 * Converts the numerical weather code returned by the API
 * into something meaningful to the user.
 */
function getWeatherDescription(code: number | null) {
  if (code === null) return "Unavailable";

  if (code === 0) return "Clear";
  if (code <= 3) return "Partly cloudy";
  if (code <= 48) return "Foggy";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Rain showers";
  if (code <= 86) return "Snow showers";
  if (code >= 95) return "Thunderstorms";

  return "Mixed conditions";
}

/*
 * Selects a simple visual indicator for the
 * current weather conditions.
 */
function getWeatherIcon(code: number | null) {
  if (code === null) return "—";

  if (code === 0) return "☀️";
  if (code <= 3) return "⛅";
  if (code <= 48) return "🌫️";
  if (code <= 67) return "🌧️";
  if (code <= 77) return "❄️";
  if (code <= 82) return "🌦️";
  if (code <= 86) return "🌨️";
  if (code >= 95) return "⛈️";

  return "🌤️";
}

/*
 * Converts the European AQI value into
 * a human-readable air-quality category.
 */
function getAirQualityLabel(aqi: number | null) {
  if (aqi === null) return "Unavailable";

  if (aqi <= 20) return "Good";
  if (aqi <= 40) return "Fair";
  if (aqi <= 60) return "Moderate";
  if (aqi <= 80) return "Poor";
  if (aqi <= 100) return "Very poor";

  return "Extremely poor";
}

/*
 * Provides a visual indicator for air quality.
 */
function getAirQualityIcon(aqi: number | null) {
  if (aqi === null) return "—";

  if (aqi <= 20) return "🍃";
  if (aqi <= 40) return "🌿";
  if (aqi <= 60) return "😐";
  if (aqi <= 80) return "😷";
  if (aqi <= 100) return "⚠️";

  return "🚨";
}

function App() {
  const [city, setCity] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  /*
   * Sends the city entered by the user to our FastAPI backend.
   */
  async function handleSearch() {
    const trimmedCity = city.trim();

    if (!trimmedCity) {
      setError("Enter a community to search.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `http://127.0.0.1:8000/community-snapshot?city=${encodeURIComponent(
          trimmedCity
        )}`
      );

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error(`Could not find "${trimmedCity}".`);
        }

        throw new Error(
          "The community service is temporarily unavailable."
        );
      }

      const data: Snapshot = await response.json();

      setSnapshot(data);
    } catch (err) {
      setSnapshot(null);

      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Something went wrong.");
      }
    } finally {
      setLoading(false);
    }
  }

  /*
   * Clears the current search and dashboard.
   */
  function handleClear() {
    setCity("");
    setSnapshot(null);
    setError("");
  }

  /*
   * Allows the user to press Enter instead of
   * clicking the Search button.
   */
  function handleKeyDown(
    event: React.KeyboardEvent<HTMLInputElement>
  ) {
    if (event.key === "Enter") {
      handleSearch();
    }
  }

  return (
    <main className="app-shell">

      {/* HERO / SEARCH SECTION */}

      <section className="hero">
        <p className="eyebrow">COMMUNITY COMPASS</p>

        <h1>Know what matters in your community.</h1>

        <p className="hero-copy">
          Search a city to get a clear snapshot of local weather,
          air quality, and community conditions in one place.
        </p>

        <div className="search-row">
          <input
            type="text"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search a community..."
            aria-label="Search a community"
          />

          <button
            type="button"
            onClick={handleSearch}
            disabled={loading}
          >
            {loading ? "Searching..." : "Search"}
          </button>

          {snapshot && (
            <button
              type="button"
              className="clear-button"
              onClick={handleClear}
            >
              Clear
            </button>
          )}
        </div>

        {error && (
          <p className="error-message">{error}</p>
        )}
      </section>

      {/* DASHBOARD - ONLY DISPLAY AFTER A SUCCESSFUL SEARCH */}

      {snapshot && (
        <section className="dashboard">

          {/* LOCATION */}

          <div className="location-heading">
            <div>
              <p className="section-label">
                CURRENT COMMUNITY
              </p>

              <h2>
                {snapshot.location.city},{" "}
                {snapshot.location.country}
              </h2>
            </div>

            <p className="updated-text">
              Updated in{" "}
              {snapshot.execution.duration_seconds}s
            </p>
          </div>

          {/* WEATHER + AIR QUALITY CARDS */}

          <div className="card-grid">

            {/* ========================= */}
            {/* WEATHER CARD STARTS HERE */}
            {/* ========================= */}

            <article className="data-card">
              <div className="card-header">
                <p className="card-label">Weather</p>

                <span
                  className="status-icon"
                  aria-hidden="true"
                >
                  {getWeatherIcon(
                    snapshot.weather.weather_code
                  )}
                </span>
              </div>

              {snapshot.weather.status === "available" ? (
                <>
                  <p className="primary-value">
                    {snapshot.weather.temperature_c}°C
                  </p>

                  <p className="condition-label">
                    {getWeatherDescription(
                      snapshot.weather.weather_code
                    )}
                  </p>

                  <p className="secondary-value">
                    Wind{" "}
                    {snapshot.weather.wind_speed_kmh} km/h
                  </p>
                </>
              ) : (
                <div className="unavailable-state">
                  <p className="condition-label">
                    Weather unavailable
                  </p>

                  <p className="secondary-value">
                    {snapshot.weather.error ??
                      "Unable to retrieve current conditions."}
                  </p>
                </div>
              )}
            </article>

            {/* ========================= */}
            {/* AIR QUALITY CARD STARTS */}
            {/* ========================= */}

            <article className="data-card">
              <div className="card-header">
                <p className="card-label">
                  Air Quality
                </p>

                <span
                  className="status-icon"
                  aria-hidden="true"
                >
                  {getAirQualityIcon(
                    snapshot.air_quality.european_aqi
                  )}
                </span>
              </div>

              {snapshot.air_quality.status ===
              "available" ? (
                <>
                  <p className="primary-value">
                    {getAirQualityLabel(
                      snapshot.air_quality.european_aqi
                    )}
                  </p>

                  <p className="condition-label">
                    AQI{" "}
                    {snapshot.air_quality.european_aqi}
                  </p>

                  <p className="secondary-value">
                    PM2.5{" "}
                    {snapshot.air_quality.pm2_5} µg/m³
                  </p>
                </>
              ) : (
                <div className="unavailable-state">
                  <p className="condition-label">
                    Air quality unavailable
                  </p>

                  <p className="secondary-value">
                    {snapshot.air_quality.error ??
                      "Unable to retrieve air-quality data."}
                  </p>
                </div>
              )}
            </article>
          </div>

          {/* COMMUNITY SUMMARY */}

          <article className="summary-card">
            <p className="card-label">
              Community Snapshot
            </p>

            <p>{snapshot.summary}</p>
          </article>
        </section>
      )}
    </main>
  );
}

export default App;