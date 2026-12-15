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
  SearchStrategy,
} from "../../types/location";

import {
  vancouver,
  victoria,
  fuzzyVancouver,
  richmondBC,
  richmondQC,
  richmondPEI1,
  richmondPEI2,
} from "../fixtures/locations";

import {
  vancouverSnapshot,
  victoriaSnapshot,
  richmondQCSnapshot,
  richmondPEI2Snapshot,
  weatherUnavailableSnapshot,
  airQualityUnavailableSnapshot,
  forecastUnavailableSnapshot,
  allServicesUnavailableSnapshot,
} from "../fixtures/snapshots";

import {
  RECENT_SEARCH_STORAGE_KEY,
  loadRecentSearches,
  saveRecentSearches,
} from "../../services/recentSearchStorage";


// ==========================================
// HTTP MOCK AND TEST ENVIRONMENT
// ==========================================

const fetchMock = vi.fn<typeof fetch>();

const originalScrollIntoView =
  Object.getOwnPropertyDescriptor(
    Element.prototype,
    "scrollIntoView"
  );

class ResizeObserverMock {

  observe() {}

  unobserve() {}

  disconnect() {}

}

beforeEach(() => {

  vi.useFakeTimers();

  fetchMock.mockReset();

  vi.stubGlobal("fetch", fetchMock);

  vi.stubGlobal(
    "ResizeObserver",
    ResizeObserverMock
  );

  vi.spyOn(
    HTMLElement.prototype,
    "getBoundingClientRect"
  ).mockReturnValue({
    x: 0,
    y: 0,
    width: 800,
    height: 320,
    top: 0,
    right: 800,
    bottom: 320,
    left: 0,
    toJSON: () => ({}),
  });

  Object.defineProperty(
    Element.prototype,
    "scrollIntoView",
    {
      configurable: true,
      writable: true,
      value: vi.fn(),
    }
  );

  window.localStorage.clear();

});

afterEach(() => {

  cleanup();

  vi.clearAllTimers();

  vi.useRealTimers();

  vi.restoreAllMocks();

  vi.unstubAllGlobals();

  window.localStorage.clear();

  if (originalScrollIntoView) {

    Object.defineProperty(
      Element.prototype,
      "scrollIntoView",
      originalScrollIntoView
    );

  } else {

    Reflect.deleteProperty(
      Element.prototype,
      "scrollIntoView"
    );

  }

});


// ==========================================
// SHARED TEST HELPERS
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


function mockSuggestions(
  query: string,
  results: LocationSuggestion[],
  strategy: SearchStrategy = "primary"
) {

  fetchMock.mockResolvedValueOnce(
    jsonResponse({
      query,
      count: results.length,
      results,
      strategy,
    })
  );

}


function mockSnapshot(
  snapshot: unknown = vancouverSnapshot
) {

  fetchMock.mockResolvedValueOnce(
    jsonResponse(snapshot)
  );

}


