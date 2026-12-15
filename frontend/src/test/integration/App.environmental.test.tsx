import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";

import App from "../../App";

import type {
  LocationSuggestion,
} from "../../types/location";

import {
  vancouver,
} from "../fixtures/locations";

import {
  vancouverSnapshot,
} from "../fixtures/snapshots";


// ==========================================
// TEST DATA CONTRACT
// ==========================================

interface EnvironmentalSnapshot {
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
}


// ==========================================
// TEST ENVIRONMENT
// ==========================================

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();

  fetchMock.mockReset();

  vi.stubGlobal("fetch", fetchMock);

  window.localStorage.clear();
});

afterEach(() => {
  cleanup();

  vi.clearAllTimers();

  vi.useRealTimers();

  vi.restoreAllMocks();

  vi.unstubAllGlobals();

  window.localStorage.clear();
});


// ==========================================
// SNAPSHOT FACTORY
// ==========================================

/**
 * Generate an isolated environmental snapshot
 * for each test.
 *
 * Forecast rendering is disabled here because
 * TemperatureChart has its own dedicated suite.
 */
function createEnvironmentalSnapshot():
  EnvironmentalSnapshot {

  return {
    location: {
      ...vancouverSnapshot.location,
    },

    weather: {
      ...vancouverSnapshot.weather,
    },

    air_quality: {
      ...vancouverSnapshot.air_quality,
    },

    forecast: null,

    execution: {
      ...vancouverSnapshot.execution,
    },

    summary: vancouverSnapshot.summary,
  };
}


// ==========================================
// API RESPONSE HELPERS
// ==========================================

function jsonResponse(
  data: unknown,
  status = 200
): Response {

  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: {
        "Content-Type": "application/json",
      },
    }
  );
}


/**
 * Use a mocked JSON parser for non-finite
 * measurements that cannot exist in valid JSON.
 */
function directSnapshotResponse(
  data: EnvironmentalSnapshot
): Response {

  const response = jsonResponse({});

  vi.spyOn(response, "json")
    .mockResolvedValue(data);

  return response;
}


// ==========================================
// USER INTERACTION HELPERS
// ==========================================

function getSearchInput(): HTMLInputElement {

  return screen.getByRole("combobox", {
    name: "Search Canadian communities",
  }) as HTMLInputElement;

}


async function advanceTime(
  milliseconds = 300
) {

  await act(async () => {
    await vi.advanceTimersByTimeAsync(
      milliseconds
    );
  });

}


async function selectCommunity(
  location: LocationSuggestion = vancouver
) {

  fetchMock.mockResolvedValueOnce(
    jsonResponse({
      query: location.city,
      count: 1,
      results: [location],
      strategy: "primary",
    })
  );

  const input = getSearchInput();

  fireEvent.focus(input);

  fireEvent.change(input, {
    target: {
      value: location.city,
    },
  });

  await advanceTime();

  fireEvent.click(
    screen.getByRole("option")
  );

}


async function exploreSnapshot(
  snapshot: EnvironmentalSnapshot,
  location: LocationSuggestion = vancouver,
  directResponse = false
) {

  render(<App />);

  await selectCommunity(location);

  fetchMock.mockResolvedValueOnce(
    directResponse
      ? directSnapshotResponse(snapshot)
      : jsonResponse(snapshot)
  );

  await act(async () => {

    fireEvent.click(
      screen.getByRole("button", {
        name: "Explore",
      })
    );

  });

}


// ==========================================
// DASHBOARD QUERY HELPERS
// ==========================================

function getWeatherCard(): HTMLElement {

  const card = screen
    .getByText("CURRENT WEATHER")
    .closest("article");

  if (!card) {
    throw new Error(
      "Current weather card was not rendered."
    );
  }

  return card;

}


function getAirQualityCard(): HTMLElement {

  const card = screen
    .getByText("AIR QUALITY")
    .closest("article");

  if (!card) {
    throw new Error(
      "Air quality card was not rendered."
    );
  }

  return card;

}


