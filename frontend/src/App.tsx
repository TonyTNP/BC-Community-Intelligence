
import { useRef, useState } from "react";
import TemperatureChart from "./components/charts/TemperatureChart";
import "./App.css";

/**
 * Current environmental conditions returned by the
 * Community Compass FastAPI backend.
 */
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

/**
 * Seven-day maximum-temperature forecast returned
 * by GET /forecast.
 */
type TemperatureForecast = {
  location: Snapshot["location"];
  daily: {
    date: string;
    temperature_c: number;
  }[];
};

const API_BASE_URL = "http://127.0.0.1:8000";

/**
 * Converts Open-Meteo weather codes into readable descriptions.
 */
function getWeatherDescription(code: number | null): string {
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

/**
 * Returns an icon representing current weather conditions.
 */
function getWeatherIcon(code: number | null): string {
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

/**
 * Converts European AQI measurements into readable categories.
 */
function getAirQualityLabel(aqi: number | null): string {
  if (aqi === null) return "Unavailable";

  if (aqi <= 20) return "Good";
  if (aqi <= 40) return "Fair";
  if (aqi <= 60) return "Moderate";
  if (aqi <= 80) return "Poor";
  if (aqi <= 100) return "Very poor";

  return "Extremely poor";
}

/**
 * Returns an icon representing European air-quality levels.
 */
function getAirQualityIcon(aqi: number | null): string {
  if (aqi === null) return "—";

  if (aqi <= 20) return "🍃";
  if (aqi <= 40) return "🌿";
  if (aqi <= 60) return "😐";
  if (aqi <= 80) return "😷";
  if (aqi <= 100) return "⚠️";

  return "🚨";
}

/**
 * Main Community Compass application.
 *
 * Retrieves current environmental conditions and forecast data
 * concurrently while keeping forecast failures independent
 * of the main dashboard.
 */
function App() {
  const [city, setCity] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [forecast, setForecast] =
    useState<TemperatureForecast | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [forecastError, setForecastError] = useState("");

  // Identifies the latest search to prevent stale responses.
  const searchIdRef = useRef(0);

  /**
   * Fetches current conditions and seven-day forecasts.
   *
   * Current conditions are required to display the dashboard.
   * Forecast data is optional and fails independently.
   */
  async function handleSearch() {
    const trimmedCity = city.trim();

    if (!trimmedCity) {
      setError("Enter a community to search.");
      return;
    }

    const searchId = ++searchIdRef.current;

    setLoading(true);
    setError("");
    setForecastError("");
    setForecast(null);
    setSnapshot(null);

    try {
      const encodedCity = encodeURIComponent(trimmedCity);

      const [snapshotResult, forecastResult] =
        await Promise.allSettled([
          fetch(
            `${API_BASE_URL}/community-snapshot?city=${encodedCity}`
          ),
          fetch(
            `${API_BASE_URL}/forecast?city=${encodedCity}`
          ),
        ]);

      // Ignore responses from older searches.
      if (searchId !== searchIdRef.current) return;

      if (snapshotResult.status === "rejected") {
        throw new Error(
          "The community service is temporarily unavailable."
        );
      }

      const snapshotResponse = snapshotResult.value;

      if (!snapshotResponse.ok) {
        if (snapshotResponse.status === 404) {
          throw new Error(`Could not find "${trimmedCity}".`);
        }

        throw new Error(
          "The community service is temporarily unavailable."
        );
      }

      const snapshotData: Snapshot =
        await snapshotResponse.json();

      if (searchId !== searchIdRef.current) return;

      setSnapshot(snapshotData);

      // A forecast failure must not hide current conditions.
      if (forecastResult.status === "rejected") {
        setForecastError(
          "The seven-day forecast is temporarily unavailable."
        );
        return;
      }

      const forecastResponse = forecastResult.value;

      if (!forecastResponse.ok) {
        setForecastError(
          "The seven-day forecast is temporarily unavailable."
        );
        return;
      }

      try {
        const forecastData: TemperatureForecast =
          await forecastResponse.json();

        if (searchId !== searchIdRef.current) return;

        setForecast(forecastData);
      } catch {
        if (searchId !== searchIdRef.current) return;

        setForecastError(
          "The forecast response could not be processed."
        );
      }
    } catch (err) {
      if (searchId !== searchIdRef.current) return;

      setSnapshot(null);
      setForecast(null);

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      if (searchId === searchIdRef.current) {
        setLoading(false);
      }
    }
  }

  /**
   * Resets the search input and displayed dashboard data.
   */
  function handleClear() {
    ++searchIdRef.current;

    setCity("");
    setSnapshot(null);
    setForecast(null);
    setError("");
    setForecastError("");
    setLoading(false);
  }

  /**
   * Supports submitting a search using the Enter key.
   */
  function handleKeyDown(
    event: React.KeyboardEvent<HTMLInputElement>
  ) {
    if (event.key === "Enter" && !loading) {
      void handleSearch();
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
            onClick={() => void handleSearch()}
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
          <p className="error-message" role="alert">
            {error}
          </p>
        )}
      </section>

      {/* DASHBOARD */}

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
              Retrieved in{" "}
              {snapshot.execution.duration_seconds}s
            </p>
          </div>

          {/* CURRENT WEATHER + AIR QUALITY */}

          <div className="card-grid">
            {/* WEATHER CARD */}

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

            {/* AIR QUALITY CARD */}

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

              {snapshot.air_quality.status === "available" ? (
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

          {/* SEVEN-DAY TEMPERATURE VISUALIZATION */}

          {forecast && (
            <TemperatureChart data={forecast.daily} />
          )}

          {forecastError && (
            <article
              className="analytics-card"
              role="status"
            >
              <h3 className="analytics-card-title">
                Seven-Day High Temperature Forecast
              </h3>

              <p className="analytics-description">
                {forecastError}
              </p>
            </article>
          )}
        </section>
      )}
    </main>
  );
}

export default App;
