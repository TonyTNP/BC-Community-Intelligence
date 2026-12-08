import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  sanitizeForecastData,
} from "../../utils/environmentalValidation";


// ==========================================
// TYPE DEFINITIONS
// ==========================================

export interface TemperatureDataPoint {
  date: string;
  temperature_c: number;
}

interface TemperatureChartProps {
  data: unknown;
}


// ==========================================
// DATE FORMATTING
// ==========================================

/**
 * Converts a validated ISO forecast date
 * into a short weekday label.
 *
 * UTC prevents timezone-dependent
 * changes to the displayed weekday.
 */
function formatDate(date: string): string {

  const parsed = new Date(
    `${date}T12:00:00Z`
  );

  return parsed.toLocaleDateString("en-CA", {
    weekday: "short",
    timeZone: "UTC",
  });

}


// ==========================================
// TEMPERATURE FORECAST COMPONENT
// ==========================================

export default function TemperatureChart({
  data,
}: TemperatureChartProps) {

  // Validate forecast data before rendering.
  const validData = sanitizeForecastData(data);


  // Gracefully handle unavailable forecast data.
  if (validData.length === 0) {

    return (
      <article className="analytics-card">

        <p className="card-label">
          Temperature Forecast
        </p>

        <p className="secondary-value">
          Temperature forecast data is currently unavailable.
        </p>

      </article>
    );

  }


  // Transform validated forecast data into
  // the structure required by Recharts.
  const chartData = validData.map(
    (point) => ({
      ...point,
      label: formatDate(point.date),
    })
  );


  return (
    <article className="analytics-card">

      <div className="analytics-card-header">

        <div>

          <p className="card-label">
            Temperature Forecast
          </p>

          <h3 className="analytics-card-title">
            Daily high temperature outlook
          </h3>

        </div>

        <span className="analytics-badge">
          °C
        </span>

      </div>


      <p className="analytics-description">
        Forecast daily maximum temperatures for
        available dates.
      </p>


      <div
        className="analytics-chart-container"
        role="img"
        aria-label="Line chart showing daily forecast temperatures in degrees Celsius."
      >

        <ResponsiveContainer
          width="100%"
          height="100%"
        >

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
              tick={{
                fill: "#64796f",
                fontSize: 12,
              }}
              tickMargin={12}
            />


            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{
                fill: "#64796f",
                fontSize: 12,
              }}
              tickFormatter={(value: number) =>
                `${value}°`
              }
            />


            <Tooltip

              formatter={(value, name) => [
                `${Number(value).toFixed(1)}°C`,
                name,
              ]}

              labelFormatter={(_label, payload) => {

                const point =
                  payload?.[0]?.payload as
                    | { date?: string }
                    | undefined;

                return point?.date ?? "";

              }}

              contentStyle={{
                borderRadius: 14,
                border: "1px solid #d9e4df",
                background: "#ffffff",
                boxShadow:
                  "0 8px 24px rgba(16,35,29,0.08)",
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