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

import { useState } from "react";

import LocationAutocomplete from
  "../../components/LocationAutocomplete";

import { searchLocations } from
  "../../services/locationService";

import type {
  LocationSuggestion,
  LocationSearchResponse,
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


// ==========================================
// MOCK LOCATION API SERVICE
// ==========================================

vi.mock("../../services/locationService", () => ({
  searchLocations: vi.fn(),
}));

const searchMock = vi.mocked(searchLocations);


// ==========================================
// TEST ENVIRONMENT
// ==========================================

const originalScrollIntoView =
  Object.getOwnPropertyDescriptor(
    Element.prototype,
    "scrollIntoView"
  );

beforeEach(() => {

  vi.useFakeTimers();

  searchMock.mockReset();

  Object.defineProperty(
    Element.prototype,
    "scrollIntoView",
    {
      configurable: true,
      writable: true,
      value: vi.fn(),
    }
  );

});

afterEach(() => {

  cleanup();

  vi.clearAllTimers();

  vi.useRealTimers();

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

function createResponse(
  query: string,
  results: LocationSuggestion[],
  strategy: SearchStrategy = "primary"
): LocationSearchResponse {

  return {
    query,
    count: results.length,
    results,
    strategy,
  };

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


async function advanceTime(milliseconds = 300) {

  await act(async () => {

    await vi.advanceTimersByTimeAsync(
      milliseconds
    );

  });

}


function renderAutocomplete(
  initialValue = "",
  disabled = false
) {
  const onChange = vi.fn();
  const onSelect = vi.fn();

  function TestWrapper({
    isDisabled,
  }: {
    isDisabled: boolean;
  }) {
    const [value, setValue] =
      useState(initialValue);

    const [selectedLocation, setSelectedLocation] =
      useState<LocationSuggestion | null>(null);

    return (
      <div>
        <LocationAutocomplete
          value={value}
          selectedLocation={selectedLocation}
          disabled={isDisabled}
          onChange={(nextValue) => {
            setValue(nextValue);
            setSelectedLocation(null);
            onChange(nextValue);
          }}
          onSelect={(location) => {
            setSelectedLocation(location);
            onSelect(location);
          }}
        />

        <button type="button">
          Outside control
        </button>
      </div>
    );
  }

  const result = render(
    <TestWrapper isDisabled={disabled} />
  );

  // Retrieve the actual rendered input element.
  const input = screen.getByRole("combobox", {
    name: "Search Canadian communities",
  }) as HTMLInputElement;

  return {
    ...result,

    input,

    onChange,

    onSelect,

    setDisabled: (nextDisabled: boolean) => {
      result.rerender(
        <TestWrapper isDisabled={nextDisabled} />
      );
    },
  };
}
function enterQuery(
  input: HTMLElement,
  query: string
) {

  fireEvent.focus(input);

  fireEvent.change(input, {
    target: {
      value: query,
    },
  });

}


async function showSuggestions(
  input: HTMLElement,
  query: string,
  results: LocationSuggestion[],
  strategy: SearchStrategy = "primary"
) {

  searchMock.mockResolvedValueOnce(
    createResponse(query, results, strategy)
  );

  enterQuery(input, query);

  await advanceTime();

}


// ==========================================
// INITIAL RENDERING AND ACCESSIBILITY
// ==========================================

describe("LocationAutocomplete rendering", () => {

  it("renders an accessible combobox", () => {

    const { input } = renderAutocomplete();

    expect(input).toBeInTheDocument();

    expect(input).toHaveAccessibleName(
      "Search Canadian communities"
    );

  });


  it("starts with an empty input", () => {

    const { input } = renderAutocomplete();

    expect(input).toHaveValue("");

  });


  it("displays the supplied initial value", () => {

    const { input } =
      renderAutocomplete("Victoria");

    expect(input).toHaveValue("Victoria");

  });


  it("starts with the dropdown collapsed", () => {

    const { input } = renderAutocomplete();

    expect(input).toHaveAttribute(
      "aria-expanded",
      "false"
    );

    expect(
      screen.queryByRole("listbox")
    ).not.toBeInTheDocument();

  });


  it("provides the expected input attributes", () => {

    const { input } = renderAutocomplete();

    expect(input).toHaveAttribute(
      "aria-autocomplete",
      "list"
    );

    expect(input).toHaveAttribute(
      "autocomplete",
      "off"
    );

    expect(input).toHaveAttribute(
      "maxlength",
      "100"
    );

  });

});


// ==========================================
// INPUT VALIDATION
// ==========================================

describe("LocationAutocomplete validation", () => {

  it.each([
    "",
    "V",
    " ",
    "  V  ",
    "   ",
  ])(
    "does not search for insufficient input: %j",
    async (query) => {

      const { input } = renderAutocomplete();

      enterQuery(input, query);

      await advanceTime(1000);

      expect(searchMock).not.toHaveBeenCalled();

    }
  );


  it("accepts exactly two characters", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Vi",
      [victoria]
    );

    expect(searchMock).toHaveBeenCalledTimes(1);

    expect(searchMock).toHaveBeenCalledWith(
      "Vi",
      10,
      expect.any(AbortSignal)
    );

  });


  it("trims surrounding whitespace before searching", async () => {

    const { input } = renderAutocomplete();

    searchMock.mockResolvedValueOnce(
      createResponse("Victoria", [victoria])
    );

    enterQuery(input, "  Victoria  ");

    await advanceTime();

    expect(searchMock).toHaveBeenCalledWith(
      "Victoria",
      10,
      expect.any(AbortSignal)
    );

  });


  it("communicates input changes to the parent", () => {

    const { input, onChange } =
      renderAutocomplete();

    enterQuery(input, "Victoria");

    expect(onChange).toHaveBeenCalledWith(
      "Victoria"
    );

    expect(input).toHaveValue("Victoria");

  });

});


// ==========================================
// DEBOUNCE BEHAVIOUR
// ==========================================

describe("LocationAutocomplete debounce", () => {

  it("does not search before 300 milliseconds", async () => {

    const { input } = renderAutocomplete();

    enterQuery(input, "Victoria");

    await advanceTime(299);

    expect(searchMock).not.toHaveBeenCalled();

  });


  it("initiates a request at the debounce boundary", async () => {

    const { input } = renderAutocomplete();

    searchMock.mockResolvedValueOnce(
      createResponse("Victoria", [victoria])
    );

    enterQuery(input, "Victoria");

    await advanceTime(299);

    expect(searchMock).not.toHaveBeenCalled();

    await advanceTime(1);

    expect(searchMock).toHaveBeenCalledTimes(1);

  });


  it("resets the timer when the query changes", async () => {

    const { input } = renderAutocomplete();

    searchMock.mockResolvedValueOnce(
      createResponse("Vancouver", [vancouver])
    );

    enterQuery(input, "Van");

    await advanceTime(200);

    enterQuery(input, "Vancouver");

    await advanceTime(299);

    expect(searchMock).not.toHaveBeenCalled();

    await advanceTime(1);

    expect(searchMock).toHaveBeenCalledTimes(1);

    expect(searchMock).toHaveBeenCalledWith(
      "Vancouver",
      10,
      expect.any(AbortSignal)
    );

  });


  it("cancels a pending timer when the input is cleared", async () => {

    const { input } = renderAutocomplete();

    enterQuery(input, "Victoria");

    await advanceTime(150);

    enterQuery(input, "");

    await advanceTime(1000);

    expect(searchMock).not.toHaveBeenCalled();

  });


  it("does not repeatedly search an unchanged query", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    await advanceTime(2000);

    expect(searchMock).toHaveBeenCalledTimes(1);

  });

});


// ==========================================
// PRIMARY AND FUZZY SEARCH RESULTS
// ==========================================

describe("LocationAutocomplete search results", () => {

  it("renders successful primary search results", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Vancouver",
      [vancouver]
    );

    expect(
      screen.getByText("Matching communities")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("option")
    ).toHaveTextContent("Vancouver");

  });


  it("renders multiple search suggestions", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Richmond",
      [richmondBC, richmondQC]
    );

    expect(
      screen.getAllByRole("option")
    ).toHaveLength(2);

    expect(
      screen.getByText("2 communities found")
    ).toBeInTheDocument();

  });


  it("uses singular wording for one result", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    expect(
      screen.getByText("1 community found")
    ).toBeInTheDocument();

  });


  it("renders fuzzy search suggestions", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Vancuver",
      [fuzzyVancouver],
      "fuzzy"
    );

    expect(
      screen.getByText("Did you mean?")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("option")
    ).toHaveTextContent("Vancouver");

  });


  it("explains why fuzzy suggestions are displayed", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Vancuver",
      [fuzzyVancouver],
      "fuzzy"
    );

    expect(
      screen.getByText(
        /We found communities with similar names/
      )
    ).toBeInTheDocument();

  });


  it("associates the combobox with its listbox", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    const listbox = screen.getByRole(
      "listbox",
      {
        name: "Suggested communities",
      }
    );

    expect(input).toHaveAttribute(
      "aria-expanded",
      "true"
    );

    expect(input).toHaveAttribute(
      "aria-controls",
      listbox.id
    );

  });

});


