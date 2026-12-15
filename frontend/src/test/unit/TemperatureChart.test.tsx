import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

import TemperatureChart from
  "../../components/charts/TemperatureChart";

import type { TemperatureDataPoint } from
  "../../components/charts/TemperatureChart";


// ==========================================
// RECHARTS TEST DOUBLES
// ==========================================

interface ChartPoint {
  date: string;
  temperature_c: number;
  label: string;
}

interface ChildrenProps {
  children?: ReactNode;
}

vi.mock("recharts", () => ({

  ResponsiveContainer: ({ children }: ChildrenProps) => (
    <div data-testid="responsive-container">
      {children}
    </div>
  ),

  LineChart: ({
    children,
    data,
  }: ChildrenProps & { data: ChartPoint[] }) => (
    <div data-testid="line-chart">
      <pre data-testid="chart-data">
        {JSON.stringify(data)}
      </pre>
      {children}
    </div>
  ),

  CartesianGrid: () => null,

  XAxis: ({ dataKey }: { dataKey: string }) => (
    <div data-testid="x-axis">
      {dataKey}
    </div>
  ),

  YAxis: ({
    tickFormatter,
  }: {
    tickFormatter: (value: number) => string;
  }) => (
    <div data-testid="y-axis">

      <span data-testid="positive-tick">
        {tickFormatter(10)}
      </span>

      <span data-testid="negative-tick">
        {tickFormatter(-5)}
      </span>

      <span data-testid="zero-tick">
        {tickFormatter(0)}
      </span>

    </div>
  ),

  Tooltip: ({
    formatter,
    labelFormatter,
  }: {
    formatter: (
      value: number,
      name: string
    ) => [string, string];

    labelFormatter: (
      label: string,
      payload?: Array<{
        payload?: {
          date?: string;
        };
      }>
    ) => string;
  }) => (
    <div data-testid="tooltip">

      <span data-testid="tooltip-positive">
        {formatter(7.85, "Temperature")[0]}
      </span>

      <span data-testid="tooltip-negative">
        {formatter(-4.25, "Temperature")[0]}
      </span>

      <span data-testid="tooltip-name">
        {formatter(10, "Temperature")[1]}
      </span>

      <span data-testid="tooltip-date">
        {labelFormatter("Thu", [
          {
            payload: {
              date: "2026-12-03",
            },
          },
        ])}
      </span>

      <span data-testid="tooltip-empty-payload">
        {labelFormatter("Thu", [])}
      </span>

      <span data-testid="tooltip-missing-payload">
        {labelFormatter("Thu")}
      </span>

      <span data-testid="tooltip-missing-date">
        {labelFormatter("Thu", [
          { payload: {} },
        ])}
      </span>

    </div>
  ),

  Line: ({
    dataKey,
    name,
  }: {
    dataKey: string;
    name: string;
  }) => (
    <div data-testid="temperature-line">

      <span data-testid="line-data-key">
        {dataKey}
      </span>

      <span data-testid="line-name">
        {name}
      </span>

    </div>
  ),

}));


// ==========================================
// SHARED FIXTURES AND HELPERS
// ==========================================

const forecast: TemperatureDataPoint[] = [
  { date: "2026-12-03", temperature_c: 7.8 },
  { date: "2026-12-04", temperature_c: 7.9 },
  { date: "2026-12-05", temperature_c: 7.6 },
  { date: "2026-12-06", temperature_c: 6.1 },
  { date: "2026-12-07", temperature_c: 6.4 },
  { date: "2026-12-08", temperature_c: 8.8 },
  { date: "2026-12-09", temperature_c: 8.8 },
];

function getChartData(): ChartPoint[] {
  const content =
    screen.getByTestId("chart-data").textContent;

  return JSON.parse(content ?? "[]");
}

function createPoint(
  date: string,
  temperature: number
): TemperatureDataPoint {
  return {
    date,
    temperature_c: temperature,
  };
}


