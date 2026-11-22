
import { useRef, useState } from "react";
import TemperatureChart from "./components/charts/TemperatureChart";
import "./App.css";

/**
 * Environmental data returned by the Community Compass API.
 *
 * The backend now aggregates weather, air quality, and forecast
 * information into a single community snapshot response.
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
    error: string | null;
  };

  air_quality: {
    status: "available" | "unavailable";
    pm10: number | null;
    pm2_5: number | null;
    carbon_monoxide: number | null;
    european_aqi: number | null;
    error: string | null;
  };

  forecast: {
    status: "available" | "unavailable";
    daily: {
      date: string;
      temperature_c: number;
    }[];
    error: string | null;
  } | null;

  execution: {
    mode: "sequential" | "concurrent";
    duration_seconds: number;
    services_requested: number;
    services_available: number;
  };

  summary: string;
};

const API_BASE_URL = "http://127.0.0.1:8000";

/**
 * Translate Open-Meteo weather codes into readable conditions.
 */
function getWeatherDescription(code: number | null): string {
  if (code === null) return "Conditions unavailable";

  if (code === 0) return "Clear sky";
  if (code === 1) return "Mainly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";

  if ([45, 48].includes(code)) return "Foggy";

  if ([51, 53, 55, 56, 57].includes(code)) {
    return "Drizzle";
  }

  if ([61, 63, 65, 66, 67].includes(code)) {
    return "Rainy";
  }

  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return "Snowy";
  }

  if ([80, 81, 82].includes(code)) {
    return "Rain showers";
  }

  if ([95, 96, 99].includes(code)) {
    return "Thunderstorms";
  }

  return "Mixed conditions";
}

/**
 * Select an appropriate weather icon.
 */
function getWeatherIcon(code: number | null): string {
  if (code === null) return "🌡️";

  if (code === 0 || code === 1) return "☀️";
  if (code === 2) return "🌤️";
  if (code === 3) return "☁️";

  if ([45, 48].includes(code)) return "🌫️";

  if (
    [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)
  ) {
    return "🌧️";
  }

  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return "❄️";
  }

  if ([95, 96, 99].includes(code)) {
    return "⛈️";
  }

  return "🌤️";
}

/**
 * Classify the European Air Quality Index.
 */
function getAirQualityDescription(aqi: number | null): string {
  if (aqi === null) return "Unavailable";

  if (aqi <= 20) return "Good";
  if (aqi <= 40) return "Fair";
  if (aqi <= 60) return "Moderate";
  if (aqi <= 80) return "Poor";
  if (aqi <= 100) return "Very poor";

  return "Extremely poor";
}

/**
 * Format numeric measurements consistently.
 */
function formatMeasurement(
  value: number | null,
  unit: string,
  digits = 1
): string {
  if (value === null || !Number.isFinite(value)) {
    return "Unavailable";
  }

  return `${value.toFixed(digits)}${unit}`;
}