// ==========================================
// GEOGRAPHIC DISAMBIGUATION
// ==========================================

describe("LocationAutocomplete geographic identity", () => {

  it("distinguishes identical names in different provinces", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Richmond",
      [richmondBC, richmondQC]
    );

    const options =
      screen.getAllByRole("option");

    expect(options[0]).toHaveTextContent(
      "British Columbia"
    );

    expect(options[1]).toHaveTextContent(
      "Quebec"
    );

  });


  it("displays geographic IDs for identical display labels", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Richmond",
      [richmondPEI1, richmondPEI2]
    );

    expect(
      screen.getByText(
        `Location ID: ${richmondPEI1.id}`
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        `Location ID: ${richmondPEI2.id}`
      )
    ).toBeInTheDocument();

  });


  it("displays feature types for ambiguous communities", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Richmond",
      [richmondPEI1, richmondPEI2]
    );

    expect(
      screen.getByText("Populated place")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Populated locality")
    ).toBeInTheDocument();

  });


  it("displays coordinates for ambiguous communities", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Richmond",
      [richmondPEI1, richmondPEI2]
    );

    expect(
      screen.getByText(
        "46.51684° N, 63.98203° W"
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "46.50014° N, 63.98203° W"
      )
    ).toBeInTheDocument();

  });


  it("omits additional metadata for unambiguous communities", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    expect(
      screen.queryByText(
        `Location ID: ${victoria.id}`
      )
    ).not.toBeInTheDocument();

  });

});


