import { useRef, useState } from "react";

import LocationAutocomplete from "./components/LocationAutocomplete";
import TemperatureChart from "./components/charts/TemperatureChart";

import type { LocationSuggestion } from "./types/location";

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
  import.meta.env.VITE_API_BASE_URL ||
  "http://127.0.0.1:8000";


// ==========================================
// WEATHER PRESENTATION UTILITIES
// ==========================================

/**
 * Convert Open-Meteo weather codes into readable descriptions.
 */
function getWeatherDescription(
  code: number | null
): string {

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
function getWeatherIcon(
  code: number | null
): string {

  if (code === null) return "🌡️";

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

  if ([95, 96, 99].includes(code)) {
    return "⛈️";
  }

  return "🌤️";

}


// ==========================================
// AIR QUALITY PRESENTATION UTILITIES
// ==========================================

/**
 * Classify the European Air Quality Index.
 */
function getAirQualityDescription(
  aqi: number | null
): string {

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


  // Used to ignore responses from outdated searches.
  const searchIdRef = useRef(0);


  // ==========================================
  // COMMUNITY INPUT AND SELECTION
  // ==========================================

  /**
   * Editing the search input invalidates the previous
   * geographic selection and clears outdated errors.
   */
  function handleCityChange(value: string) {

    setCity(value);
    setSelectedLocation(null);
    setError(null);

  }


  /**
   * Store the explicitly selected geographic community.
   */
  function handleLocationSelect(
    location: LocationSuggestion
  ) {

    setSelectedLocation(location);
    setError(null);

  }


  // ==========================================
  // VALIDATED COMMUNITY SNAPSHOT RETRIEVAL
  // ==========================================

  /**
   * Fetch environmental information only after
   * a geographic community has been selected.
   */
  async function handleSearch() {

    const requestedCity = city.trim();


    // Prevent duplicate submissions while loading.
    if (loading) {
      return;
    }


    // Validate that the user entered a community.
    if (!requestedCity) {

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


    // Validate the geographic identifier.
    const requestedLocationId = selectedLocation.id;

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

    setLoading(true);
    setError(null);
    setSnapshot(null);


    try {

      // Use geographic identity instead of a city name.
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


      // Prevent an older search from overwriting
      // a newer result or a cleared dashboard.
      if (searchId !== searchIdRef.current) {
        return;
      }


      // Verify that the returned geographic identity
      // matches the community selected by the user.
      if (data.location?.id !== requestedLocationId) {

        throw new Error(
          "The returned community does not match your selection. Please try again."
        );

      }


      // Publish the validated environmental snapshot.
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


  // ==========================================
  // DASHBOARD RESET
  // ==========================================

  /**
   * Reset the dashboard and invalidate pending searches.
   */
  function handleClear() {

    searchIdRef.current += 1;

    setCity("");
    setSelectedLocation(null);
    setSnapshot(null);
    setError(null);
    setLoading(false);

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
                      {airQuality.european_aqi ??
                        "Unavailable"}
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

            {forecast?.status === "available" &&
              forecast.daily.length > 0 && (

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


            {/* DATA ATTRIBUTION AND DEVELOPER CREDIT */}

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