// ==========================================
// WEATHER CLASSIFICATION AND ICON MAPPING
// ==========================================

interface WeatherCase {
  code: number | null;
  description: string;
  icon: string;
}

const weatherCases: WeatherCase[] = [

  { code: 0, description: "Clear sky", icon: "☀️" },

  { code: 1, description: "Mainly clear", icon: "☀️" },

  { code: 2, description: "Partly cloudy", icon: "🌤️" },

  { code: 3, description: "Overcast", icon: "☁️" },

  { code: 45, description: "Foggy", icon: "🌫️" },
  { code: 48, description: "Foggy", icon: "🌫️" },

  { code: 51, description: "Drizzle", icon: "🌧️" },
  { code: 53, description: "Drizzle", icon: "🌧️" },
  { code: 55, description: "Drizzle", icon: "🌧️" },
  { code: 56, description: "Drizzle", icon: "🌧️" },
  { code: 57, description: "Drizzle", icon: "🌧️" },

  { code: 61, description: "Rainy", icon: "🌧️" },
  { code: 63, description: "Rainy", icon: "🌧️" },
  { code: 65, description: "Rainy", icon: "🌧️" },
  { code: 66, description: "Rainy", icon: "🌧️" },
  { code: 67, description: "Rainy", icon: "🌧️" },

  { code: 71, description: "Snowy", icon: "❄️" },
  { code: 73, description: "Snowy", icon: "❄️" },
  { code: 75, description: "Snowy", icon: "❄️" },
  { code: 77, description: "Snowy", icon: "❄️" },
  { code: 85, description: "Snowy", icon: "❄️" },
  { code: 86, description: "Snowy", icon: "❄️" },

  { code: 80, description: "Rain showers", icon: "🌧️" },
  { code: 81, description: "Rain showers", icon: "🌧️" },
  { code: 82, description: "Rain showers", icon: "🌧️" },

  { code: 95, description: "Thunderstorms", icon: "⛈️" },
  { code: 96, description: "Thunderstorms", icon: "⛈️" },
  { code: 99, description: "Thunderstorms", icon: "⛈️" },

  { code: 999, description: "Conditions unavailable", icon: "🌡️" },

  { code: -1, description: "Conditions unavailable", icon: "🌡️" },

  {
    code: null,
    description: "Conditions unavailable",
    icon: "🌡️",
  },

];


describe("App weather classification", () => {

  it.each(weatherCases)(
    "maps weather code $code to $description",
    async ({ code, description, icon }) => {

      const snapshot =
        createEnvironmentalSnapshot();

      snapshot.weather.weather_code = code;

      await exploreSnapshot(snapshot);

      const card = within(getWeatherCard());

      expect(
        card.getByText(description)
      ).toBeInTheDocument();

      const weatherIcon = card.getByText(icon, {
        exact: true,
      });

      expect(weatherIcon).toBeInTheDocument();

      expect(weatherIcon).toHaveAttribute(
        "aria-hidden",
        "true"
      );

    }
  );

});


// ==========================================
// EUROPEAN AQI BOUNDARY VALUE ANALYSIS
// ==========================================

interface AQICase {
  value: number | null;
  description: string;
}

const aqiCases: AQICase[] = [

  { value: 0, description: "Good" },

  { value: 19, description: "Good" },
  { value: 20, description: "Good" },
  { value: 21, description: "Fair" },

  { value: 39, description: "Fair" },
  { value: 40, description: "Fair" },
  { value: 41, description: "Moderate" },

  { value: 59, description: "Moderate" },
  { value: 60, description: "Moderate" },
  { value: 61, description: "Poor" },

  { value: 79, description: "Poor" },
  { value: 80, description: "Poor" },
  { value: 81, description: "Very poor" },

  { value: 99, description: "Very poor" },
  { value: 100, description: "Very poor" },
  { value: 101, description: "Extremely poor" },

  { value: 150, description: "Extremely poor" },

  { value: 20.1, description: "Fair" },
  { value: 40.1, description: "Moderate" },
  { value: 60.1, description: "Poor" },
  { value: 80.1, description: "Very poor" },
  { value: 100.1, description: "Extremely poor" },

  { value: null, description: "Unavailable" },

];