function createDeferred<T>() {

  let resolve!: (value: T) => void;

  let reject!: (reason?: unknown) => void;

  const promise = new Promise<T>(
    (resolvePromise, rejectPromise) => {

      resolve = resolvePromise;

      reject = rejectPromise;

    }
  );

  return {
    promise,
    resolve,
    reject,
  };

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


function getSearchInput() {

  return screen.getByRole(
    "combobox",
    {
      name: "Search Canadian communities",
    }
  );

}


function getExploreButton() {
  return screen.getByRole("button", {
    name: "Explore",
  });
}


function getClearButton() {
  return screen.getByRole("button", {
    name: "Clear",
  });
}


function getHistory() {

  return screen.getByRole(
    "region",
    {
      name: "Recently explored communities",
    }
  );

}


function getRequestUrls(
  pathname: string
): URL[] {

  return fetchMock.mock.calls
    .map(([input]) => {

      const url =
        input instanceof Request
          ? input.url
          : String(input);

      return new URL(url);

    })
    .filter(
      (url) => url.pathname === pathname
    );

}


function getSnapshotRequests() {

  return getRequestUrls(
    "/community-snapshot"
  );

}


function getSuggestionRequests() {

  return getRequestUrls(
    "/locations/search"
  );

}


function enterQuery(query: string) {

  const input = getSearchInput();

  fireEvent.focus(input);

  fireEvent.change(input, {
    target: {
      value: query,
    },
  });

}


async function searchAndSelect(
  query = "Vancouver",
  results: LocationSuggestion[] = [vancouver],
  selectedIndex = 0,
  strategy: SearchStrategy = "primary"
) {

  mockSuggestions(
    query,
    results,
    strategy
  );

  enterQuery(query);

  await advanceTime();

  const options =
    screen.getAllByRole("option");

  fireEvent.click(
    options[selectedIndex]
  );

}


async function exploreSelected() {

  await act(async () => {

    fireEvent.click(
      getExploreButton()
    );

  });

}


async function exploreVancouver(
  snapshot: unknown = vancouverSnapshot
) {

  await searchAndSelect();

  mockSnapshot(snapshot);

  await exploreSelected();

}


function seedHistory(
  locations: LocationSuggestion[]
) {
  // Seed historical searches before the current test time.
  const referenceTime = Date.now() - 60_000;

  const saved = saveRecentSearches(
    locations.map((location, index) => ({
      location,
      searchedAt: new Date(
        referenceTime - index * 1000
      ).toISOString(),
    }))
  );

  expect(saved).toBe(true);
}


// ==========================================
// INITIAL RENDERING AND INPUT VALIDATION
// ==========================================

describe("App initialization and validation", () => {

  it("renders the application welcome state", () => {

    render(<App />);

    expect(
      screen.getByRole("heading", {
        name: "Explore environmental intelligence",
      })
    ).toBeInTheDocument();

    expect(
      getSearchInput()
    ).toHaveValue("");

    expect(
      getExploreButton()
    ).toBeEnabled();

  });


  it("does not initiate requests on initial render", async () => {

    render(<App />);

    await advanceTime(1000);

    expect(fetchMock).not.toHaveBeenCalled();

  });


  it("disables Clear when no state needs resetting", () => {

    render(<App />);

    expect(
      getClearButton()
    ).toBeDisabled();

  });


  it("rejects an empty community search", async () => {

    render(<App />);

    await exploreSelected();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "Please enter a Canadian community to explore."
    );

    expect(
      getSnapshotRequests()
    ).toHaveLength(0);

  });


  it("rejects whitespace-only community input", async () => {

    render(<App />);

    enterQuery("   ");

    await exploreSelected();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "Please enter a Canadian community to explore."
    );

    expect(
      getSnapshotRequests()
    ).toHaveLength(0);

  });


  it("requires explicit community selection", async () => {

    render(<App />);

    mockSuggestions(
      "Vancouver",
      [vancouver]
    );

    enterQuery("Vancouver");

    await advanceTime();

    await exploreSelected();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "Please select a community from the search suggestions before exploring."
    );

    expect(
      getSnapshotRequests()
    ).toHaveLength(0);

  });


  it("invalidates a selection when the input is edited", async () => {

    render(<App />);

    await searchAndSelect();

    enterQuery("Victoria");

    await exploreSelected();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "Please select a community from the search suggestions before exploring."
    );

    expect(
      getSnapshotRequests()
    ).toHaveLength(0);

  });


  it("clears validation errors when the input changes", async () => {

    render(<App />);

    await exploreSelected();

    expect(
      screen.getByRole("alert")
    ).toBeInTheDocument();

    enterQuery("Victoria");

    expect(
      screen.queryByRole("alert")
    ).not.toBeInTheDocument();

  });


  it("rejects an invalid geographic identifier", async () => {

    render(<App />);

    await searchAndSelect(
      "Vancouver",
      [{ ...vancouver, id: 0 }]
    );

    await exploreSelected();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "The selected community is invalid."
    );

    expect(
      getSnapshotRequests()
    ).toHaveLength(0);

  });

});


// ==========================================
// INTELLIGENT COMMUNITY SEARCH
// ==========================================