// ==========================================
// LOADING, EMPTY AND ERROR STATES
// ==========================================

describe("LocationAutocomplete request states", () => {

  it("displays a loading message while searching", async () => {

    const { input } = renderAutocomplete();

    const pending =
      createDeferred<LocationSearchResponse>();

    searchMock.mockReturnValueOnce(
      pending.promise
    );

    enterQuery(input, "Victoria");

    await advanceTime();

    expect(
      screen.getByText(
        "Searching Canadian communities..."
      )
    ).toBeInTheDocument();

    await act(async () => {

      pending.resolve(
        createResponse("Victoria", [victoria])
      );

    });

    expect(
      screen.queryByText(
        "Searching Canadian communities..."
      )
    ).not.toBeInTheDocument();

  });


  it("displays an empty result message", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "zzzzzz",
      [],
      "none"
    );

    expect(
      screen.getByText(
        /No matching communities found/
      )
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("option")
    ).not.toBeInTheDocument();

  });


  it("displays service errors to the user", async () => {

    const { input } = renderAutocomplete();

    searchMock.mockRejectedValueOnce(
      new Error(
        "Location search timed out. Please try again."
      )
    );

    enterQuery(input, "Victoria");

    await advanceTime();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "Location search timed out. Please try again."
    );

  });


  it("handles non-Error rejection values", async () => {

    const { input } = renderAutocomplete();

    searchMock.mockRejectedValueOnce(
      "Unexpected rejection"
    );

    enterQuery(input, "Victoria");

    await advanceTime();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "Unable to retrieve suggestions."
    );

  });


  it("recovers from an error on a subsequent search", async () => {

    const { input } = renderAutocomplete();

    searchMock.mockRejectedValueOnce(
      new Error("Network unavailable")
    );

    enterQuery(input, "Victoria");

    await advanceTime();

    expect(
      screen.getByRole("alert")
    ).toBeInTheDocument();

    await showSuggestions(
      input,
      "Vancouver",
      [vancouver]
    );

    expect(
      screen.queryByRole("alert")
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("option")
    ).toHaveTextContent("Vancouver");

  });

});


// ==========================================
// MOUSE SELECTION
// ==========================================