describe("App air quality classification", () => {

  it.each(aqiCases)(
    "classifies European AQI $value as $description",
    async ({ value, description }) => {

      const snapshot =
        createEnvironmentalSnapshot();

      snapshot.air_quality.european_aqi =
        value;

      await exploreSnapshot(snapshot);

      const card = within(
        getAirQualityCard()
      );

      expect(
        card.getByRole("heading", {
          name: description,
        })
      ).toBeInTheDocument();

      expect(
        card.getByText(
          `European AQI: ${value ?? "Unavailable"}`
        )
      ).toBeInTheDocument();

    }
  );

});


// ==========================================
// TEMPERATURE MEASUREMENT FORMATTING
// ==========================================

interface MeasurementCase {
  value: number | null;
  expected: string;
}

const temperatureCases: MeasurementCase[] = [

  { value: 5.8, expected: "5.8°C" },

  { value: 0, expected: "0.0°C" },

  { value: -12.5, expected: "-12.5°C" },

  { value: 5.876, expected: "5.9°C" },

  { value: 10, expected: "10.0°C" },

  { value: null, expected: "Unavailable" },

  { value: NaN, expected: "Unavailable" },

  { value: Infinity, expected: "Unavailable" },

  { value: -Infinity, expected: "Unavailable" },

];


describe("App temperature formatting", () => {

  it.each(temperatureCases)(
    "formats temperature $value as $expected",
    async ({ value, expected }) => {

      const snapshot =
        createEnvironmentalSnapshot();

      snapshot.weather.temperature_c = value;

      await exploreSnapshot(
        snapshot,
        vancouver,
        value !== null &&
          !Number.isFinite(value)
      );

      expect(
        within(getWeatherCard())
          .getByRole("heading", {
            name: expected,
          })
      ).toBeInTheDocument();

    }
  );

});


// ==========================================
// WIND SPEED FORMATTING
// ==========================================

const windCases: MeasurementCase[] = [

  { value: 12.7, expected: "12.7 km/h" },

  { value: 0, expected: "0.0 km/h" },

  { value: 15.678, expected: "15.7 km/h" },

  { value: null, expected: "Unavailable" },

  { value: NaN, expected: "Unavailable" },

];


describe("App wind speed formatting", () => {

  it.each(windCases)(
    "formats wind speed $value as $expected",
    async ({ value, expected }) => {

      const snapshot =
        createEnvironmentalSnapshot();

      snapshot.weather.wind_speed_kmh = value;

      await exploreSnapshot(
        snapshot,
        vancouver,
        value !== null &&
          !Number.isFinite(value)
      );

      expect(
        within(getWeatherCard())
          .getByText(`Wind speed: ${expected}`)
      ).toBeInTheDocument();

    }
  );

});


// ==========================================
// PARTICULATE MATTER FORMATTING
// ==========================================

const particulateCases: MeasurementCase[] = [

  { value: 7.2, expected: "7.2 µg/m³" },

  { value: 0, expected: "0.0 µg/m³" },

  { value: 12.345, expected: "12.3 µg/m³" },

  { value: null, expected: "Unavailable" },

  { value: Infinity, expected: "Unavailable" },

];


describe("App particulate matter formatting", () => {

  it.each(particulateCases)(
    "formats PM2.5 $value as $expected",
    async ({ value, expected }) => {

      const snapshot =
        createEnvironmentalSnapshot();

      snapshot.air_quality.pm2_5 = value;

      await exploreSnapshot(
        snapshot,
        vancouver,
        value !== null &&
          !Number.isFinite(value)
      );

      expect(
        within(getAirQualityCard())
          .getByText(`PM2.5: ${expected}`)
      ).toBeInTheDocument();

    }
  );

});