describe("App intelligent search integration", () => {

  it("requests suggestions through the real location service", async () => {

    render(<App />);

    mockSuggestions(
      "Vancouver",
      [vancouver]
    );

    enterQuery("Vancouver");

    await advanceTime();

    const requests =
      getSuggestionRequests();

    expect(requests).toHaveLength(1);

    expect(
      requests[0].searchParams.get("q")
    ).toBe("Vancouver");

    expect(
      requests[0].searchParams.get("limit")
    ).toBe("10");

    expect(
      screen.getByRole("option")
    ).toHaveTextContent("Vancouver");

  });


  it("supports fuzzy search and successful exploration", async () => {

    render(<App />);

    mockSuggestions(
      "Vancuver",
      [fuzzyVancouver],
      "fuzzy"
    );

    enterQuery("Vancuver");

    await advanceTime();

    expect(
      screen.getByText("Did you mean?")
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("option")
    );

    mockSnapshot();

    await exploreSelected();

    expect(
      getSnapshotRequests()[0]
        .searchParams.get("location_id")
    ).toBe(String(vancouver.id));

    expect(
      screen.getByRole("heading", {
        name: "Vancouver, British Columbia",
      })
    ).toBeInTheDocument();

  });


  it("retrieves snapshots using geographic ID rather than city name", async () => {

    render(<App />);

    await exploreVancouver();

    const requests =
      getSnapshotRequests();

    expect(requests).toHaveLength(1);

    expect(
      requests[0].searchParams.get("location_id")
    ).toBe(String(vancouver.id));

    expect(
      requests[0].searchParams.has("city")
    ).toBe(false);

  });


  it("distinguishes communities with identical names in different provinces", async () => {

    render(<App />);

    await searchAndSelect(
      "Richmond",
      [richmondBC, richmondQC],
      1
    );

    mockSnapshot(richmondQCSnapshot);

    await exploreSelected();

    expect(
      getSnapshotRequests()[0]
        .searchParams.get("location_id")
    ).toBe(String(richmondQC.id));

    expect(
      screen.getByRole("heading", {
        name: "Richmond, Quebec",
      })
    ).toBeInTheDocument();

  });


  it("preserves identity when communities have identical display labels", async () => {

    render(<App />);

    await searchAndSelect(
      "Richmond",
      [richmondPEI1, richmondPEI2],
      1
    );

    mockSnapshot(richmondPEI2Snapshot);

    await exploreSelected();

    expect(
      getSnapshotRequests()[0]
        .searchParams.get("location_id")
    ).toBe(String(richmondPEI2.id));

    expect(
      loadRecentSearches()[0].location.id
    ).toBe(richmondPEI2.id);

  });


  it("supports keyboard selection followed by exploration", async () => {

    render(<App />);

    mockSuggestions(
      "Richmond",
      [richmondBC, richmondQC]
    );

    enterQuery("Richmond");

    await advanceTime();

    fireEvent.keyDown(
      getSearchInput(),
      { key: "ArrowUp" }
    );

    fireEvent.keyDown(
      getSearchInput(),
      { key: "Enter" }
    );

    expect(
      getSearchInput()
    ).toHaveValue("Richmond, Quebec");

    mockSnapshot(richmondQCSnapshot);

    await exploreSelected();

    expect(
      getSnapshotRequests()[0]
        .searchParams.get("location_id")
    ).toBe(String(richmondQC.id));

  });

});


// ==========================================
// ENVIRONMENTAL DASHBOARD RENDERING
// ==========================================

