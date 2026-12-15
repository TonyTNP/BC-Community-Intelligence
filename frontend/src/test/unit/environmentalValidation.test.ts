
import {
  describe,
  expect,
  it,
} from "vitest";

import {
  isValidNumber,
  isValidTemperature,
  isValidNonnegativeMeasurement,
  isValidWeatherCode,
  isValidForecastDate,
  isValidForecastPoint,
  sanitizeForecastData,
} from "../../utils/environmentalValidation";


// ==========================================
// SHARED TEST DATA
// ==========================================

const validNumbers = [
  0,
  1,
  -1,
  5.8,
  -12.5,
  100,
  Number.MAX_SAFE_INTEGER,
  Number.MIN_SAFE_INTEGER,
];

const invalidNumbers: unknown[] = [
  null,
  undefined,
  true,
  false,
  "5.8",
  "0",
  "",
  "invalid",
  [],
  {},
  NaN,
  Infinity,
  -Infinity,
];


// ==========================================
// FINITE NUMBER VALIDATION
// ==========================================

describe("isValidNumber", () => {

  it.each(validNumbers)(
    "accepts finite number %s",
    (value) => {
      expect(isValidNumber(value)).toBe(true);
    }
  );

  it.each(
    invalidNumbers.map((value) => ({ value }))
  )(
    "rejects invalid number $value",
    ({ value }) => {
      expect(isValidNumber(value)).toBe(false);
    }
  );

});


// ==========================================
// TEMPERATURE VALIDATION
// ==========================================

describe("isValidTemperature", () => {

  it.each(validNumbers)(
    "accepts temperature %s",
    (value) => {
      expect(isValidTemperature(value)).toBe(true);
    }
  );

  it.each(
    invalidNumbers.map((value) => ({ value }))
  )(
    "rejects invalid temperature $value",
    ({ value }) => {
      expect(isValidTemperature(value)).toBe(false);
    }
  );

});


// ==========================================
// NONNEGATIVE MEASUREMENT VALIDATION
// ==========================================

describe("isValidNonnegativeMeasurement", () => {

  it.each([
    0,
    1,
    5.8,
    12.7,
    100,
    150,
    173.5,
    Number.MAX_SAFE_INTEGER,
  ])(
    "accepts nonnegative measurement %s",
    (value) => {
      expect(
        isValidNonnegativeMeasurement(value)
      ).toBe(true);
    }
  );

  it.each(
    [
      ...invalidNumbers,
      -1,
      -12.7,
      -100,
    ].map((value) => ({ value }))
  )(
    "rejects invalid measurement $value",
    ({ value }) => {
      expect(
        isValidNonnegativeMeasurement(value)
      ).toBe(false);
    }
  );

});


// ==========================================
// WEATHER CODE VALIDATION
// ==========================================

describe("isValidWeatherCode", () => {

  it.each([
    0, 1, 2, 3,
    45, 48,
    51, 53, 55, 56, 57,
    61, 63, 65, 66, 67,
    71, 73, 75, 77,
    80, 81, 82,
    85, 86,
    95, 96, 99,
  ])(
    "accepts supported weather code %s",
    (value) => {
      expect(
        isValidWeatherCode(value)
      ).toBe(true);
    }
  );

  it.each(
    [
      ...invalidNumbers,
      -1,
      4,
      44,
      49,
      100,
      999,
      3.5,
      "3",
    ].map((value) => ({ value }))
  )(
    "rejects unsupported weather code $value",
    ({ value }) => {
      expect(
        isValidWeatherCode(value)
      ).toBe(false);
    }
  );

});


// ==========================================
// FORECAST DATE VALIDATION
// ==========================================

describe("isValidForecastDate", () => {

  it.each([
    "2026-12-04",
    "2026-01-01",
    "2026-12-31",
    "2028-02-29",
    "2000-02-29",
    "2026-04-30",
    "2027-01-01",
    "0001-01-01",
    "9999-12-31",
  ])(
    "accepts valid calendar date %s",
    (value) => {
      expect(
        isValidForecastDate(value)
      ).toBe(true);
    }
  );

  it.each(
    [
      null,
      undefined,
      true,
      false,
      20261204,
      [],
      {},
      "",
      "invalid",
      "20261204",
      "2026-12-4",
      "2026-2-04",
      "2026-02-29",
      "2026-02-30",
      "2026-04-31",
      "2026-13-01",
      "2026-00-01",
      "2026-12-00",
      "2026-12-32",
      "1900-02-29",
      "0000-01-01",
      "2026-12-04T00:00:00",
      " 2026-12-04",
      "2026-12-04 ",
    ].map((value) => ({ value }))
  )(
    "rejects invalid calendar date $value",
    ({ value }) => {
      expect(
        isValidForecastDate(value)
      ).toBe(false);
    }
  );

});


