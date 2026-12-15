import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  act,
  renderHook,
} from "@testing-library/react";

import { StrictMode } from "react";

import {
  useRecentSearches,
} from "../../hooks/useRecentSearches";

import {
  loadRecentSearches,
  saveRecentSearches,
  RECENT_SEARCH_STORAGE_KEY,
  MAX_RECENT_SEARCHES,
} from "../../services/recentSearchStorage";

import type {
  RecentSearch,
} from "../../types/recentSearch";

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
  calgary,
  allCommunities,
} from "../fixtures/locations";


// ==========================================
// SHARED TEST HELPERS
// ==========================================

function createSearch(
  location: LocationSuggestion,
  searchedAt = "2026-12-01T12:00:00.000Z"
): RecentSearch {

  return {
    location: { ...location },
    searchedAt,
  };

}


// ==========================================
// HOOK INITIALIZATION
// ==========================================

describe("useRecentSearches initialization", () => {

  it("initializes with empty history when storage is empty", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    expect(
      result.current.recentSearches
    ).toEqual([]);

  });


  it("loads previously persisted search history", () => {

    const history = [
      createSearch(vancouver),
      createSearch(victoria),
    ];

    saveRecentSearches(history);

    const { result } = renderHook(
      () => useRecentSearches()
    );

    expect(
      result.current.recentSearches
    ).toEqual(history);

  });


  it("initializes with normalized search history", () => {

    localStorage.setItem(
      RECENT_SEARCH_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        searches: [
          createSearch(
            vancouver,
            "2026-12-01T10:00:00.000Z"
          ),
          createSearch(
            victoria,
            "2026-12-01T12:00:00.000Z"
          ),
          createSearch(
            vancouver,
            "2026-12-01T11:00:00.000Z"
          ),
        ],
      })
    );

    const { result } = renderHook(
      () => useRecentSearches()
    );

    expect(
      result.current.recentSearches.map(
        (search) => search.location.id
      )
    ).toEqual([
      victoria.id,
      vancouver.id,
    ]);

  });


  it("recovers from corrupted persisted history", () => {

    localStorage.setItem(
      RECENT_SEARCH_STORAGE_KEY,
      "INVALID_JSON_DATA"
    );

    const { result } = renderHook(
      () => useRecentSearches()
    );

    expect(
      result.current.recentSearches
    ).toEqual([]);

    expect(
      localStorage.getItem(
        RECENT_SEARCH_STORAGE_KEY
      )
    ).toBeNull();

  });

});


// ==========================================
// RECORDING SEARCHES
// ==========================================

describe("useRecentSearches recordSearch", () => {

  it("adds a newly explored community to state", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

    });

    expect(
      result.current.recentSearches
    ).toHaveLength(1);

    expect(
      result.current.recentSearches[0].location
    ).toEqual(vancouver);

  });


  it("places the latest community first", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

      result.current.recordSearch(victoria);

    });

    expect(
      result.current.recentSearches.map(
        (search) => search.location.id
      )
    ).toEqual([
      victoria.id,
      vancouver.id,
    ]);

  });


  it("moves a revisited community to the beginning", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

      result.current.recordSearch(victoria);

      result.current.recordSearch(calgary);

      result.current.recordSearch(vancouver);

    });

    expect(
      result.current.recentSearches.map(
        (search) => search.location.id
      )
    ).toEqual([
      vancouver.id,
      calgary.id,
      victoria.id,
    ]);

  });


  it("does not duplicate a previously explored community", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

      result.current.recordSearch(vancouver);

      result.current.recordSearch(vancouver);

    });

    expect(
      result.current.recentSearches
    ).toHaveLength(1);

  });


  it("preserves identical city names in different provinces", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(richmondBC);

      result.current.recordSearch(richmondQC);

    });

    expect(
      result.current.recentSearches
    ).toHaveLength(2);

    expect(
      result.current.recentSearches.map(
        (search) => search.location.id
      )
    ).toEqual([
      richmondQC.id,
      richmondBC.id,
    ]);

  });


  it("preserves distinct IDs with identical display labels", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(richmondPEI1);

      result.current.recordSearch(richmondPEI2);

    });

    expect(
      result.current.recentSearches
    ).toHaveLength(2);

    expect(
      result.current.recentSearches.map(
        (search) => search.location.id
      )
    ).toEqual([
      richmondPEI2.id,
      richmondPEI1.id,
    ]);

  });


  it("enforces the maximum history capacity", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      for (const location of allCommunities) {

        result.current.recordSearch(location);

      }

    });

    expect(
      result.current.recentSearches
    ).toHaveLength(MAX_RECENT_SEARCHES);

    expect(
      result.current.recentSearches.map(
        (search) => search.location.id
      )
    ).toEqual(
      allCommunities
        .slice(-MAX_RECENT_SEARCHES)
        .reverse()
        .map((location) => location.id)
    );

  });


  it("updates the timestamp when a community is revisited", () => {

    vi.useFakeTimers();

    vi.setSystemTime(
      new Date("2026-12-02T10:00:00.000Z")
    );

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

    });

    expect(
      result.current.recentSearches[0].searchedAt
    ).toBe("2026-12-02T10:00:00.000Z");

    vi.setSystemTime(
      new Date("2026-12-02T11:00:00.000Z")
    );

    act(() => {

      result.current.recordSearch(vancouver);

    });

    expect(
      result.current.recentSearches[0].searchedAt
    ).toBe("2026-12-02T11:00:00.000Z");

    expect(
      result.current.recentSearches
    ).toHaveLength(1);

  });

});