// ==========================================
// RENDERING AND ACCESSIBILITY — 6 TESTS
// ==========================================

describe("TemperatureChart rendering", () => {

  it("renders the forecast heading", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByRole("heading", {
        name: "Daily high temperature outlook",
      })
    ).toBeInTheDocument();
  });

  it("renders the forecast category", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByText("Temperature Forecast")
    ).toBeInTheDocument();
  });

  it("provides an accessible chart description", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByRole("img", {
        name: "Line chart showing daily forecast temperatures in degrees Celsius.",
      })
    ).toBeInTheDocument();
  });

  it("displays the Celsius unit", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByText("°C", { exact: true })
    ).toBeInTheDocument();
  });

  it("explains the forecast period", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByText(
        "Forecast daily maximum temperatures for available dates."
      )
    ).toBeInTheDocument();
  });

  it("displays the forecast disclaimer", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByText(
        "Forecast values are estimates and may change."
      )
    ).toBeInTheDocument();
  });

});


// ==========================================
// DATA TRANSFORMATION — 7 TESTS
// ==========================================

describe("TemperatureChart data transformation", () => {

  it("passes all seven valid forecast points", () => {
    render(<TemperatureChart data={forecast} />);

    expect(getChartData()).toHaveLength(7);
  });

  it("preserves original forecast dates", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      getChartData().map((point) => point.date)
    ).toEqual(
      forecast.map((point) => point.date)
    );
  });

  it("preserves original temperature measurements", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      getChartData().map(
        (point) => point.temperature_c
      )
    ).toEqual(
      forecast.map(
        (point) => point.temperature_c
      )
    );
  });

  it("generates the correct weekday labels", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      getChartData().map((point) => point.label)
    ).toEqual([
      "Thu",
      "Fri",
      "Sat",
      "Sun",
      "Mon",
      "Tue",
      "Wed",
    ]);
  });

  it("supports negative temperatures", () => {
    render(
      <TemperatureChart
        data={[createPoint("2026-12-03", -15.5)]}
      />
    );

    expect(
      getChartData()[0].temperature_c
    ).toBe(-15.5);
  });

  it("supports zero degrees Celsius", () => {
    render(
      <TemperatureChart
        data={[createPoint("2026-12-03", 0)]}
      />
    );

    expect(
      getChartData()[0].temperature_c
    ).toBe(0);
  });

  it("does not mutate the original forecast", () => {
    const original = structuredClone(forecast);

    render(<TemperatureChart data={forecast} />);

    expect(forecast).toEqual(original);
  });

});


// ==========================================
// DATA VALIDATION — 13 TESTS
// ==========================================

describe("TemperatureChart data validation", () => {

  it("handles an empty forecast dataset", () => {
    render(<TemperatureChart data={[]} />);

    expect(
      screen.getByText(
        "Temperature forecast data is currently unavailable."
      )
    ).toBeInTheDocument();
  });

  it("does not render a chart for empty data", () => {
    render(<TemperatureChart data={[]} />);

    expect(
      screen.queryByTestId("line-chart")
    ).not.toBeInTheDocument();
  });

  it.each([
    "",
    "invalid-date",
    "12/03/2026",
    "2026-12-3",
    "2026-1-03",
    "2026-12-03T12:00:00Z",
  ])("rejects malformed date: %s", (date) => {

    render(
      <TemperatureChart
        data={[createPoint(date, 10)]}
      />
    );

    expect(
      screen.queryByTestId("line-chart")
    ).not.toBeInTheDocument();
  });

  it.each([
    NaN,
    Infinity,
    -Infinity,
  ])("rejects non-finite temperature: %s", (value) => {

    render(
      <TemperatureChart
        data={[createPoint("2026-12-03", value)]}
      />
    );

    expect(
      screen.queryByTestId("line-chart")
    ).not.toBeInTheDocument();
  });

  it("preserves valid points in a mixed dataset", () => {
    render(
      <TemperatureChart
        data={[
          createPoint("2026-12-03", 7.8),
          createPoint("invalid", 12),
          createPoint("2026-12-04", NaN),
          createPoint("2026-12-05", 5.2),
        ]}
      />
    );

    expect(getChartData()).toHaveLength(2);

    expect(
      getChartData().map((point) => point.date)
    ).toEqual([
      "2026-12-03",
      "2026-12-05",
    ]);
  });

  it("displays fallback when all points are invalid", () => {
    render(
      <TemperatureChart
        data={[
          createPoint("invalid", 10),
          createPoint("2026-12-03", Infinity),
        ]}
      />
    );

    expect(
      screen.getByText(
        "Temperature forecast data is currently unavailable."
      )
    ).toBeInTheDocument();
  });

});


