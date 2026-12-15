import { useRef, useState } from "react";

import LocationAutocomplete from "./components/LocationAutocomplete";
import RecentSearches from "./components/RecentSearches";
import TemperatureChart from "./components/charts/TemperatureChart";

import { useRecentSearches } from "./hooks/useRecentSearches";

import type { LocationSuggestion } from "./types/location";
import {
  isValidTemperature,
  isValidNonnegativeMeasurement,
  isValidWeatherCode,
} from "./utils/environmentalValidation";

import "./App.css";

// ==========================================
// ENVIRONMENTAL SNAPSHOT DATA CONTRACT
// ==========================================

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
  import.meta.env.VITE_API_BASE_URL ||
  "http://127.0.0.1:8000";

// ==========================================
// WEATHER PRESENTATION UTILITIES
// ==========================================


function getWeatherDescription(
  code: unknown
): string {
  if (!isValidWeatherCode(code)) {
    return "Conditions unavailable";
  }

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

  // Remaining validated codes: 95, 96 and 99.
  return "Thunderstorms";
}



function getWeatherIcon(
  code: unknown
): string {
  if (!isValidWeatherCode(code)) {
    return "🌡️";
  }

  if (code === 0 || code === 1) return "☀️";
  if (code === 2) return "🌤️";
  if (code === 3) return "☁️";

  if ([45, 48].includes(code)) return "🌫️";

  if (
    [
      51, 53, 55, 56, 57,
      61, 63, 65, 66, 67,
      80, 81, 82,
    ].includes(code)
  ) {
    return "🌧️";
  }

  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return "❄️";
  }

  // Remaining validated codes: 95, 96 and 99.
  return "⛈️";
}

// ==========================================
// AIR QUALITY PRESENTATION UTILITIES
// ==========================================


function getAirQualityDescription(
  aqi: unknown
): string {
  if (!isValidNonnegativeMeasurement(aqi)) {
    return "Unavailable";
  }

  if (aqi <= 20) return "Good";
  if (aqi <= 40) return "Fair";
  if (aqi <= 60) return "Moderate";
  if (aqi <= 80) return "Poor";
  if (aqi <= 100) return "Very poor";

  return "Extremely poor";
}



function formatMeasurement(
  value: unknown,
  unit: string,
  digits = 1,
  validator: (value: unknown) => value is number =
    isValidTemperature
): string {
  if (!validator(value)) {
    return "Unavailable";
  }

  return `${value.toFixed(digits)}${unit}`;
}


// ==========================================
// GEOGRAPHIC PRESENTATION UTILITIES
// ==========================================

function formatLocationLabel(
  location: LocationSuggestion
): string {
  return [
    location.city,
    location.province || location.country,
  ]
    .filter(Boolean)
    .join(", ");
}

// ==========================================
// MAIN APPLICATION
// ==========================================