// ==========================================
// GEOGRAPHIC LABEL FALLBACKS
// ==========================================

interface GeographyCase {
  province: string | null;
  country: string | null;
  expected: string;
}

const geographyCases: GeographyCase[] = [

  {
    province: "British Columbia",
    country: "Canada",
    expected: "Vancouver, British Columbia",
  },

  {
    province: null,
    country: "Canada",
    expected: "Vancouver, Canada",
  },

  {
    province: "",
    country: "Canada",
    expected: "Vancouver, Canada",
  },

  {
    province: "British Columbia",
    country: null,
    expected: "Vancouver, British Columbia",
  },

  {
    province: null,
    country: null,
    expected: "Vancouver",
  },

];


describe("App geographic presentation", () => {

  it.each(geographyCases)(
    "renders location label $expected",
    async ({ province, country, expected }) => {

      const location: LocationSuggestion = {
        ...vancouver,
        province,
        country,
      };

      const snapshot =
        createEnvironmentalSnapshot();

      snapshot.location.province = province;

      snapshot.location.country = country;

      await exploreSnapshot(
        snapshot,
        location
      );

      expect(
        screen.getByRole("heading", {
          name: expected,
        })
      ).toBeInTheDocument();

      expect(getSearchInput()).toHaveValue(
        expected
      );

    }
  );

});


// ==========================================
// DEFENSIVE GEOGRAPHIC ID VALIDATION
// ==========================================

describe("App geographic identifier validation", () => {

  it.each([
    -1,
    1.5,
    Number.MAX_SAFE_INTEGER + 1,
  ])(
    "rejects invalid geographic ID %s",
    async (id) => {

      render(<App />);

      await selectCommunity({
        ...vancouver,
        id,
      });

      await act(async () => {

        fireEvent.click(
          screen.getByRole("button", {
            name: "Explore",
          })
        );

      });

      expect(
        screen.getByRole("alert")
      ).toHaveTextContent(
        "The selected community is invalid. Please select another community."
      );

      // Only the autocomplete request should
      // have been initiated.
      expect(fetchMock).toHaveBeenCalledTimes(1);

    }
  );

});
// ==========================================
// MALFORMED ENVIRONMENTAL MEASUREMENTS
// ==========================================

const malformedMeasurements = [
  { label: "numeric string", value: "12.5" },
  { label: "empty string", value: "" },
  { label: "boolean true", value: true },
  { label: "boolean false", value: false },
  { label: "empty object", value: {} },
  { label: "empty array", value: [] },
  { label: "missing value", value: undefined },
];

describe("App defensive temperature rendering", () => {
  it.each(malformedMeasurements)(
    "rejects temperature containing $label",
    async ({ value }) => {
      const snapshot = createEnvironmentalSnapshot();

      snapshot.weather.temperature_c =
        value as unknown as number;

      await exploreSnapshot(snapshot, vancouver, true);

      const card = within(getWeatherCard());

      expect(
        card.getByRole("heading", {
          name: "Unavailable",
        })
      ).toBeInTheDocument();

      expect(
        card.getByText("Wind speed: 12.7 km/h")
      ).toBeInTheDocument();
    }
  );
});

describe("App defensive wind speed rendering", () => {
  it.each([
    ...malformedMeasurements,
    { label: "negative number", value: -10 },
    { label: "positive infinity", value: Infinity },
    { label: "negative infinity", value: -Infinity },
  ])(
    "rejects wind speed containing $label",
    async ({ value }) => {
      const snapshot = createEnvironmentalSnapshot();

      snapshot.weather.wind_speed_kmh =
        value as unknown as number;

      await exploreSnapshot(snapshot, vancouver, true);

      const card = within(getWeatherCard());

      expect(
        card.getByText("Wind speed: Unavailable")
      ).toBeInTheDocument();

      expect(
        card.getByRole("heading", {
          name: "5.8°C",
        })
      ).toBeInTheDocument();
    }
  );
});