// ==========================================
// AUTOMATIC PERSISTENCE
// ==========================================

describe("useRecentSearches persistence", () => {

  it("automatically persists a newly recorded search", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

    });

    expect(
      loadRecentSearches()
    ).toEqual(
      result.current.recentSearches
    );

  });


  it("persists multiple state updates", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

      result.current.recordSearch(victoria);

      result.current.recordSearch(calgary);

    });

    expect(
      loadRecentSearches().map(
        (search) => search.location.id
      )
    ).toEqual([
      calgary.id,
      victoria.id,
      vancouver.id,
    ]);

  });


  it("persists the updated order after revisiting a community", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

      result.current.recordSearch(victoria);

      result.current.recordSearch(vancouver);

    });

    expect(
      loadRecentSearches().map(
        (search) => search.location.id
      )
    ).toEqual([
      vancouver.id,
      victoria.id,
    ]);

  });


  it("restores history after unmounting and remounting", () => {

    const firstHook = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      firstHook.result.current.recordSearch(vancouver);

      firstHook.result.current.recordSearch(victoria);

    });

    const previousHistory =
      firstHook.result.current.recentSearches;

    firstHook.unmount();

    const secondHook = renderHook(
      () => useRecentSearches()
    );

    expect(
      secondHook.result.current.recentSearches
    ).toEqual(previousHistory);

  });

});


// ==========================================
// REMOVING SEARCHES
// ==========================================

describe("useRecentSearches removeSearch", () => {

  it("removes the specified community from state", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

      result.current.recordSearch(victoria);

      result.current.removeSearch(vancouver.id);

    });

    expect(
      result.current.recentSearches
    ).toHaveLength(1);

    expect(
      result.current.recentSearches[0].location.id
    ).toBe(victoria.id);

  });


  it("removes communities by ID rather than name", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(richmondBC);

      result.current.recordSearch(richmondQC);

      result.current.removeSearch(richmondBC.id);

    });

    expect(
      result.current.recentSearches
    ).toHaveLength(1);

    expect(
      result.current.recentSearches[0].location.id
    ).toBe(richmondQC.id);

  });


  it("synchronizes removed searches with persistent storage", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

      result.current.recordSearch(victoria);

    });

    act(() => {

      result.current.removeSearch(vancouver.id);

    });

    expect(
      loadRecentSearches()
    ).toEqual(
      result.current.recentSearches
    );

    expect(
      loadRecentSearches()
    ).toHaveLength(1);

  });


  it("preserves history when removing an unknown ID", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

    });

    const previousHistory =
      result.current.recentSearches;

    act(() => {

      result.current.removeSearch(999999);

    });

    expect(
      result.current.recentSearches
    ).toEqual(previousHistory);

  });


  it("removes the storage key when the last search is removed", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

    });

    act(() => {

      result.current.removeSearch(vancouver.id);

    });

    expect(
      result.current.recentSearches
    ).toEqual([]);

    expect(
      localStorage.getItem(
        RECENT_SEARCH_STORAGE_KEY
      )
    ).toBeNull();

  });

});


// ==========================================
// CLEARING HISTORY
// ==========================================