describe("LocationAutocomplete selection", () => {

  it("returns the complete selected location", async () => {

    const { input, onSelect } =
      renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    fireEvent.click(
      screen.getByRole("option")
    );

    expect(onSelect).toHaveBeenCalledTimes(1);

    expect(onSelect).toHaveBeenCalledWith(
      victoria
    );

  });


  it("updates the input with the selected location label", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    fireEvent.click(
      screen.getByRole("option")
    );

    expect(input).toHaveValue(
      "Victoria, British Columbia"
    );

  });


  it("closes the dropdown after selection", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    fireEvent.click(
      screen.getByRole("option")
    );

    expect(
      screen.queryByRole("listbox")
    ).not.toBeInTheDocument();

    expect(input).toHaveAttribute(
      "aria-expanded",
      "false"
    );

  });


  it("preserves fuzzy metadata when selecting a suggestion", async () => {

    const { input, onSelect } =
      renderAutocomplete();

    await showSuggestions(
      input,
      "Vancuver",
      [fuzzyVancouver],
      "fuzzy"
    );

    fireEvent.click(
      screen.getByRole("option")
    );

    expect(onSelect).toHaveBeenCalledWith(
      fuzzyVancouver
    );

  });


  it("selects the correct ID for identical community labels", async () => {

    const { input, onSelect } =
      renderAutocomplete();

    await showSuggestions(
      input,
      "Richmond",
      [richmondPEI1, richmondPEI2]
    );

    const options =
      screen.getAllByRole("option");

    fireEvent.click(options[1]);

    expect(onSelect).toHaveBeenCalledWith(
      richmondPEI2
    );

    expect(onSelect).not.toHaveBeenCalledWith(
      richmondPEI1
    );

  });


  it("does not search again when a selected input receives focus", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    fireEvent.click(
      screen.getByRole("option")
    );

    fireEvent.focus(input);

    await advanceTime(1000);

    expect(searchMock).toHaveBeenCalledTimes(1);

  });


  it("allows a new search after editing a selected location", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    fireEvent.click(
      screen.getByRole("option")
    );

    await showSuggestions(
      input,
      "Vancouver",
      [vancouver]
    );

    expect(searchMock).toHaveBeenCalledTimes(2);

    expect(
      screen.getByRole("option")
    ).toHaveTextContent("Vancouver");

  });

});


// ==========================================
// KEYBOARD NAVIGATION
// ==========================================

describe("LocationAutocomplete keyboard navigation", () => {

  it("activates the first option with ArrowDown", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Richmond",
      [richmondBC, richmondQC]
    );

    fireEvent.keyDown(input, {
      key: "ArrowDown",
    });

    const options =
      screen.getAllByRole("option");

    expect(options[0]).toHaveAttribute(
      "aria-selected",
      "true"
    );

    expect(input).toHaveAttribute(
      "aria-activedescendant",
      options[0].id
    );

  });


  it("moves to the next option with ArrowDown", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Richmond",
      [richmondBC, richmondQC]
    );

    fireEvent.keyDown(input, {
      key: "ArrowDown",
    });

    fireEvent.keyDown(input, {
      key: "ArrowDown",
    });

    expect(
      screen.getAllByRole("option")[1]
    ).toHaveAttribute(
      "aria-selected",
      "true"
    );

  });


  it("wraps from the last option to the first", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Richmond",
      [richmondBC, richmondQC]
    );

    for (let index = 0; index < 3; index++) {

      fireEvent.keyDown(input, {
        key: "ArrowDown",
      });

    }

    expect(
      screen.getAllByRole("option")[0]
    ).toHaveAttribute(
      "aria-selected",
      "true"
    );

  });


  it("activates the last option with ArrowUp", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Richmond",
      [richmondBC, richmondQC]
    );

    fireEvent.keyDown(input, {
      key: "ArrowUp",
    });

    expect(
      screen.getAllByRole("option")[1]
    ).toHaveAttribute(
      "aria-selected",
      "true"
    );

  });


  it("moves to the previous option with ArrowUp", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Richmond",
      [richmondBC, richmondQC]
    );

    fireEvent.keyDown(input, {
      key: "ArrowUp",
    });

    fireEvent.keyDown(input, {
      key: "ArrowUp",
    });

    expect(
      screen.getAllByRole("option")[0]
    ).toHaveAttribute(
      "aria-selected",
      "true"
    );

  });


  it("selects the active community with Enter", async () => {

    const { input, onSelect } =
      renderAutocomplete();

    await showSuggestions(
      input,
      "Richmond",
      [richmondBC, richmondQC]
    );

    fireEvent.keyDown(input, {
      key: "ArrowUp",
    });

    fireEvent.keyDown(input, {
      key: "Enter",
    });

    expect(onSelect).toHaveBeenCalledWith(
      richmondQC
    );

  });


  it("does not select a community when no option is active", async () => {

    const { input, onSelect } =
      renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    fireEvent.keyDown(input, {
      key: "Enter",
    });

    expect(onSelect).not.toHaveBeenCalled();

  });


  it("closes the dropdown with Escape", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    fireEvent.keyDown(input, {
      key: "Escape",
    });

    expect(
      screen.queryByRole("listbox")
    ).not.toBeInTheDocument();

    expect(input).toHaveAttribute(
      "aria-expanded",
      "false"
    );

  });


  it("activates an option on mouse hover", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Richmond",
      [richmondBC, richmondQC]
    );

    const options =
      screen.getAllByRole("option");

    fireEvent.mouseEnter(options[1]);

    expect(options[1]).toHaveAttribute(
      "aria-selected",
      "true"
    );

  });


  it("ignores navigation when no suggestions exist", () => {

    const { input, onSelect } =
      renderAutocomplete();

    fireEvent.keyDown(input, {
      key: "ArrowDown",
    });

    fireEvent.keyDown(input, {
      key: "Enter",
    });

    expect(onSelect).not.toHaveBeenCalled();

  });

});