describe("App defensive AQI rendering", () => {
  it.each([
    ...malformedMeasurements,
    { label: "negative number", value: -20 },
    { label: "NaN", value: NaN },
    { label: "positive infinity", value: Infinity },
    { label: "negative infinity", value: -Infinity },
  ])(
    "rejects European AQI containing $label",
    async ({ value }) => {
      const snapshot = createEnvironmentalSnapshot();

      snapshot.air_quality.european_aqi =
        value as unknown as number;

      await exploreSnapshot(snapshot, vancouver, true);

      const card = within(getAirQualityCard());

      expect(
        card.getByRole("heading", {
          name: "Unavailable",
        })
      ).toBeInTheDocument();

      expect(
        card.getByText("European AQI: Unavailable")
      ).toBeInTheDocument();

      expect(
        card.getByText("PM2.5: 7.2 µg/m³")
      ).toBeInTheDocument();
    }
  );
});

describe("App defensive particulate matter rendering", () => {
  it.each([
    ...malformedMeasurements,
    { label: "negative number", value: -5 },
    { label: "NaN", value: NaN },
    { label: "negative infinity", value: -Infinity },
  ])(
    "rejects PM2.5 containing $label",
    async ({ value }) => {
      const snapshot = createEnvironmentalSnapshot();

      snapshot.air_quality.pm2_5 =
        value as unknown as number;

      await exploreSnapshot(snapshot, vancouver, true);

      const card = within(getAirQualityCard());

      expect(
        card.getByText("PM2.5: Unavailable")
      ).toBeInTheDocument();

      expect(
        card.getByRole("heading", {
          name: "Moderate",
        })
      ).toBeInTheDocument();

      expect(
        card.getByText("European AQI: 45")
      ).toBeInTheDocument();
    }
  );
});

describe("App defensive weather code rendering", () => {
  it.each([
    ...malformedMeasurements,
    { label: "fractional code", value: 2.5 },
    { label: "unsupported code", value: 4 },
    { label: "NaN", value: NaN },
    { label: "positive infinity", value: Infinity },
    { label: "negative infinity", value: -Infinity },
  ])(
    "rejects weather code containing $label",
    async ({ value }) => {
      const snapshot = createEnvironmentalSnapshot();

      snapshot.weather.weather_code =
        value as unknown as number;

      await exploreSnapshot(snapshot, vancouver, true);

      const card = within(getWeatherCard());

      expect(
        card.getByText("Conditions unavailable")
      ).toBeInTheDocument();

      expect(
        card.getByText("🌡️", { exact: true })
      ).toHaveAttribute("aria-hidden", "true");

      expect(
        card.getByRole("heading", {
          name: "5.8°C",
        })
      ).toBeInTheDocument();
    }
  );
});

// ==========================================
// ENVIRONMENTAL GRACEFUL DEGRADATION
// ==========================================

