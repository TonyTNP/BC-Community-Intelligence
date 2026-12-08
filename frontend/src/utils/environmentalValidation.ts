/**
 * Shared runtime environmental validation.
 *
 * Validation rules must remain consistent with
 * the Python backend environmental validation module.
 */

const VALID_WEATHER_CODES = new Set<number>([
  0, 1, 2, 3,
  45, 48,
  51, 53, 55, 56, 57,
  61, 63, 65, 66, 67,
  71, 73, 75, 77,
  80, 81, 82,
  85, 86,
  95, 96, 99,
]);


/**
 * Accepts only finite JavaScript numbers.
 */
export function isValidNumber(
  value: unknown
): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value)
  );
}


/**
 * Temperatures may be positive, negative or zero.
 */
export function isValidTemperature(
  value: unknown
): value is number {
  return isValidNumber(value);
}


/**
 * Wind speed, pollutant concentrations and AQI
 * must be finite and nonnegative.
 */
export function isValidNonnegativeMeasurement(
  value: unknown
): value is number {
  return (
    isValidNumber(value) &&
    value >= 0
  );
}


/**
 * Accepts only supported WMO weather codes.
 */
export function isValidWeatherCode(
  value: unknown
): value is number {
  return (
    isValidNumber(value) &&
    Number.isInteger(value) &&
    VALID_WEATHER_CODES.has(value)
  );
}


/**
 * Validates a real calendar date in YYYY-MM-DD format.
 *
 * Rejects impossible dates and year zero to remain
 * consistent with Python's datetime.date.
 */
export function isValidForecastDate(
  value: unknown
): value is string {
  if (typeof value !== "string") {
    return false;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  if (value.startsWith("0000-")) {
    return false;
  }

  const parsedDate = new Date(
    `${value}T12:00:00.000Z`
  );

  if (!Number.isFinite(parsedDate.getTime())) {
    return false;
  }

  return (
    parsedDate.toISOString().slice(0, 10) === value
  );
}


/**
 * Runtime-validated daily temperature forecast.
 */
export interface ValidForecastPoint {
  date: string;
  temperature_c: number;
}


/**
 * Validates an individual forecast entry.
 */
export function isValidForecastPoint(
  value: unknown
): value is ValidForecastPoint {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return false;
  }

  const point = value as Record<string, unknown>;

  return (
    isValidForecastDate(point.date) &&
    isValidTemperature(point.temperature_c)
  );
}


/**
 * Removes malformed forecast entries without
 * mutating the original dataset.
 *
 * Valid entries retain their original order.
 */
export function sanitizeForecastData(
  value: unknown
): ValidForecastPoint[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(isValidForecastPoint);
}