// ==========================================
// FORECAST POINT VALIDATION
// ==========================================

describe("isValidForecastPoint", () => {

  it.each([
    {
      date: "2026-12-04",
      temperature_c: 8.5,
    },
    {
      date: "2026-12-05",
      temperature_c: 0,
    },
    {
      date: "2026-12-06",
      temperature_c: -12.5,
    },
    {
      date: "2028-02-29",
      temperature_c: 5.2,
    },
  ])(
    "accepts valid forecast point $date",
    (point) => {
      expect(
        isValidForecastPoint(point)
      ).toBe(true);
    }
  );

  it.each(
    [
      null,
      undefined,
      true,
      false,
      123,
      "invalid",
      [],
      {},
      { date: "2026-12-04" },
      { temperature_c: 8.5 },
      {
        date: "2026-02-30",
        temperature_c: 8.5,
      },
      {
        date: null,
        temperature_c: 8.5,
      },
      {
        date: "2026-12-04",
        temperature_c: null,
      },
      {
        date: "2026-12-04",
        temperature_c: "8.5",
      },
      {
        date: "2026-12-04",
        temperature_c: true,
      },
      {
        date: "2026-12-04",
        temperature_c: NaN,
      },
      {
        date: "2026-12-04",
        temperature_c: Infinity,
      },
      {
        date: "2026-12-04",
        temperature_c: -Infinity,
      },
    ].map((value) => ({ value }))
  )(
    "rejects malformed forecast point $value",
    ({ value }) => {
      expect(
        isValidForecastPoint(value)
      ).toBe(false);
    }
  );

});


// ==========================================
// FORECAST DATA SANITIZATION
// ==========================================

describe("sanitizeForecastData", () => {

  const firstDay = {
    date: "2026-12-04",
    temperature_c: 8.5,
  };

  const secondDay = {
    date: "2026-12-05",
    temperature_c: 0,
  };

  const thirdDay = {
    date: "2026-12-06",
    temperature_c: -5.2,
  };

  it("preserves valid forecast data", () => {

    expect(
      sanitizeForecastData([
        firstDay,
        secondDay,
        thirdDay,
      ])
    ).toEqual([
      firstDay,
      secondDay,
      thirdDay,
    ]);

  });

  it("removes malformed forecast entries", () => {

    expect(
      sanitizeForecastData([
        firstDay,
        null,
        {},
        "invalid",
        secondDay,
        {
          date: "2026-02-30",
          temperature_c: 999,
        },
        thirdDay,
      ])
    ).toEqual([
      firstDay,
      secondDay,
      thirdDay,
    ]);

  });

  it("removes nonfinite forecast temperatures", () => {

    expect(
      sanitizeForecastData([
        firstDay,
        {
          date: "2026-12-05",
          temperature_c: NaN,
        },
        {
          date: "2026-12-06",
          temperature_c: Infinity,
        },
        {
          date: "2026-12-07",
          temperature_c: -Infinity,
        },
      ])
    ).toEqual([firstDay]);

  });

  it("returns an empty array for empty data", () => {

    expect(
      sanitizeForecastData([])
    ).toEqual([]);

  });

  it("returns an empty array when all entries are invalid", () => {

    expect(
      sanitizeForecastData([
        null,
        {},
        "invalid",
      ])
    ).toEqual([]);

  });

  it("preserves the order of valid entries", () => {

    expect(
      sanitizeForecastData([
        thirdDay,
        firstDay,
        secondDay,
      ])
    ).toEqual([
      thirdDay,
      firstDay,
      secondDay,
    ]);

  });

  it("does not mutate the original array", () => {

    const original = [
      firstDay,
      null,
      secondDay,
    ];

    const copy = [...original];

    const result =
      sanitizeForecastData(original);

    expect(original).toEqual(copy);

    expect(result).not.toBe(original);

    expect(result).toEqual([
      firstDay,
      secondDay,
    ]);

  });

  it.each(
    [
      null,
      undefined,
      {},
      "invalid",
      123,
      true,
      false,
    ].map((value) => ({ value }))
  )(
    "rejects malformed forecast dataset $value",
    ({ value }) => {
      expect(
        sanitizeForecastData(value)
      ).toEqual([]);
    }
  );

});