describe("App environmental dashboard", () => {

  it("renders the validated community heading", async () => {

    render(<App />);

    await exploreVancouver();

    expect(
      screen.getByRole("heading", {
        name: "Vancouver, British Columbia",
      })
    ).toBeInTheDocument();

  });


  it("renders current weather measurements", async () => {

    render(<App />);

    await exploreVancouver();

    expect(
      screen.getByRole("heading", {
        name: "5.8°C",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText("Overcast")
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Wind speed: 12.7 km/h"
      )
    ).toBeInTheDocument();

  });


  it("renders air quality measurements", async () => {

    render(<App />);

    await exploreVancouver();

    expect(
      screen.getByRole("heading", {
        name: "Moderate",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "European AQI: 45"
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "PM2.5: 7.2 µg/m³"
      )
    ).toBeInTheDocument();

  });


  it("renders the environmental summary", async () => {

    render(<App />);

    await exploreVancouver();

    expect(
      screen.getByRole("heading", {
        name: "Your environmental outlook",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        vancouverSnapshot.summary
      )
    ).toBeInTheDocument();

  });


  it("renders the actual temperature forecast component", async () => {

    render(<App />);

    await exploreVancouver();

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

  });


  it("preserves environmental data attribution", async () => {

    render(<App />);

    await exploreVancouver();

    expect(
      screen.getByText(
        /Environmental data provided by Open-Meteo/
      )
    ).toBeInTheDocument();

  });


  it("displays data attribution before a community is explored", () => {

    render(<App />);

    expect(
      screen.getByRole("link", {
        name: "GeoNames",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", {
        name: "Open-Meteo",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", {
        name: "CAMS ENSEMBLE",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", {
        name: "CC BY 4.0",
      })
    ).toBeInTheDocument();

  });


  it("provides a link to the Open-Meteo data provider", async () => {

    render(<App />);

    await exploreVancouver();

    expect(
      screen.getByRole("link", {
        name: "Open-Meteo",
      })
    ).toHaveAttribute(
      "href",
      "https://open-meteo.com/"
    );

  });


  it("provides CAMS ENSEMBLE air quality attribution", async () => {

    render(<App />);

    await exploreVancouver();

    expect(
      screen.getByRole("link", {
        name: "CAMS ENSEMBLE",
      })
    ).toHaveAttribute(
      "href",
      "https://atmosphere.copernicus.eu/"
    );

  });


  it("provides GeoNames geographic data attribution", async () => {

    render(<App />);

    await exploreVancouver();

    expect(
      screen.getByRole("link", {
        name: "GeoNames",
      })
    ).toHaveAttribute(
      "href",
      "https://www.geonames.org/"
    );

  });


  it("provides the Creative Commons data licence link", async () => {

    render(<App />);

    await exploreVancouver();

    expect(
      screen.getByRole("link", {
        name: "CC BY 4.0",
      })
    ).toHaveAttribute(
      "href",
      "https://creativecommons.org/licenses/by/4.0/"
    );

  });


  it("discloses environmental and geographic data transformations", async () => {

    render(<App />);

    await exploreVancouver();

    expect(
      screen.getByText(
        "Data filtered, validated, aggregated and visualized by Community Compass."
      )
    ).toBeInTheDocument();

  });


  it("preserves the developer attribution link", async () => {

    render(<App />);

    await exploreVancouver();

    expect(
      screen.getByRole("link", {
        name: "Ashton Majachani",
      })
    ).toHaveAttribute(
      "href",
      "https://github.com/TonyTNP"
    );

  });

});


// ==========================================
// REQUEST LIFECYCLE AND CONCURRENCY
// ==========================================

describe("App request lifecycle", () => {

  it("displays loading state during snapshot retrieval", async () => {

    render(<App />);

    await searchAndSelect();

    const pending =
      createDeferred<Response>();

    fetchMock.mockReturnValueOnce(
      pending.promise
    );

    fireEvent.click(
      getExploreButton()
    );

    expect(
      screen.getByText(
        "Gathering environmental intelligence..."
      )
    ).toBeInTheDocument();

    expect(
      getSearchInput()
    ).toBeDisabled();

    expect(
      screen.getByRole("button", {
        name: "Exploring...",
      })
    ).toBeDisabled();

    expect(
      getClearButton()
    ).toBeEnabled();

    await act(async () => {

      pending.resolve(
        jsonResponse(vancouverSnapshot)
      );

    });

    expect(
      getSearchInput()
    ).toBeEnabled();

    expect(
      getExploreButton()
    ).toBeEnabled();

  });


  it("prevents duplicate active submissions", async () => {

    render(<App />);

    await searchAndSelect();

    const pending =
      createDeferred<Response>();

    fetchMock.mockReturnValueOnce(
      pending.promise
    );

    const form =
      getExploreButton().closest("form");

    if (!form) {

      throw new Error(
        "Search form was not found."
      );

    }

    act(() => {

      fireEvent.submit(form);

      fireEvent.submit(form);

    });

    expect(
      getSnapshotRequests()
    ).toHaveLength(1);

    await act(async () => {

      pending.resolve(
        jsonResponse(vancouverSnapshot)
      );

    });

  });


  it("ignores a snapshot response after Clear", async () => {

    render(<App />);

    await searchAndSelect();

    const pending =
      createDeferred<Response>();

    fetchMock.mockReturnValueOnce(
      pending.promise
    );

    fireEvent.click(
      getExploreButton()
    );

    fireEvent.click(
      getClearButton()
    );

    await act(async () => {

      pending.resolve(
        jsonResponse(vancouverSnapshot)
      );

    });

    expect(
      getSearchInput()
    ).toHaveValue("");

    expect(
      screen.queryByRole("heading", {
        name: "Vancouver, British Columbia",
      })
    ).not.toBeInTheDocument();

    expect(
      loadRecentSearches()
    ).toHaveLength(0);

  });


  it("ignores an obsolete error after Clear", async () => {

    render(<App />);

    await searchAndSelect();

    const pending =
      createDeferred<Response>();

    fetchMock.mockReturnValueOnce(
      pending.promise
    );

    fireEvent.click(
      getExploreButton()
    );

    fireEvent.click(
      getClearButton()
    );

    await act(async () => {

      pending.reject(
        new Error("Obsolete request failed")
      );

    });

    expect(
      screen.queryByRole("alert")
    ).not.toBeInTheDocument();

  });


  it("prevents an obsolete response from replacing a newer snapshot", async () => {

    render(<App />);

    await searchAndSelect();

    const first =
      createDeferred<Response>();

    fetchMock.mockReturnValueOnce(
      first.promise
    );

    fireEvent.click(
      getExploreButton()
    );

    fireEvent.click(
      getClearButton()
    );

    await searchAndSelect(
      "Victoria",
      [victoria]
    );

    mockSnapshot(victoriaSnapshot);

    await exploreSelected();

    await act(async () => {

      first.resolve(
        jsonResponse(vancouverSnapshot)
      );

    });

    expect(
      screen.getByRole("heading", {
        name: "Victoria, British Columbia",
      })
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("heading", {
        name: "Vancouver, British Columbia",
      })
    ).not.toBeInTheDocument();

    expect(
      loadRecentSearches().map(
        (search) => search.location.id
      )
    ).toEqual([victoria.id]);

  });


  it("does not let an obsolete request reset a newer loading state", async () => {

    render(<App />);

    await searchAndSelect();

    const first =
      createDeferred<Response>();

    const second =
      createDeferred<Response>();

    fetchMock.mockReturnValueOnce(
      first.promise
    );

    fireEvent.click(
      getExploreButton()
    );

    fireEvent.click(
      getClearButton()
    );

    await searchAndSelect(
      "Victoria",
      [victoria]
    );

    fetchMock.mockReturnValueOnce(
      second.promise
    );

    fireEvent.click(
      getExploreButton()
    );

    await act(async () => {

      first.resolve(
        jsonResponse(vancouverSnapshot)
      );

    });

    expect(
      screen.getByRole("button", {
        name: "Exploring...",
      })
    ).toBeDisabled();

    await act(async () => {

      second.resolve(
        jsonResponse(victoriaSnapshot)
      );

    });

    expect(
      getExploreButton()
    ).toBeEnabled();

  });

});


// ==========================================
// API FAILURE AND IDENTITY VALIDATION
// ==========================================

describe("App API failure handling", () => {

  it("handles a missing community response", async () => {

    render(<App />);

    await searchAndSelect();

    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { detail: "Location not found" },
        404
      )
    );

    await exploreSelected();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "We couldn't retrieve data for"
    );

    expect(
      loadRecentSearches()
    ).toHaveLength(0);

  });


  it.each([400, 422, 500, 502, 503, 504])(
    "handles unsuccessful HTTP status %i",
    async (status) => {

      render(<App />);

      await searchAndSelect();

      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          { detail: "Request failed" },
          status
        )
      );

      await exploreSelected();

      expect(
        screen.getByRole("alert")
      ).toHaveTextContent(
        "Unable to retrieve community data. Please try again."
      );

      expect(
        getExploreButton()
      ).toBeEnabled();

      expect(
        loadRecentSearches()
      ).toHaveLength(0);

    }
  );


  it("handles network failures", async () => {

    render(<App />);

    await searchAndSelect();

    fetchMock.mockRejectedValueOnce(
      new Error("Failed to fetch")
    );

    await exploreSelected();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "Failed to fetch"
    );

  });


  it("handles unexpected non-Error failures", async () => {

    render(<App />);

    await searchAndSelect();

    fetchMock.mockRejectedValueOnce(
      "Unexpected rejection"
    );

    await exploreSelected();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "An unexpected error occurred."
    );

  });


  it("rejects a snapshot with a mismatched geographic ID", async () => {

    render(<App />);

    await searchAndSelect();

    mockSnapshot(victoriaSnapshot);

    await exploreSelected();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "The returned community does not match your selection."
    );

    expect(
      loadRecentSearches()
    ).toHaveLength(0);

    expect(
      screen.queryByRole("heading", {
        name: "Victoria, British Columbia",
      })
    ).not.toBeInTheDocument();

  });


  it("rejects a snapshot without a geographic ID", async () => {

    render(<App />);

    await searchAndSelect();

    mockSnapshot({
      ...vancouverSnapshot,
      location: {
        ...vancouverSnapshot.location,
        id: null,
      },
    });

    await exploreSelected();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "The returned community does not match your selection."
    );

    expect(
      loadRecentSearches()
    ).toHaveLength(0);

  });


  it("recovers from a failed snapshot request", async () => {

    render(<App />);

    await searchAndSelect();

    fetchMock.mockResolvedValueOnce(
      jsonResponse({}, 503)
    );

    await exploreSelected();

    expect(
      screen.getByRole("alert")
    ).toBeInTheDocument();

    mockSnapshot();

    await exploreSelected();

    expect(
      screen.queryByRole("alert")
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Vancouver, British Columbia",
      })
    ).toBeInTheDocument();

  });

});


