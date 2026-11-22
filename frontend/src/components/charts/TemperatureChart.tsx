
/**
 * TemperatureChart.tsx
 *
 * Community Compass — Environmental Visualization Layer
 *
 * Purpose:
 * Display a daily temperature forecast using a responsive,
 * interactive line chart.
 *
 * Design decisions:
 * - The component receives data through props rather than
 *   fetching it directly from an external API.
 * - Forecast timestamps and temperatures are supplied by
 *   the backend using a consistent data contract.
 * - Empty and invalid datasets are handled gracefully.
 * - Chart styling follows the Community Compass design system.
 *
 * This separation makes the chart reusable, testable, and
 * independent of the backend's implementation details.
 */

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/**
 * Represents one daily temperature forecast observation.
 *
 * The date must use ISO calendar format (YYYY-MM-DD).
 * Temperature values are expressed in degrees Celsius.
 */
export interface TemperatureDataPoint {
  date: string;
  temperature_c: number;
}

interface TemperatureChartProps {
  data: TemperatureDataPoint[];
}

/**
 * Converts an ISO calendar date into a short readable label.
 *
 * UTC is used to prevent date-only strings from shifting
 * to the previous day in some browser time zones.
 */
function formatDate(date: string): string {
  const parsed = new Date(`${date}T12:00:00Z`);

  if (Number.isNaN(parsed.getTime())) {
    return date;
  }

  return parsed.toLocaleDateString("en-CA", {
    weekday: "short",
    timeZone: "UTC",
  });
}

/**
 * Renders the temperature forecast chart.
 *
 * Data is validated before rendering to avoid plotting
 * non-finite values or malformed dates.
 */
export default function TemperatureChart({
  data,
}: TemperatureChartProps) {
  const validData = data.filter(
    (point) =>
      /^\d{4}-\d{2}-\d{2}$/.test(point.date) &&
      Number.isFinite(point.temperature_c)
  );

  if (validData.length === 0) {
    return (
      <article className="analytics-card">
        <p className="card-label">Temperature Forecast</p>

        <p className="secondary-value">
          Temperature forecast data is currently unavailable.
        </p>
      </article>
    );
  }

  const chartData = validData.map((point) => ({
    ...point,
    label: formatDate(point.date),
  }));

  return (
    <article className="analytics-card">
      <div className="analytics-card-header">
        <div>
          <p className="card-label">Temperature Forecast</p>
          <h3 className="analytics-card-title">
            Daily high temperature outlook
          </h3>
        </div>

        <span className="analytics-badge">°C</span>
      </div>

      <p className="analytics-description">
        Forecast daily maximum temperatures over the next seven days.
      </p>

      <div
        className="analytics-chart-container"
        role="img"
        aria-label="Line chart showing daily forecast temperatures in degrees Celsius."
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{
              top: 12,
              right: 16,
              left: -18,
              bottom: 0,
            }}
          >
            <CartesianGrid
              stroke="#e4eee9"
              strokeDasharray="4 4"
              vertical={false}
            />

            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "#64796f", fontSize: 12 }}
              tickMargin={12}
            />

            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: "#64796f", fontSize: 12 }}
              tickFormatter={(value: number) => `${value}°`}
            />

            <Tooltip
              formatter={(value, name) => [
                `${Number(value).toFixed(1)}°C`,
                name,
              ]}
              labelFormatter={(_label, payload) => {
                const point = payload?.[0]?.payload as
                  | { date?: string }
                  | undefined;
                return point?.date ?? "";
              }}
              contentStyle={{
                borderRadius: 14,
                border: "1px solid #d9e4df",
                background: "#ffffff",
                boxShadow: "0 8px 24px rgba(16,35,29,0.08)",
              }}
            />

            <Line
              type="monotone"
              dataKey="temperature_c"
              name="Temperature"
              stroke="#2d8a6b"
              strokeWidth={3}
              dot={{
                r: 4,
                fill: "#ffffff",
                stroke: "#2d8a6b",
                strokeWidth: 2,
              }}
              activeDot={{
                r: 6,
                fill: "#2d8a6b",
              }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <p className="analytics-footnote">
        Forecast values are estimates and may change.
      </p>
    </article>
  );
}