export default function App() {
  const [city, setCity] = useState("");

  const [selectedLocation, setSelectedLocation] =
    useState<LocationSuggestion | null>(null);

  const [snapshot, setSnapshot] =
    useState<Snapshot | null>(null);

  const [loading, setLoading] = useState(false);

  const [error, setError] =
    useState<string | null>(null);

  // Prevent obsolete responses from updating the dashboard.
  const searchIdRef = useRef(0);

  // Synchronous guard against overlapping submissions.
  const requestInProgressRef = useRef(false);

  // ==========================================
  // RECENT SEARCHES STATE MANAGEMENT
  // ==========================================

  const {
    recentSearches,
    recordSearch,
    removeSearch,
    clearHistory,
  } = useRecentSearches();

  // ==========================================
  // COMMUNITY INPUT AND SELECTION
  // ==========================================

  function handleCityChange(value: string) {
    setCity(value);
    setSelectedLocation(null);
    setError(null);
  }

  function handleLocationSelect(
    location: LocationSuggestion
  ) {
    setSelectedLocation(location);
    setError(null);
  }

  // ==========================================
  // SHARED SNAPSHOT RETRIEVAL FUNCTION
  // ==========================================

  /**
   * Retrieve and validate environmental information
   * using an explicitly supplied geographic location.
   *
   * Used by both standard searches and recent searches.
   */
  async function fetchCommunitySnapshot(
    location: LocationSuggestion
  ) {
    // Both entry-point handlers synchronously guard
    // against overlapping active submissions.
    const requestedLocationId = location.id;

    const requestedCity =
      formatLocationLabel(location);

    // Validate the geographic identifier.
    if (
      !Number.isSafeInteger(requestedLocationId) ||
      requestedLocationId <= 0
    ) {
      setError(
        "The selected community is invalid. Please select another community."
      );

      return;
    }

    // Generate a unique identifier for this search.
    const searchId = ++searchIdRef.current;

    requestInProgressRef.current = true;

    setLoading(true);
    setError(null);
    setSnapshot(null);

    try {
      // Geographic identity is the source of truth.
      const params = new URLSearchParams({
        location_id: String(requestedLocationId),
      });

      const response = await fetch(
        `${API_BASE_URL}/community-snapshot?${params.toString()}`
      );

      // Handle unsuccessful API responses.
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error(
            `We couldn't retrieve data for "${requestedCity}". Please select another community.`
          );
        }

        throw new Error(
          "Unable to retrieve community data. Please try again."
        );
      }

      const data: Snapshot = await response.json();

      // Ignore obsolete responses.
      if (searchId !== searchIdRef.current) {
        return;
      }

      // Validate the returned geographic identity.
      if (data.location?.id !== requestedLocationId) {
        throw new Error(
          "The returned community does not match your selection. Please try again."
        );
      }

      // Publish the validated environmental snapshot.
      setSnapshot(data);

      // Record only successfully retrieved snapshots.
      recordSearch(location);
    } catch (caughtError) {
      // Ignore errors from obsolete requests.
      if (searchId !== searchIdRef.current) {
        return;
      }

      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "An unexpected error occurred."
      );
    } finally {
      // An obsolete request must not reset
      // the state of a newer active request.
      if (searchId === searchIdRef.current) {
        requestInProgressRef.current = false;

        setLoading(false);
      }
    }
  }

  // ==========================================
  // STANDARD COMMUNITY SEARCH
  // ==========================================

  async function handleSearch() {
    if (requestInProgressRef.current) {
      return;
    }

    // Validate the search input.
    if (!city.trim()) {
      setError(
        "Please enter a Canadian community to explore."
      );

      return;
    }

    // Require explicit geographic selection.
    if (!selectedLocation) {
      setError(
        "Please select a community from the search suggestions before exploring."
      );

      return;
    }

    // Delegate retrieval to the shared function.
    await fetchCommunitySnapshot(selectedLocation);
  }

  // ==========================================
  // RECENT COMMUNITY EXPLORATION
  // ==========================================

  function handleRecentSelect(
    location: LocationSuggestion
  ) {
    if (requestInProgressRef.current) {
      return;
    }

    // Synchronize the search input with the selected
    // recent community.
    setCity(formatLocationLabel(location));

    setSelectedLocation(location);

    setError(null);

    // Pass the location directly to avoid reading
    // stale React state after setSelectedLocation().
    void fetchCommunitySnapshot(location);
  }

  // ==========================================
  // DASHBOARD RESET
  // ==========================================

  function handleClear() {
    // Invalidate any pending snapshot response.
    searchIdRef.current += 1;

    requestInProgressRef.current = false;

    setCity("");
    setSelectedLocation(null);
    setSnapshot(null);
    setError(null);
    setLoading(false);

    // Recent search history is deliberately preserved.
    // History has its own dedicated clear operation.
  }

  // ==========================================
  // ENVIRONMENTAL DATA REFERENCES
  // ==========================================

  const weather = snapshot?.weather;
  const airQuality = snapshot?.air_quality;
  const forecast = snapshot?.forecast;

  // ==========================================
  // APPLICATION RENDERING
  // ==========================================

  return (
    <div className="app-shell">
      {/* HERO */}

      <header className="hero">
        <p className="eyebrow">
          COMMUNITY COMPASS
        </p>

        <h1>
          Understand your community,
          <br />
          one insight at a time.
        </h1>

        <p className="hero-copy">
          Explore current weather, air quality, and upcoming
          temperature trends for communities across Canada.
        </p>

        {/* INTELLIGENT COMMUNITY SEARCH */}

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
          selectedLocation={selectedLocation}
          disabled={loading}
        />
          <button
            type="submit"
            disabled={loading}
          >
            {loading ? "Exploring..." : "Explore"}
          </button>

          <button
            type="button"
            className="clear-button"
            onClick={handleClear}
            disabled={
              !city &&
              !snapshot &&
              !error &&
              !loading
            }
          >
            Clear
          </button>
        </form>

        {/* VALIDATION AND ERROR MESSAGES */}

        {error && (
          <p
            className="error-message"
            role="alert"
          >
            {error}
          </p>
        )}

        {/* PERSISTENT RECENT SEARCHES */}

        <RecentSearches
          searches={recentSearches}
          onSelect={handleRecentSelect}
          onRemove={removeSearch}
          onClear={clearHistory}
          disabled={loading}
        />
      </header>

      {/* DASHBOARD */}

      <main className="dashboard">
        {/* WELCOME STATE */}

        {!snapshot && !loading && !error && (
          <section className="welcome-section">
            <h2>
              Explore environmental intelligence
            </h2>

            <p>
              Search for a community and select it from
              the suggestions to view current conditions,
              air-quality measurements, and a seven-day
              temperature outlook.
            </p>
          </section>
        )}

        {/* LOADING STATE */}

        {loading && (
          <section
            className="loading-section"
            role="status"
          >
            <p>
              Gathering environmental intelligence...
            </p>
          </section>
        )}

        {/* VALIDATED COMMUNITY SNAPSHOT */}

        {snapshot && (
          <>
            {/* LOCATION */}

            <section className="location-heading">
              <div>
                <p className="section-label">
                  COMMUNITY OVERVIEW
                </p>

                <h2>
                  {[
                    snapshot.location.city,
                    snapshot.location.province ||
                      snapshot.location.country,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </h2>

                <p className="updated-text">
                  Current environmental conditions and
                  forecast insights.
                </p>
              </div>
            </section>

            {/* WEATHER AND AIR QUALITY */}

            <section className="card-grid">
              {/* CURRENT WEATHER CARD */}

              <article className="data-card">
                <div className="card-header">
                  <p className="card-label">
                    CURRENT WEATHER
                  </p>

                  <span
                    className="status-icon"
                    aria-hidden="true"
                  >
                    {getWeatherIcon(
                      weather?.weather_code ?? null
                    )}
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
                      {getWeatherDescription(
                        weather.weather_code
                      )}
                    </p>

                    <p className="secondary-value">
                      Wind speed:{" "}
                      {formatMeasurement(
                      weather.wind_speed_kmh,
                      " km/h",
                      1,
                      isValidNonnegativeMeasurement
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

              {/* AIR QUALITY CARD */}

              <article className="data-card">
                <div className="card-header">
                  <p className="card-label">
                    AIR QUALITY
                  </p>

                  <span
                    className="status-icon"
                    aria-hidden="true"
                  >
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
                      {isValidNonnegativeMeasurement(
                      airQuality.european_aqi
                    )
                      ? airQuality.european_aqi
                      : "Unavailable"}
                        </p>

                    <p className="secondary-value">
                      PM2.5:{" "}
                      {formatMeasurement(
                      airQuality.pm2_5,
                      " µg/m³",
                      1,
                      isValidNonnegativeMeasurement
                    )}
                    </p>
                  </>
                ) : (
                  <div className="unavailable-state">
                    <p className="secondary-value">
                      Air-quality data is temporarily
                      unavailable.
                    </p>
                  </div>
                )}
              </article>
            </section>

            {/* COMMUNITY SUMMARY */}

            <section className="summary-card">
              <p className="section-label">
                COMMUNITY SNAPSHOT
              </p>

              <h2>
                Your environmental outlook
              </h2>

              <p>
                {snapshot.summary}
              </p>
            </section>

            {/* SEVEN-DAY TEMPERATURE FORECAST */}

            {forecast?.status === "available" && (
              <TemperatureChart
                data={forecast.daily}
              />
            )}

            {forecast?.status === "unavailable" && (
              <p
                className="forecast-error"
                role="status"
              >
                The seven-day temperature forecast is
                temporarily unavailable. Current environmental
                information remains available above.
              </p>
            )}



          </>
        )}

        {/* DATA ATTRIBUTION AND DEVELOPER CREDIT */}


        <footer className="dashboard-footer">
          <p>
            Environmental data provided by Open-Meteo.
            Information is subject to updates.
          </p>

          <p className="data-attribution">
            Weather and environmental data:{" "}
            <a
              href="https://open-meteo.com/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Open-Meteo
            </a>
          </p>

          <p className="data-attribution">
            Air-quality data:{" "}
            <a
              href="https://atmosphere.copernicus.eu/"
              target="_blank"
              rel="noopener noreferrer"
            >
              CAMS ENSEMBLE
            </a>
            {" "}via Open-Meteo.
          </p>

          <p className="data-attribution">
            Geographic data:{" "}
            <a
              href="https://www.geonames.org/"
              target="_blank"
              rel="noopener noreferrer"
            >
              GeoNames
            </a>
          </p>

          <p className="data-attribution">
            Data licensed under{" "}
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noopener noreferrer"
            >
              CC BY 4.0
            </a>
            .
          </p>

          <p className="data-transformation">
            Data filtered, validated, aggregated and visualized by Community Compass.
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
      </main>
    </div>
  );
}