// ==========================================
// PARTIAL ENVIRONMENTAL SERVICE FAILURES
// ==========================================

describe("App graceful degradation", () => {

  it("preserves air quality when weather is unavailable", async () => {

    render(<App />);

    await exploreVancouver(
      weatherUnavailableSnapshot
    );

    expect(
      screen.getByText(
        "Weather data is temporarily unavailable."
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText("European AQI: 45")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Daily high temperature outlook",
      })
    ).toBeInTheDocument();

  });


  it("preserves weather when air quality is unavailable", async () => {

    render(<App />);

    await exploreVancouver(
      airQualityUnavailableSnapshot
    );

    expect(
      screen.getByText(
        /Air-quality data is temporarily unavailable/
      )
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "5.8°C",
      })
    ).toBeInTheDocument();

  });


  it("preserves current conditions when forecast is unavailable", async () => {

    render(<App />);

    await exploreVancouver(
      forecastUnavailableSnapshot
    );

    expect(
      screen.getByText(
        /The seven-day temperature forecast is temporarily unavailable/
      )
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "5.8°C",
      })
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("img", {
        name: /Line chart showing daily forecast temperatures/,
      })
    ).not.toBeInTheDocument();

  });


  it("renders a safe dashboard when all services are unavailable", async () => {

    render(<App />);

    await exploreVancouver(
      allServicesUnavailableSnapshot
    );

    expect(
      screen.getByText(
        "Weather data is temporarily unavailable."
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        /Air-quality data is temporarily unavailable/
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Environmental information is currently unavailable."
      )
    ).toBeInTheDocument();

  });


  it("does not render a chart for an empty forecast", async () => {

    render(<App />);

    await exploreVancouver({
      ...vancouverSnapshot,
      forecast: {
        status: "available",
        daily: [],
        error: null,
      },
    });

    expect(
      screen.queryByRole("img", {
        name: /Line chart showing daily forecast temperatures/,
      })
    ).not.toBeInTheDocument();

  });


  it("handles a null forecast safely", async () => {

    render(<App />);

    await exploreVancouver({
      ...vancouverSnapshot,
      forecast: null,
    });

    expect(
      screen.getByRole("heading", {
        name: "5.8°C",
      })
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("img", {
        name: /Line chart showing daily forecast temperatures/,
      })
    ).not.toBeInTheDocument();

  });

});