describe("App environmental graceful degradation", () => {
  it("preserves valid measurements across partially invalid services", async () => {
    const snapshot = createEnvironmentalSnapshot();

    snapshot.weather.temperature_c = -12.5;
    snapshot.weather.wind_speed_kmh = -10;
    snapshot.weather.weather_code = 999;

    snapshot.air_quality.european_aqi = -20;
    snapshot.air_quality.pm2_5 = 0;

    await exploreSnapshot(snapshot);

    const weather = within(getWeatherCard());
    const air = within(getAirQualityCard());

    expect(
      weather.getByRole("heading", {
        name: "-12.5°C",
      })
    ).toBeInTheDocument();

    expect(
      weather.getByText("Wind speed: Unavailable")
    ).toBeInTheDocument();

    expect(
      weather.getByText("Conditions unavailable")
    ).toBeInTheDocument();

    expect(
      air.getByText("European AQI: Unavailable")
    ).toBeInTheDocument();

    expect(
      air.getByText("PM2.5: 0.0 µg/m³")
    ).toBeInTheDocument();
  });

  it("renders both cards when all displayed measurements are invalid", async () => {
    const snapshot = createEnvironmentalSnapshot();

    snapshot.weather.temperature_c = NaN;
    snapshot.weather.wind_speed_kmh = -1;
    snapshot.weather.weather_code = 999;

    snapshot.air_quality.european_aqi = -1;
    snapshot.air_quality.pm2_5 = Infinity;

    await exploreSnapshot(snapshot, vancouver, true);

    const weather = within(getWeatherCard());
    const air = within(getAirQualityCard());

    expect(
      weather.getByRole("heading", {
        name: "Unavailable",
      })
    ).toBeInTheDocument();

    expect(
      weather.getByText("Wind speed: Unavailable")
    ).toBeInTheDocument();

    expect(
      weather.getByText("Conditions unavailable")
    ).toBeInTheDocument();

    expect(
      air.getByRole("heading", {
        name: "Unavailable",
      })
    ).toBeInTheDocument();

    expect(
      air.getByText("European AQI: Unavailable")
    ).toBeInTheDocument();

    expect(
      air.getByText("PM2.5: Unavailable")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Your environmental outlook",
      })
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("alert")
    ).not.toBeInTheDocument();
  });
});

// ==========================================
// MALFORMED FORECAST INTEGRATION
// ==========================================

describe("App defensive forecast rendering", () => {
  it.each([
    { label: "null", value: null },
    { label: "undefined", value: undefined },
    { label: "empty array", value: [] },
    { label: "empty object", value: {} },
    { label: "string", value: "invalid" },
    { label: "number", value: 42 },
    { label: "boolean", value: true },
    { label: "null entry", value: [null] },
    { label: "undefined entry", value: [undefined] },
    { label: "malformed entry", value: [{}] },
  ])(
    "preserves the dashboard when daily forecast contains $label",
    async ({ value }) => {
      const snapshot = createEnvironmentalSnapshot();

      snapshot.forecast = {
        status: "available",
        daily: value,
        error: null,
      } as unknown as EnvironmentalSnapshot["forecast"];

      await exploreSnapshot(snapshot, vancouver, true);

      expect(
        screen.getByText(
          "Temperature forecast data is currently unavailable."
        )
      ).toBeInTheDocument();

      expect(
        screen.queryByRole("img", {
          name: /Line chart showing daily forecast temperatures/,
        })
      ).not.toBeInTheDocument();

      expect(
        within(getWeatherCard()).getByRole("heading", {
          name: "5.8°C",
        })
      ).toBeInTheDocument();

      expect(
        within(getAirQualityCard()).getByRole("heading", {
          name: "Moderate",
        })
      ).toBeInTheDocument();

      expect(
        screen.queryByRole("alert")
      ).not.toBeInTheDocument();
    }
  );

  it("preserves valid forecast points alongside malformed entries", async () => {
    const snapshot = createEnvironmentalSnapshot();

    snapshot.forecast = {
      status: "available",
      daily: [
        null,
        { date: "2026-12-03", temperature_c: 7.8 },
        { date: "invalid", temperature_c: 10 },
        { date: "2026-12-05", temperature_c: 0 },
      ],
      error: null,
    } as unknown as EnvironmentalSnapshot["forecast"];

    await exploreSnapshot(snapshot, vancouver, true);

    expect(
      screen.getByRole("heading", {
        name: "Daily high temperature outlook",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("img", {
        name: /Line chart showing daily forecast temperatures/,
      })
    ).toBeInTheDocument();

    expect(
      within(getWeatherCard()).getByRole("heading", {
        name: "5.8°C",
      })
    ).toBeInTheDocument();
  });
});