describe("useRecentSearches clearHistory", () => {

  it("clears all communities from state", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

      result.current.recordSearch(victoria);

      result.current.clearHistory();

    });

    expect(
      result.current.recentSearches
    ).toEqual([]);

  });


  it("removes persisted history from browser storage", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

    });

    expect(
      localStorage.getItem(
        RECENT_SEARCH_STORAGE_KEY
      )
    ).not.toBeNull();

    act(() => {

      result.current.clearHistory();

    });

    expect(
      localStorage.getItem(
        RECENT_SEARCH_STORAGE_KEY
      )
    ).toBeNull();

  });


  it("handles clearing an already empty history", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.clearHistory();

    });

    expect(
      result.current.recentSearches
    ).toEqual([]);

  });


  it("allows new searches after history is cleared", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

      result.current.clearHistory();

      result.current.recordSearch(victoria);

    });

    expect(
      result.current.recentSearches
    ).toHaveLength(1);

    expect(
      result.current.recentSearches[0].location.id
    ).toBe(victoria.id);

    expect(
      loadRecentSearches()
    ).toEqual(
      result.current.recentSearches
    );

  });

});


// ==========================================
// STORAGE FAILURE RECOVERY
// ==========================================

describe("useRecentSearches fault tolerance", () => {

  it("initializes successfully when storage access is denied", () => {

    vi.spyOn(
      Storage.prototype,
      "getItem"
    ).mockImplementation(() => {

      throw new DOMException(
        "Storage access denied",
        "SecurityError"
      );

    });

    const { result } = renderHook(
      () => useRecentSearches()
    );

    expect(
      result.current.recentSearches
    ).toEqual([]);

  });


  it("maintains in-memory history when saving fails", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    vi.spyOn(
      Storage.prototype,
      "setItem"
    ).mockImplementation(() => {

      throw new DOMException(
        "Storage quota exceeded",
        "QuotaExceededError"
      );

    });

    act(() => {

      result.current.recordSearch(vancouver);

    });

    expect(
      result.current.recentSearches
    ).toHaveLength(1);

    expect(
      result.current.recentSearches[0].location.id
    ).toBe(vancouver.id);

  });


  it("clears in-memory history even when storage removal fails", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

    });

    vi.spyOn(
      Storage.prototype,
      "removeItem"
    ).mockImplementation(() => {

      throw new DOMException(
        "Storage access denied",
        "SecurityError"
      );

    });

    act(() => {

      result.current.clearHistory();

    });

    expect(
      result.current.recentSearches
    ).toEqual([]);

  });


  it("resumes persistence after a temporary storage failure", () => {

    const { result } = renderHook(
      () => useRecentSearches()
    );

    const storageSpy = vi.spyOn(
      Storage.prototype,
      "setItem"
    ).mockImplementation(() => {

      throw new DOMException(
        "Storage unavailable",
        "QuotaExceededError"
      );

    });

    act(() => {

      result.current.recordSearch(vancouver);

    });

    storageSpy.mockRestore();

    act(() => {

      result.current.recordSearch(victoria);

    });

    expect(
      loadRecentSearches()
    ).toEqual(
      result.current.recentSearches
    );

    expect(
      loadRecentSearches()
    ).toHaveLength(2);

  });

});


// ==========================================
// REACT LIFECYCLE AND STRICT MODE
// ==========================================

describe("useRecentSearches React lifecycle", () => {

  it("maintains history across ordinary rerenders", () => {

    const { result, rerender } = renderHook(
      () => useRecentSearches()
    );

    act(() => {

      result.current.recordSearch(vancouver);

    });

    rerender();

    expect(
      result.current.recentSearches
    ).toHaveLength(1);

    expect(
      result.current.recentSearches[0].location.id
    ).toBe(vancouver.id);

  });


  it("restores persisted history in React Strict Mode", () => {

    saveRecentSearches([
      createSearch(vancouver),
    ]);

    const { result } = renderHook(
      () => useRecentSearches(),
      {
        wrapper: StrictMode,
      }
    );

    expect(
      result.current.recentSearches
    ).toHaveLength(1);

  });


  it("does not duplicate searches in React Strict Mode", () => {

    const { result } = renderHook(
      () => useRecentSearches(),
      {
        wrapper: StrictMode,
      }
    );

    act(() => {

      result.current.recordSearch(vancouver);

      result.current.recordSearch(victoria);

      result.current.recordSearch(vancouver);

    });

    expect(
      result.current.recentSearches.map(
        (search) => search.location.id
      )
    ).toEqual([
      vancouver.id,
      victoria.id,
    ]);

    expect(
      loadRecentSearches()
    ).toEqual(
      result.current.recentSearches
    );

  });

});