// ==========================================
// PERSISTENT RECENT SEARCH INTEGRATION
// ==========================================

describe("App recent search persistence", () => {

  it("records a successful community exploration", async () => {

    render(<App />);

    await exploreVancouver();

    expect(
      within(getHistory()).getByRole(
        "button",
        {
          name: /Explore Vancouver/,
        }
      )
    ).toBeInTheDocument();

    expect(
      loadRecentSearches()[0].location.id
    ).toBe(vancouver.id);

  });


  it("does not record community selection alone", async () => {

    render(<App />);

    await searchAndSelect();

    expect(
      loadRecentSearches()
    ).toHaveLength(0);

  });


  it("does not modify existing history after a failed exploration", async () => {

    seedHistory([victoria]);

    render(<App />);

    await searchAndSelect();

    fetchMock.mockResolvedValueOnce(
      jsonResponse({}, 500)
    );

    await exploreSelected();

    expect(
      loadRecentSearches().map(
        (search) => search.location.id
      )
    ).toEqual([victoria.id]);

  });


  it("restores persisted history on application mount", () => {

    seedHistory([vancouver, victoria]);

    render(<App />);

    expect(
      within(getHistory()).getByRole(
        "button",
        { name: /Explore Vancouver/ }
      )
    ).toBeInTheDocument();

    expect(
      within(getHistory()).getByRole(
        "button",
        { name: /Explore Victoria/ }
      )
    ).toBeInTheDocument();

  });


  it("automatically explores a selected recent community", async () => {

    seedHistory([victoria]);

    render(<App />);

    mockSnapshot(victoriaSnapshot);

    await act(async () => {

      fireEvent.click(
        within(getHistory()).getByRole(
          "button",
          { name: /Explore Victoria/ }
        )
      );

    });

    expect(
      getSearchInput()
    ).toHaveValue(
      "Victoria, British Columbia"
    );

    expect(
      getSnapshotRequests()[0]
        .searchParams.get("location_id")
    ).toBe(String(victoria.id));

    expect(
      getSuggestionRequests()
    ).toHaveLength(0);

  });


  it("moves a revisited community to the top without duplication", async () => {

    seedHistory([vancouver, victoria]);

    render(<App />);

    mockSnapshot(victoriaSnapshot);

    await act(async () => {

      fireEvent.click(
        within(getHistory()).getByRole(
          "button",
          { name: /Explore Victoria/ }
        )
      );

    });

    expect(
      loadRecentSearches().map(
        (search) => search.location.id
      )
    ).toEqual([
      victoria.id,
      vancouver.id,
    ]);

  });


  it("removes an individual community from history", () => {

    seedHistory([vancouver, victoria]);

    render(<App />);

    fireEvent.click(
      within(getHistory()).getByRole(
        "button",
        { name: /Remove Vancouver/ }
      )
    );

    expect(
      loadRecentSearches().map(
        (search) => search.location.id
      )
    ).toEqual([victoria.id]);

  });


  it("clears all recent searches and persistent storage", () => {

    seedHistory([vancouver, victoria]);

    render(<App />);

    fireEvent.click(
      within(getHistory()).getByRole(
        "button",
        { name: "Clear history" }
      )
    );

    expect(
      screen.queryByRole("region", {
        name: "Recently explored communities",
      })
    ).not.toBeInTheDocument();

    expect(
      window.localStorage.getItem(
        RECENT_SEARCH_STORAGE_KEY
      )
    ).toBeNull();

  });


  it("preserves history when the dashboard is cleared", async () => {

    render(<App />);

    await exploreVancouver();

    fireEvent.click(
      getClearButton()
    );

    expect(
      getSearchInput()
    ).toHaveValue("");

    expect(
      screen.getByRole("heading", {
        name: "Explore environmental intelligence",
      })
    ).toBeInTheDocument();

    expect(
      loadRecentSearches()[0].location.id
    ).toBe(vancouver.id);

  });


  it("restores successful searches after application remount", async () => {

    const first = render(<App />);

    await exploreVancouver();

    first.unmount();

    render(<App />);

    expect(
      within(getHistory()).getByRole(
        "button",
        { name: /Explore Vancouver/ }
      )
    ).toBeInTheDocument();

  });


  it("recovers from corrupted persistent history", () => {

    window.localStorage.setItem(
      RECENT_SEARCH_STORAGE_KEY,
      "INVALID_JSON_DATA"
    );

    render(<App />);

    expect(
      screen.getByRole("heading", {
        name: "Explore environmental intelligence",
      })
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("region", {
        name: "Recently explored communities",
      })
    ).not.toBeInTheDocument();

  });


  it("disables history controls during snapshot retrieval", async () => {

    seedHistory([victoria]);

    render(<App />);

    await searchAndSelect();

    const pending =
      createDeferred<Response>();

    fetchMock.mockReturnValueOnce(
      pending.promise
    );

    fireEvent.click(
      getExploreButton()
    );

    const historyButtons =
      within(getHistory()).getAllByRole(
        "button"
      );

    for (const button of historyButtons) {

      expect(button).toBeDisabled();

    }

    await act(async () => {

      pending.resolve(
        jsonResponse(vancouverSnapshot)
      );

    });

  });

});