// ==========================================
// CANCELLATION AND RACE CONDITIONS
// ==========================================

describe("LocationAutocomplete cancellation", () => {

  it("aborts an active request when the query changes", async () => {

    const { input } = renderAutocomplete();

    const pending =
      createDeferred<LocationSearchResponse>();

    searchMock.mockReturnValueOnce(
      pending.promise
    );

    enterQuery(input, "Vancouver");

    await advanceTime();

    const signal = searchMock.mock.calls[0][2];

    expect(signal?.aborted).toBe(false);

    enterQuery(input, "Victoria");

    expect(signal?.aborted).toBe(true);

    await act(async () => {

      pending.resolve(
        createResponse("Vancouver", [vancouver])
      );

    });

  });


  it("ignores a stale response arriving after a newer response", async () => {

    const { input } = renderAutocomplete();

    const first =
      createDeferred<LocationSearchResponse>();

    const second =
      createDeferred<LocationSearchResponse>();

    searchMock
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    enterQuery(input, "Vancouver");

    await advanceTime();

    enterQuery(input, "Victoria");

    await advanceTime();

    await act(async () => {

      second.resolve(
        createResponse("Victoria", [victoria])
      );

    });

    expect(
      screen.getByRole("option")
    ).toHaveTextContent("Victoria");

    await act(async () => {

      first.resolve(
        createResponse("Vancouver", [vancouver])
      );

    });

    expect(
      screen.getByRole("option")
    ).toHaveTextContent("Victoria");

    expect(
      screen.queryByText("Vancouver")
    ).not.toBeInTheDocument();

  });


  it("ignores errors from obsolete requests", async () => {

    const { input } = renderAutocomplete();

    const first =
      createDeferred<LocationSearchResponse>();

    searchMock
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(
        createResponse("Victoria", [victoria])
      );

    enterQuery(input, "Vancouver");

    await advanceTime();

    enterQuery(input, "Victoria");

    await advanceTime();

    await act(async () => {

      first.reject(
        new Error("Obsolete request failed")
      );

    });

    expect(
      screen.queryByRole("alert")
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("option")
    ).toHaveTextContent("Victoria");

  });


  it("aborts an active request when Escape is pressed", async () => {

    const { input } = renderAutocomplete();

    const pending =
      createDeferred<LocationSearchResponse>();

    searchMock.mockReturnValueOnce(
      pending.promise
    );

    enterQuery(input, "Victoria");

    await advanceTime();

    const signal = searchMock.mock.calls[0][2];

    fireEvent.keyDown(input, {
      key: "Escape",
    });

    expect(signal?.aborted).toBe(true);

    await act(async () => {

      pending.reject(
        new DOMException(
          "Request cancelled",
          "AbortError"
        )
      );

    });

    expect(
      screen.queryByRole("alert")
    ).not.toBeInTheDocument();

  });


  it("aborts an active request when the component unmounts", async () => {

    const { input, unmount } =
      renderAutocomplete();

    const pending =
      createDeferred<LocationSearchResponse>();

    searchMock.mockReturnValueOnce(
      pending.promise
    );

    enterQuery(input, "Victoria");

    await advanceTime();

    const signal = searchMock.mock.calls[0][2];

    unmount();

    expect(signal?.aborted).toBe(true);

    await act(async () => {

      pending.resolve(
        createResponse("Victoria", [victoria])
      );

    });

  });


  it("clears a pending debounce timer on unmount", async () => {

    const { input, unmount } =
      renderAutocomplete();

    enterQuery(input, "Victoria");

    unmount();

    await advanceTime(1000);

    expect(searchMock).not.toHaveBeenCalled();

  });

});


