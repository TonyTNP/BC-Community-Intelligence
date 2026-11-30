
import LocationAutocomplete from "./components/LocationAutocomplete";

import type { LocationSuggestion } from "./types/location";
import { useRef, useState } from "react";
import TemperatureChart from "./components/charts/TemperatureChart";
import "./App.css";


/**
 * Combined environmental data returned by FastAPI.
 */
type Snapshot = {
  location: {
  id?: number | null;
  city: string;
  latitude: number;
  longitude: number;
  country: string | null;
  province?: string | null;
  region?: string | null;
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

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

/**
 * Convert Open-Meteo weather codes into readable descriptions.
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
 * Select a weather icon based on the weather code.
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
 * Format a numeric measurement and its unit.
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
  const [selectedLocation, setSelectedLocation] =
  useState<LocationSuggestion | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Used to ignore responses from outdated searches.
  const searchIdRef = useRef(0);

  /**
   * Fetch the complete community snapshot using one API request.
   */
  function handleCityChange(value: string) {
  setCity(value);
  setSelectedLocation(null);
}

function handleLocationSelect(location: LocationSuggestion) {
  setSelectedLocation(location);
  setError(null);
}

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
      const params = new URLSearchParams();

      if (selectedLocation) {
      params.set("location_id", String(selectedLocation.id));
      } else {
      params.set("city", requestedCity);
      }

const response = await fetch(
  `${API_BASE_URL}/community-snapshot?${params.toString()}`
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

      // Prevent an older search from overwriting a newer result.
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
   * Reset the dashboard and invalidate pending searches.
   */
  function handleClear() {
    searchIdRef.current += 1;

    setCity("");
    setSnapshot(null);
    setError(null);
    setLoading(false);
    setSelectedLocation(null);
  }

  const weather = snapshot?.weather;
  const airQuality = snapshot?.air_quality;
  const forecast = snapshot?.forecast;

  return (
    <div className="app-shell">
      {/* HERO */}
      <header className="hero">
        <p className="eyebrow">COMMUNITY COMPASS</p>

        <h1>
          Understand your community,
          <br />
          one insight at a time.
        </h1>

        <p className="hero-copy">
          Explore current weather, air quality, and upcoming
          temperature trends for communities across Canada.
        </p>

        {/* SEARCH */}
        <form
          className="search-row"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSearch();
          }}
        >
          <LocationAutocomplete
            value={city}
            onChange={handleCityChange}
            onSelect={handleLocationSelect}
            disabled={loading}
          />

          <button type="submit" disabled={loading}>
            {loading ? "Exploring..." : "Explore"}
          </button>


          <button
            type="button"
            className="clear-button"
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
      </header>

      {/* DASHBOARD */}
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
            {/* LOCATION */}
            <section className="location-heading">
              <div>
                <p className="section-label">COMMUNITY OVERVIEW</p>

                <h2>
              {[
              snapshot.location.city,
                snapshot.location.province || snapshot.location.country,
                ]
                .filter(Boolean)
                .join(", ")}
                </h2>

                <p className="updated-text">
                  Current environmental conditions and forecast
                  insights.
                </p>
              </div>
            </section>

            {/* WEATHER AND AIR QUALITY */}
            <section className="card-grid">
              <article className="data-card">
                <div className="card-header">
                  <p className="card-label">CURRENT WEATHER</p>

                  <span className="status-icon" aria-hidden="true">
                    {getWeatherIcon(weather?.weather_code ?? null)}
                  </span>
                </div>

                {weather?.status === "available" ? (
                  <>
                    <h3 className="primary-value">
                      {formatMeasurement(
                        weather.temperature_c,
                        "°C"
                      )}
                    </h3>

                    <p className="condition-label">
                      {getWeatherDescription(weather.weather_code)}
                    </p>

                    <p className="secondary-value">
                      Wind speed:{" "}
                      {formatMeasurement(
                        weather.wind_speed_kmh,
                        " km/h"
                      )}
                    </p>
                  </>
                ) : (
                  <div className="unavailable-state">
                    <p className="secondary-value">
                      Weather data is temporarily unavailable.
                    </p>
                  </div>
                )}
              </article>

              <article className="data-card">
                <div className="card-header">
                  <p className="card-label">AIR QUALITY</p>

                  <span className="status-icon" aria-hidden="true">
                    🍃
                  </span>
                </div>

                {airQuality?.status === "available" ? (
                  <>
                    <h3 className="primary-value">
                      {getAirQualityDescription(
                        airQuality.european_aqi
                      )}
                    </h3>

                    <p className="condition-label">
                      European AQI:{" "}
                      {airQuality.european_aqi ?? "Unavailable"}
                    </p>

                    <p className="secondary-value">
                      PM2.5:{" "}
                      {formatMeasurement(
                        airQuality.pm2_5,
                        " µg/m³"
                      )}
                    </p>
                  </>
                ) : (
                  <div className="unavailable-state">
                    <p className="secondary-value">
                      Air-quality data is temporarily unavailable.
                    </p>
                  </div>
                )}
              </article>
            </section>

            {/* COMMUNITY SUMMARY */}
            <section className="summary-card">
              <p className="section-label">COMMUNITY SNAPSHOT</p>

              <h2>Your environmental outlook</h2>

              <p>{snapshot.summary}</p>
            </section>

            {/* SEVEN-DAY TEMPERATURE FORECAST */}
            {forecast?.status === "available" &&
              forecast.daily.length > 0 && (
                <TemperatureChart data={forecast.daily} />
              )}

            {forecast?.status === "unavailable" && (
              <p className="forecast-error" role="status">
                The seven-day temperature forecast is temporarily
                unavailable. Current environmental information
                remains available above.
              </p>
            )}

            {/* DATA ATTRIBUTION */}
            {/* DATA ATTRIBUTION */}
            <footer className="dashboard-footer">
  <p>
    Environmental data provided by Open-Meteo.
    Information is subject to updates.
  </p>

  <p className="developer-credit">
    Designed &amp; developed by{" "}
    <a
      href="https://github.com/TonyTNP"
      target="_blank"
      rel="noopener noreferrer"
    >
      Ashton Majachani
    </a>
  </p>

  <p className="copyright">
    © {new Date().getFullYear()} Community Compass
  </p>
</footer>

          </>
        )}
      </main>
    </div>
  );
}