// ==========================================
// CALENDAR VALIDATION — 5 TESTS
// ==========================================

describe("TemperatureChart calendar validation", () => {

  it.each([
    "2026-02-30",
    "2026-02-29",
    "2026-04-31",
    "2026-13-01",
  ])("rejects impossible calendar date: %s", (date) => {

    render(
      <TemperatureChart
        data={[createPoint(date, 10)]}
      />
    );

    expect(
      screen.queryByTestId("line-chart")
    ).not.toBeInTheDocument();
  });

  it("accepts February 29 in a leap year", () => {
    render(
      <TemperatureChart
        data={[createPoint("2028-02-29", 4.5)]}
      />
    );

    expect(getChartData()).toHaveLength(1);

    expect(
      getChartData()[0].label
    ).toBe("Tue");
  });

});


// ==========================================
// AXIS AND TOOLTIP FORMATTING — 8 TESTS
// ==========================================

describe("TemperatureChart formatting", () => {

  it("uses weekday labels for the horizontal axis", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByTestId("x-axis")
    ).toHaveTextContent("label");
  });

  it("formats positive axis temperatures", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByTestId("positive-tick")
    ).toHaveTextContent("10°");
  });

  it("formats negative and zero axis temperatures", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByTestId("negative-tick")
    ).toHaveTextContent("-5°");

    expect(
      screen.getByTestId("zero-tick")
    ).toHaveTextContent("0°");
  });

  it("formats tooltip temperatures to one decimal place", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByTestId("tooltip-positive")
    ).toHaveTextContent("7.8°C");

    expect(
      screen.getByTestId("tooltip-negative")
    ).toHaveTextContent("-4.3°C");
  });

  it("preserves the tooltip measurement name", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByTestId("tooltip-name")
    ).toHaveTextContent("Temperature");
  });

  it("displays the original date in the tooltip", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByTestId("tooltip-date")
    ).toHaveTextContent("2026-12-03");
  });

  it("handles absent tooltip payloads and dates", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByTestId("tooltip-empty-payload")
    ).toBeEmptyDOMElement();

    expect(
      screen.getByTestId("tooltip-missing-payload")
    ).toBeEmptyDOMElement();

    expect(
      screen.getByTestId("tooltip-missing-date")
    ).toBeEmptyDOMElement();
  });

  it("configures the temperature measurement series", () => {
    render(<TemperatureChart data={forecast} />);

    expect(
      screen.getByTestId("line-data-key")
    ).toHaveTextContent("temperature_c");

    expect(
      screen.getByTestId("line-name")
    ).toHaveTextContent("Temperature");
  });

});
// ==========================================
// MALFORMED FORECAST CONTAINERS
// ==========================================

describe("TemperatureChart defensive container validation", () => {
  it.each([
    { label: "null", value: null },
    { label: "undefined", value: undefined },
    { label: "empty object", value: {} },
    { label: "string", value: "invalid" },
    { label: "number", value: 42 },
    { label: "boolean", value: true },
    {
      label: "array-like object",
      value: { 0: forecast[0], length: 1 },
    },
  ])(
    "handles a forecast container containing $label",
    ({ value }) => {
      render(
        <TemperatureChart
          data={value as unknown as TemperatureDataPoint[]}
        />
      );

      expect(
        screen.getByText(
          "Temperature forecast data is currently unavailable."
        )
      ).toBeInTheDocument();

      expect(
        screen.queryByTestId("line-chart")
      ).not.toBeInTheDocument();
    }
  );
});

