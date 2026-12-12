import type {
  LocationSuggestion,
} from "../../types/location";

import {
  vancouver,
  victoria,
  richmondBC,
  richmondQC,
  richmondPEI1,
  richmondPEI2,
} from "./locations";


// ==========================================
// CAPTURED BACKEND RESPONSE
// ==========================================

export const vancouverSnapshot = {

  location: {
    id: 6173331,
    city: "Vancouver",
    latitude: 49.24966,
    longitude: -123.11934,
    country: "Canada",
    province: "British Columbia",
    region: "Metro Vancouver Regional District",
  },

  weather: {
    status: "available",
    temperature_c: 5.8,
    wind_speed_kmh: 12.7,
    weather_code: 3,
    error: null,
  },

  air_quality: {
    status: "available",
    pm10: 7.9,
    pm2_5: 7.2,
    carbon_monoxide: 173.0,
    european_aqi: 45.0,
    error: null,
  },

  forecast: {
    status: "available",
    daily: [
      {
        date: "2026-12-03",
        temperature_c: 7.8,
      },
      {
        date: "2026-12-04",
        temperature_c: 7.9,
      },
      {
        date: "2026-12-05",
        temperature_c: 7.6,
      },
      {
        date: "2026-12-06",
        temperature_c: 6.1,
      },
      {
        date: "2026-12-07",
        temperature_c: 6.4,
      },
      {
        date: "2026-12-08",
        temperature_c: 8.8,
      },
      {
        date: "2026-12-09",
        temperature_c: 8.8,
      },
    ],
    error: null,
  },

  execution: {
    mode: "concurrent",
    duration_seconds: 1.402,
    services_requested: 3,
    services_available: 3,
  },

  summary:
    "Vancouver currently has a temperature of 5.8°C " +
    "with winds around 12.7 km/h. Air quality is " +
    "currently moderate, with a European AQI of 45. " +
    "Over the next 7 days, daily high temperatures " +
    "are forecast to range from 6.1°C to 8.8°C, " +
    "with the warmest day expected on December 8.",

} as const;


// ==========================================
// SNAPSHOT FIXTURE FACTORY
// ==========================================

export function createSnapshot(
  location: LocationSuggestion = vancouver
) {

  const snapshot =
    structuredClone(vancouverSnapshot);

  return {

    ...snapshot,

    location: {
      id: location.id,
      city: location.city,
      latitude: location.latitude,
      longitude: location.longitude,
      country: location.country,
      province: location.province,
      region: location.region,
    },

    summary:
      location.id === vancouver.id
        ? snapshot.summary
        : `${location.city} environmental snapshot is available.`,

  };

}


// ==========================================
// GEOGRAPHIC IDENTITY FIXTURES
// ==========================================

export const victoriaSnapshot =
  createSnapshot(victoria);

export const richmondBCSnapshot =
  createSnapshot(richmondBC);

export const richmondQCSnapshot =
  createSnapshot(richmondQC);

export const richmondPEI1Snapshot =
  createSnapshot(richmondPEI1);

export const richmondPEI2Snapshot =
  createSnapshot(richmondPEI2);


// ==========================================
// PARTIAL SERVICE FAILURE FIXTURES
// ==========================================

export const weatherUnavailableSnapshot = {

  ...createSnapshot(),

  weather: {
    status: "unavailable",
    temperature_c: null,
    wind_speed_kmh: null,
    weather_code: null,
    error: "Weather service temporarily unavailable.",
  },

  execution: {
    mode: "concurrent",
    duration_seconds: 1.402,
    services_requested: 3,
    services_available: 2,
  },

  summary:
    "Weather information is currently unavailable. " +
    "Air quality and forecast information remain available.",

};


export const airQualityUnavailableSnapshot = {

  ...createSnapshot(),

  air_quality: {
    status: "unavailable",
    pm10: null,
    pm2_5: null,
    carbon_monoxide: null,
    european_aqi: null,
    error: "Air quality service temporarily unavailable.",
  },

  execution: {
    mode: "concurrent",
    duration_seconds: 1.402,
    services_requested: 3,
    services_available: 2,
  },

  summary:
    "Air quality information is currently unavailable. " +
    "Weather and forecast information remain available.",

};


export const forecastUnavailableSnapshot = {

  ...createSnapshot(),

  forecast: {
    status: "unavailable",
    daily: [],
    error: "Forecast service temporarily unavailable.",
  },

  execution: {
    mode: "concurrent",
    duration_seconds: 1.402,
    services_requested: 3,
    services_available: 2,
  },

  summary:
    "Forecast information is currently unavailable. " +
    "Weather and air quality information remain available.",

};


// ==========================================
// COMPLETE ENVIRONMENTAL SERVICE FAILURE
// ==========================================

export const allServicesUnavailableSnapshot = {

  ...createSnapshot(),

  weather: weatherUnavailableSnapshot.weather,

  air_quality:
    airQualityUnavailableSnapshot.air_quality,

  forecast:
    forecastUnavailableSnapshot.forecast,

  execution: {
    mode: "concurrent",
    duration_seconds: 1.402,
    services_requested: 3,
    services_available: 0,
  },

  summary:
    "Environmental information is currently unavailable.",

};