// ==========================================
// SELECTION SYNCHRONIZATION REGRESSION
// ==========================================

describe("App selection synchronization", () => {

  it("does not repeat autocomplete requests after selecting a recent community", async () => {

    seedHistory([victoria]);

    render(<App />);

    mockSnapshot(victoriaSnapshot);

    await act(async () => {

      fireEvent.click(
        within(getHistory()).getByRole(
          "button",
          { name: /Explore Victoria/ }
        )
      );

    });

    mockSuggestions(
      "Victoria, British Columbia",
      [victoria]
    );

    fireEvent.focus(
      getSearchInput()
    );

    await advanceTime(1000);

    expect(
      getSuggestionRequests()
    ).toHaveLength(0);

  });

});


// ==========================================
// CROSS-ENTRY-POINT CONCURRENCY REGRESSION
// ==========================================

describe("App cross-entry-point concurrency", () => {

  function getVictoriaHistoryButton() {

    return within(getHistory()).getByRole(
      "button",
      {
        name: /^Explore Victoria,/,
      }
    );

  }


  it("blocks recent selection during a synchronous Explore submission", async () => {

    seedHistory([victoria]);

    render(<App />);

    await searchAndSelect();

    const pending =
      createDeferred<Response>();

    fetchMock.mockReturnValueOnce(
      pending.promise
    );

    const form =
      getExploreButton().closest("form");

    if (!form) {
      throw new Error("Search form was not found.");
    }

    const recentButton =
      getVictoriaHistoryButton();

    const originalInput =
      (getSearchInput() as HTMLInputElement).value;

    act(() => {

      fireEvent.submit(form);

      fireEvent.click(recentButton);

    });

    expect(
      getSnapshotRequests()
    ).toHaveLength(1);

    expect(
      getSearchInput()
    ).toHaveValue(originalInput);

    await act(async () => {

      pending.resolve(
        jsonResponse(vancouverSnapshot)
      );

    });

    expect(
      screen.getByRole("heading", {
        name: "Vancouver, British Columbia",
      })
    ).toBeInTheDocument();

  });


  it("blocks duplicate synchronous recent community selections", async () => {

    seedHistory([victoria]);

    render(<App />);

    const pending =
      createDeferred<Response>();

    fetchMock.mockReturnValueOnce(
      pending.promise
    );

    const recentButton =
      getVictoriaHistoryButton();

    act(() => {

      fireEvent.click(recentButton);

      fireEvent.click(recentButton);

    });

    expect(
      getSnapshotRequests()
    ).toHaveLength(1);

    await act(async () => {

      pending.reject(
        new Error("Controlled test request failure")
      );

    });

    expect(
      getVictoriaHistoryButton()
    ).toBeEnabled();

  });


  it("blocks form submission during a synchronous recent selection", async () => {

    seedHistory([victoria]);

    render(<App />);

    await searchAndSelect();

    const pending =
      createDeferred<Response>();

    fetchMock.mockReturnValueOnce(
      pending.promise
    );

    const form =
      getExploreButton().closest("form");

    if (!form) {
      throw new Error("Search form was not found.");
    }

    const recentButton =
      getVictoriaHistoryButton();

    act(() => {

      fireEvent.click(recentButton);

      fireEvent.submit(form);

    });

    expect(
      getSnapshotRequests()
    ).toHaveLength(1);

    await act(async () => {

      pending.reject(
        new Error("Controlled test request failure")
      );

    });

    expect(
      getExploreButton()
    ).toBeEnabled();

  });


  it("allows another recent selection after the request lock is released", async () => {

    seedHistory([victoria]);

    render(<App />);

    const firstRequest =
      createDeferred<Response>();

    fetchMock.mockReturnValueOnce(
      firstRequest.promise
    );

    fireEvent.click(
      getVictoriaHistoryButton()
    );

    expect(
      getSnapshotRequests()
    ).toHaveLength(1);

    await act(async () => {

      firstRequest.reject(
        new Error("First request failed")
      );

    });

    expect(
      getVictoriaHistoryButton()
    ).toBeEnabled();

    const secondRequest =
      createDeferred<Response>();

    fetchMock.mockReturnValueOnce(
      secondRequest.promise
    );

    fireEvent.click(
      getVictoriaHistoryButton()
    );

    expect(
      getSnapshotRequests()
    ).toHaveLength(2);

    await act(async () => {

      secondRequest.reject(
        new Error("Second request failed")
      );

    });

    expect(
      getVictoriaHistoryButton()
    ).toBeEnabled();

  });

});