// ==========================================
// DROPDOWN DISMISSAL
// ==========================================

describe("LocationAutocomplete dismissal", () => {

  it("closes suggestions when clicking outside", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    fireEvent.pointerDown(
      screen.getByRole("button", {
        name: "Outside control",
      })
    );

    expect(
      screen.queryByRole("listbox")
    ).not.toBeInTheDocument();

  });


  it("keeps suggestions open when clicking inside", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    fireEvent.pointerDown(input);

    expect(
      screen.getByRole("listbox")
    ).toBeInTheDocument();

  });


  it("closes suggestions when focus leaves the component", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    fireEvent.blur(input, {
      relatedTarget: screen.getByRole(
        "button",
        {
          name: "Outside control",
        }
      ),
    });

    expect(
      screen.queryByRole("listbox")
    ).not.toBeInTheDocument();

  });


  it("prevents mouse selection from causing premature blur", async () => {

    const { input } = renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    const listbox = screen.getByRole("listbox");

    const option = within(listbox).getByRole(
      "option"
    );

    const event = new MouseEvent(
      "mousedown",
      {
        bubbles: true,
        cancelable: true,
      }
    );

    fireEvent(option, event);

    expect(event.defaultPrevented).toBe(true);

  });

  it("keeps suggestions open when focus moves within the component", async () => {

  const { input } = renderAutocomplete();

  await showSuggestions(
    input,
    "Victoria",
    [victoria]
  );

  // Confirm that suggestions are visible
  // before simulating the focus transition.
  const listbox = screen.getByRole("listbox");

  expect(listbox).toBeInTheDocument();

  expect(input).toHaveAttribute(
    "aria-expanded",
    "true"
  );

  const option = within(listbox).getByRole(
    "option"
  );

  // Simulate a focus transition to an element
  // contained within the autocomplete component.
  fireEvent.blur(input, {
    relatedTarget: option,
  });

  // Internal focus transitions must not
  // dismiss the available suggestions.
  expect(
    screen.getByRole("listbox")
  ).toBeInTheDocument();

  expect(input).toHaveAttribute(
    "aria-expanded",
    "true"
  );

  expect(option).toBeInTheDocument();

  // No additional API request is necessary.
  expect(searchMock).toHaveBeenCalledTimes(1);

});

});


// ==========================================
// DISABLED STATES
// ==========================================

describe("LocationAutocomplete disabled state", () => {

  it("disables the input when requested", () => {

    const { input } =
      renderAutocomplete("", true);

    expect(input).toBeDisabled();

  });


  it("does not search while disabled", async () => {

    const { input } =
      renderAutocomplete("Victoria", true);

    fireEvent.focus(input);

    await advanceTime(1000);

    expect(searchMock).not.toHaveBeenCalled();

  });


  it("hides suggestions when disabled changes to true", async () => {

    const { input, setDisabled } =
      renderAutocomplete();

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    setDisabled(true);

    expect(input).toBeDisabled();

    expect(
      screen.queryByRole("listbox")
    ).not.toBeInTheDocument();

  });


  it("aborts active requests when disabled", async () => {

    const { input, setDisabled } =
      renderAutocomplete();

    const pending =
      createDeferred<LocationSearchResponse>();

    searchMock.mockReturnValueOnce(
      pending.promise
    );

    enterQuery(input, "Victoria");

    await advanceTime();

    const signal = searchMock.mock.calls[0][2];

    setDisabled(true);

    expect(signal?.aborted).toBe(true);

    await act(async () => {

      pending.resolve(
        createResponse("Victoria", [victoria])
      );

    });

    expect(
      screen.queryByRole("option")
    ).not.toBeInTheDocument();

  });


  it("supports searching after being reenabled", async () => {

    const { input, setDisabled } =
      renderAutocomplete("", true);

    setDisabled(false);

    await showSuggestions(
      input,
      "Victoria",
      [victoria]
    );

    expect(input).toBeEnabled();

    expect(
      screen.getByRole("option")
    ).toHaveTextContent("Victoria");

  });

});