export default function App() {
  const [city, setCity] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Prevent older API responses from replacing newer search results.
   */
  const searchIdRef = useRef(0);

  /**
   * Retrieve the complete community snapshot from FastAPI.
   *
   * The backend fetches weather, air quality, and forecast data
   * concurrently. React only needs one request.
   */
  async function handleSearch() {
    const requestedCity = city.trim();

    if (!requestedCity) {
      setError("Please enter a city to explore.");
      return;
    }

    const searchId = ++searchIdRef.current;

    setLoading(true);
    setError(null);
    setSnapshot(null);

    try {
      const response = await fetch(
        `${API_BASE_URL}/community-snapshot?city=${encodeURIComponent(
          requestedCity
        )}`
      );

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error(
            `We couldn't find "${requestedCity}". Please try another city.`
          );
        }

        throw new Error(
          "Unable to retrieve community data. Please try again."
        );
      }

      const data: Snapshot = await response.json();

      // Ignore an outdated response if another search has started.
      if (searchId !== searchIdRef.current) {
        return;
      }

      setSnapshot(data);
    } catch (caughtError) {
      if (searchId !== searchIdRef.current) {
        return;
      }

      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "An unexpected error occurred."
      );
    } finally {
      if (searchId === searchIdRef.current) {
        setLoading(false);
      }
    }
  }

  /**
   * Clear the search and invalidate any outstanding request.
   */
  function handleClear() {
    searchIdRef.current += 1;

    setCity("");
    setSnapshot(null);
    setError(null);
    setLoading(false);
  }

  const weather = snapshot?.weather;
  const airQuality = snapshot?.air_quality;
  const forecast = snapshot?.forecast;

  return (
    <div className="app-shell">
      <header className="hero">
        <div className="hero-content">
          <p className="eyebrow">COMMUNITY COMPASS</p>

          <h1>
            Understand your community,
            <br />
            one insight at a time.
          </h1>

          <p className="hero-description">
            Explore current weather, air quality, and upcoming
            temperature trends for communities across Canada.
          </p>

          <form
            className="search-form"
            onSubmit={(event) => {
              event.preventDefault();
              void handleSearch();
            }}
          >
            <input
              type="text"
              value={city}
              onChange={(event) => setCity(event.target.value)}
              placeholder="Search a Canadian city..."
              aria-label="City"
            />

            <button type="submit" disabled={loading}>
              {loading ? "Exploring..." : "Explore"}
            </button>

            <button
              type="button"
              onClick={handleClear}
              disabled={!city && !snapshot && !error && !loading}
            >
              Clear
            </button>
          </form>

          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
        </div>
      </header>

      <main className="dashboard">
        {!snapshot && !loading && !error && (
          <section className="welcome-section">
            <h2>Explore environmental intelligence</h2>

            <p>
              Search for a community to view current conditions,
              air-quality measurements, and a seven-day temperature
              outlook.
            </p>
          </section>
        )}

        {loading && (
          <section className="loading-section" role="status">
            <p>Gathering environmental intelligence...</p>
          </section>
        )}

        {snapshot && (
          <>
            <section className="location-heading">
              <div>
                <p className="eyebrow">COMMUNITY OVERVIEW</p>

                <h2>
                  {snapshot.location.city}
                  {snapshot.location.country
                    ? `, ${snapshot.location.country}`
                    : ""}
                </h2>

                <p>
                  Current environmental conditions and forecast
                  insights.
                </p>
              </div>
            </section>

            <section className="metrics-grid">
              <article className="metric-card">
                <div className="metric-card-header">
                  <p className="eyebrow">CURRENT WEATHER</p>

                  <span className="metric-icon" aria-hidden="true">
                    {getWeatherIcon(weather?.weather_code ?? null)}
                  </span>
                </div>

                {weather?.status === "available" ? (
                  <>
                    <h3 className="metric-value">
                      {formatMeasurement(
                        weather.temperature_c,
                        "°C"
                      )}
                    </h3>

                    <p className="metric-description">
                      {getWeatherDescription(weather.weather_code)}
                    </p>

                    <p className="metric-detail">
                      Wind speed:{" "}
                      {formatMeasurement(
                        weather.wind_speed_kmh,
                        " km/h"
                      )}
                    </p>
                  </>
                ) : (
                  <p className="metric-description">
                    Weather data is temporarily unavailable.
                  </p>
                )}
              </article>

              <article className="metric-card">
                <div className="metric-card-header">
                  <p className="eyebrow">AIR QUALITY</p>

                  <span className="metric-icon" aria-hidden="true">
                    🍃
                  </span>
                </div>

                {airQuality?.status === "available" ? (
                  <>
                    <h3 className="metric-value">
                      {getAirQualityDescription(
                        airQuality.european_aqi
                      )}
                    </h3>

                    <p className="metric-description">
                      European AQI:{" "}
                      {airQuality.european_aqi ?? "Unavailable"}
                    </p>

                    <p className="metric-detail">
                      PM2.5:{" "}
                      {formatMeasurement(
                        airQuality.pm2_5,
                        " µg/m³"
                      )}
                    </p>
                  </>
                ) : (
                  <p className="metric-description">
                    Air-quality data is temporarily unavailable.
                  </p>
                )}
              </article>
            </section>

            <section className="summary-card">
              <p className="eyebrow">COMMUNITY SNAPSHOT</p>

              <h2>Your environmental outlook</h2>

              <p>{snapshot.summary}</p>
            </section>

            {forecast?.status === "available" &&
              forecast.daily.length > 0 && (
                <TemperatureChart data={forecast.daily} />
              )}

            {forecast?.status === "unavailable" && (
              <p className="forecast-error" role="status">
                The seven-day temperature forecast is temporarily
                unavailable. Current weather and air-quality
                information remain available.
              </p>
            )}

            <footer className="dashboard-footer">
              <p>
                Data provided by Open-Meteo. Environmental
                information is subject to updates.
              </p>
            </footer>
          </>
        )}
      </main>
    </div>
  );
}