// ==========================================
// MALFORMED FORECAST ENTRIES
// ==========================================

describe("TemperatureChart defensive entry validation", () => {
  it.each([
    { label: "null entry", value: null },
    { label: "undefined entry", value: undefined },
    { label: "numeric entry", value: 42 },
    { label: "boolean entry", value: true },
    { label: "string entry", value: "invalid" },
    { label: "array entry", value: [] },
    { label: "empty object", value: {} },
    {
      label: "missing date",
      value: { temperature_c: 10 },
    },
    {
      label: "missing temperature",
      value: { date: "2026-12-03" },
    },
    {
      label: "null date",
      value: { date: null, temperature_c: 10 },
    },
    {
      label: "numeric date",
      value: { date: 20261203, temperature_c: 10 },
    },
    {
      label: "boolean date",
      value: { date: true, temperature_c: 10 },
    },
    {
      label: "year zero",
      value: { date: "0000-01-01", temperature_c: 10 },
    },
    {
      label: "numeric string temperature",
      value: { date: "2026-12-03", temperature_c: "10" },
    },
    {
      label: "boolean temperature",
      value: { date: "2026-12-03", temperature_c: true },
    },
    {
      label: "null temperature",
      value: { date: "2026-12-03", temperature_c: null },
    },
    {
      label: "object temperature",
      value: { date: "2026-12-03", temperature_c: {} },
    },
    {
      label: "array temperature",
      value: { date: "2026-12-03", temperature_c: [] },
    },
  ])(
    "rejects forecast data containing $label",
    ({ value }) => {
      render(
        <TemperatureChart
          data={[value] as unknown as TemperatureDataPoint[]}
        />
      );

      expect(
        screen.getByText(
          "Temperature forecast data is currently unavailable."
        )
      ).toBeInTheDocument();

      expect(
        screen.queryByTestId("line-chart")
      ).not.toBeInTheDocument();
    }
  );
});

// ==========================================
// PARTIAL FORECAST RESILIENCE
// ==========================================

describe("TemperatureChart partial forecast resilience", () => {
  it("preserves valid points among malformed entries", () => {
    const mixedData = [
      null,
      { date: "2026-12-03", temperature_c: -5 },
      undefined,
      { date: "2026-02-30", temperature_c: 12 },
      { date: "2026-12-05", temperature_c: 0 },
      { date: "2026-12-06", temperature_c: "12" },
      { date: "2026-12-07", temperature_c: 8.5 },
      {},
    ];

    render(
      <TemperatureChart
        data={mixedData as unknown as TemperatureDataPoint[]}
      />
    );

    expect(getChartData()).toEqual([
      {
        date: "2026-12-03",
        temperature_c: -5,
        label: "Thu",
      },
      {
        date: "2026-12-05",
        temperature_c: 0,
        label: "Sat",
      },
      {
        date: "2026-12-07",
        temperature_c: 8.5,
        label: "Mon",
      },
    ]);
  });

  it("does not mutate a partially malformed dataset", () => {
    const mixedData = [
      null,
      { date: "2026-12-03", temperature_c: 10 },
      { date: "invalid", temperature_c: 20 },
    ];

    const original = structuredClone(mixedData);

    render(
      <TemperatureChart
        data={mixedData as unknown as TemperatureDataPoint[]}
      />
    );

    expect(mixedData).toEqual(original);
  });

  it("accurately describes a partial forecast period", () => {
    render(
      <TemperatureChart
        data={[createPoint("2026-12-03", 7.8)]}
      />
    );

    expect(
      screen.getByText(
        "Forecast daily maximum temperatures for available dates."
      )
    ).toBeInTheDocument();
  });
});
