import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  MAX_RECENT_SEARCHES,
  RECENT_SEARCH_STORAGE_KEY,
  normalizeRecentSearches,
  loadRecentSearches,
  saveRecentSearches,
  addRecentSearch,
  removeRecentSearch,
  clearRecentSearchStorage,
} from "../../services/recentSearchStorage";

import type { RecentSearch } from "../../types/recentSearch";

import type { LocationSuggestion } from "../../types/location";

import {
  vancouver,
  victoria,
  richmondBC,
  richmondQC,
  richmondPEI1,
  richmondPEI2,
  calgary,
  allCommunities,
  createLocation,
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


function writeRawStorage(value: unknown) {

  localStorage.setItem(
    RECENT_SEARCH_STORAGE_KEY,
    JSON.stringify(value)
  );

}


function createHistory(): RecentSearch[] {

  return [
    createSearch(vancouver, "2026-12-01T15:00:00.000Z"),
    createSearch(victoria, "2026-12-01T14:00:00.000Z"),
    createSearch(richmondBC, "2026-12-01T13:00:00.000Z"),
    createSearch(richmondQC, "2026-12-01T12:00:00.000Z"),
    createSearch(calgary, "2026-12-01T11:00:00.000Z"),
  ];

}


// Restore storage mocks before shared cleanup.
afterEach(() => {

  vi.restoreAllMocks();

});


// ==========================================
// STORAGE CONFIGURATION
// ==========================================

describe("Recent search configuration", () => {

  it("limits history to five communities", () => {

    expect(MAX_RECENT_SEARCHES).toBe(5);

  });


  it("uses the expected application storage key", () => {

    expect(RECENT_SEARCH_STORAGE_KEY).toBe(
      "community-compass:recent-searches"
    );

  });

});


// ==========================================
// HISTORY NORMALIZATION
// ==========================================

describe("normalizeRecentSearches", () => {

  it("returns an empty array for empty history", () => {

    expect(
      normalizeRecentSearches([])
    ).toEqual([]);

  });


  it("sorts communities from newest to oldest", () => {

    const searches = [
      createSearch(vancouver, "2026-12-01T10:00:00.000Z"),
      createSearch(victoria, "2026-12-01T12:00:00.000Z"),
      createSearch(calgary, "2026-12-01T11:00:00.000Z"),
    ];

    const result = normalizeRecentSearches(searches);

    expect(
      result.map((search) => search.location.id)
    ).toEqual([
      victoria.id,
      calgary.id,
      vancouver.id,
    ]);

  });


  it("deduplicates repeated geographic IDs", () => {

    const searches = [
      createSearch(vancouver, "2026-12-01T10:00:00.000Z"),
      createSearch(vancouver, "2026-12-01T12:00:00.000Z"),
    ];

    const result = normalizeRecentSearches(searches);

    expect(result).toHaveLength(1);

    expect(result[0].searchedAt).toBe(
      "2026-12-01T12:00:00.000Z"
    );

  });


  it("preserves identical city names in different provinces", () => {

    const result = normalizeRecentSearches([
      createSearch(richmondBC),
      createSearch(richmondQC),
    ]);

    expect(result).toHaveLength(2);

  });


  it("preserves distinct IDs with identical geographic labels", () => {

    const result = normalizeRecentSearches([
      createSearch(richmondPEI1),
      createSearch(richmondPEI2),
    ]);

    expect(result).toHaveLength(2);

    expect(
      result.map((search) => search.location.id)
    ).toEqual([
      richmondPEI1.id,
      richmondPEI2.id,
    ]);

  });


  it("retains only the five most recent communities", () => {

    const searches = allCommunities.map(
      (location, index) =>
        createSearch(
          location,
          new Date(
            Date.UTC(2026, 11, 1, index)
          ).toISOString()
        )
    );

    const result = normalizeRecentSearches(searches);

    expect(result).toHaveLength(5);

    expect(
      result.map((search) => search.location.id)
    ).toEqual(
      allCommunities
        .slice(-5)
        .reverse()
        .map((location) => location.id)
    );

  });


  it("does not mutate the original history array", () => {

    const searches = [
      createSearch(vancouver, "2026-12-01T10:00:00.000Z"),
      createSearch(victoria, "2026-12-01T12:00:00.000Z"),
    ];

    const original = [...searches];

    normalizeRecentSearches(searches);

    expect(searches).toEqual(original);

  });

});


// ==========================================
// ADDING RECENT SEARCHES
// ==========================================

describe("addRecentSearch", () => {

  it("adds a community to empty history", () => {

    const result = addRecentSearch([], vancouver);

    expect(result).toHaveLength(1);

    expect(result[0].location).toEqual(vancouver);

  });


  it("places a newly explored community first", () => {

    const result = addRecentSearch(
      [createSearch(vancouver)],
      victoria
    );

    expect(result[0].location.id).toBe(victoria.id);

    expect(result[1].location.id).toBe(vancouver.id);

  });


  it("moves a revisited community to the beginning", () => {

    const result = addRecentSearch(
      createHistory(),
      richmondQC
    );

    expect(result[0].location.id).toBe(richmondQC.id);

    expect(result).toHaveLength(5);

  });


  it("does not create duplicates when revisiting a community", () => {

    const result = addRecentSearch(
      createHistory(),
      vancouver
    );

    const matches = result.filter(
      (search) => search.location.id === vancouver.id
    );

    expect(matches).toHaveLength(1);

  });


  it("evicts the least recent community when capacity is exceeded", () => {

    const result = addRecentSearch(
      createHistory(),
      richmondPEI1
    );

    expect(result).toHaveLength(5);

    expect(result[0].location.id).toBe(richmondPEI1.id);

    expect(
      result.some(
        (search) => search.location.id === calgary.id
      )
    ).toBe(false);

  });


  it("preserves communities sharing the same city name", () => {

    const result = addRecentSearch(
      [createSearch(richmondBC)],
      richmondQC
    );

    expect(result).toHaveLength(2);

  });


  it("records the current search timestamp", () => {

    vi.useFakeTimers();

    vi.setSystemTime(
      new Date("2026-12-02T12:30:00.000Z")
    );

    const result = addRecentSearch([], vancouver);

    expect(result[0].searchedAt).toBe(
      "2026-12-02T12:30:00.000Z"
    );

  });


  it("creates an independent copy of the selected location", () => {

    const location = createLocation();

    const result = addRecentSearch([], location);

    expect(result[0].location).not.toBe(location);

    location.city = "Modified community";

    expect(result[0].location.city).toBe("Vancouver");

  });


  it("does not mutate the original history", () => {

    const searches = createHistory();

    const original = [...searches];

    addRecentSearch(searches, richmondPEI1);

    expect(searches).toEqual(original);

  });

});


// ==========================================
// REMOVING RECENT SEARCHES
// ==========================================

describe("removeRecentSearch", () => {

  it("removes the specified geographic ID", () => {

    const result = removeRecentSearch(
      createHistory(),
      vancouver.id
    );

    expect(result).toHaveLength(4);

    expect(
      result.some(
        (search) => search.location.id === vancouver.id
      )
    ).toBe(false);

  });


  it("preserves another community with the same city name", () => {

    const result = removeRecentSearch(
      [
        createSearch(richmondBC),
        createSearch(richmondQC),
      ],
      richmondBC.id
    );

    expect(result).toHaveLength(1);

    expect(result[0].location.id).toBe(richmondQC.id);

  });


  it("preserves history when the ID does not exist", () => {

    const searches = createHistory();

    expect(
      removeRecentSearch(searches, 999999)
    ).toEqual(searches);

  });


  it("handles empty history", () => {

    expect(
      removeRecentSearch([], vancouver.id)
    ).toEqual([]);

  });


  it("does not mutate the original history", () => {

    const searches = createHistory();

    const original = [...searches];

    removeRecentSearch(searches, victoria.id);

    expect(searches).toEqual(original);

  });

});


// ==========================================
// SAVING AND LOADING HISTORY
// ==========================================

describe("Recent search persistence", () => {

  it("returns empty history when storage has no saved data", () => {

    expect(loadRecentSearches()).toEqual([]);

  });


  it("successfully saves history", () => {

    expect(
      saveRecentSearches(createHistory())
    ).toBe(true);

  });


  it("stores the expected schema version", () => {

    saveRecentSearches(createHistory());

    const raw = localStorage.getItem(
      RECENT_SEARCH_STORAGE_KEY
    );

    expect(raw).not.toBeNull();

    expect(JSON.parse(raw!).version).toBe(1);

  });


  it("restores saved history without losing geographic information", () => {

    const searches = createHistory();

    saveRecentSearches(searches);

    expect(loadRecentSearches()).toEqual(searches);

  });


  it("normalizes history before saving", () => {

    saveRecentSearches([
      createSearch(vancouver, "2026-12-01T10:00:00.000Z"),
      createSearch(victoria, "2026-12-01T12:00:00.000Z"),
      createSearch(vancouver, "2026-12-01T11:00:00.000Z"),
    ]);

    const raw = localStorage.getItem(
      RECENT_SEARCH_STORAGE_KEY
    );

    const stored = JSON.parse(raw!);

    expect(stored.searches).toHaveLength(2);

    expect(stored.searches[0].location.id).toBe(victoria.id);

  });


  it("normalizes history when loading persisted data", () => {

    writeRawStorage({
      version: 1,
      searches: [
        createSearch(vancouver, "2026-12-01T10:00:00.000Z"),
        createSearch(victoria, "2026-12-01T12:00:00.000Z"),
        createSearch(vancouver, "2026-12-01T11:00:00.000Z"),
      ],
    });

    const result = loadRecentSearches();

    expect(result).toHaveLength(2);

    expect(result[0].location.id).toBe(victoria.id);

  });


  it("successfully saves and restores empty history", () => {

    expect(saveRecentSearches([])).toBe(true);

    expect(loadRecentSearches()).toEqual([]);

  });

});


// ==========================================
// CORRUPTED STORAGE RECOVERY
// ==========================================

describe("Corrupted storage recovery", () => {

  it("handles malformed JSON", () => {

    localStorage.setItem(
      RECENT_SEARCH_STORAGE_KEY,
      "INVALID_JSON_DATA"
    );

    expect(loadRecentSearches()).toEqual([]);

  });


  it.each([
    null,
    42,
    "invalid",
    [],
    true,
  ])("rejects invalid storage payload: %j", (payload) => {

    writeRawStorage(payload);

    expect(loadRecentSearches()).toEqual([]);

  });


  it("rejects unsupported schema versions", () => {

    writeRawStorage({
      version: 999,
      searches: createHistory(),
    });

    expect(loadRecentSearches()).toEqual([]);

  });


  it("rejects payloads without a searches array", () => {

    writeRawStorage({
      version: 1,
    });

    expect(loadRecentSearches()).toEqual([]);

  });


  it("rejects non-array search collections", () => {

    writeRawStorage({
      version: 1,
      searches: {},
    });

    expect(loadRecentSearches()).toEqual([]);

  });


  it("rejects malformed individual history records", () => {

    writeRawStorage({
      version: 1,
      searches: [
        null,
        42,
        "invalid",
        {},
      ],
    });

    expect(loadRecentSearches()).toEqual([]);

  });


  it("retains valid records when invalid records are present", () => {

    writeRawStorage({
      version: 1,
      searches: [
        null,
        createSearch(vancouver),
        { invalid: true },
        createSearch(victoria),
      ],
    });

    expect(loadRecentSearches()).toHaveLength(2);

  });


  it("rejects invalid search timestamps", () => {

    writeRawStorage({
      version: 1,
      searches: [
        createSearch(vancouver, "INVALID_DATE"),
      ],
    });

    expect(loadRecentSearches()).toEqual([]);

  });


  it("rejects non-string search timestamps", () => {

    writeRawStorage({
      version: 1,
      searches: [
        {
          location: vancouver,
          searchedAt: 123456,
        },
      ],
    });

    expect(loadRecentSearches()).toEqual([]);

  });

});


// ==========================================
// GEOGRAPHIC DATA VALIDATION
// ==========================================

describe("Persisted geographic data validation", () => {

  it.each([
    ["zero ID", { id: 0 }],
    ["negative ID", { id: -1 }],
    ["fractional ID", { id: 1.5 }],
    ["unsafe integer ID", { id: Number.MAX_SAFE_INTEGER + 1 }],
    ["string ID", { id: "6173331" }],
    ["empty city", { city: "" }],
    ["whitespace city", { city: "   " }],
    ["non-string city", { city: 123 }],
    ["latitude above range", { latitude: 91 }],
    ["latitude below range", { latitude: -91 }],
    ["longitude above range", { longitude: 181 }],
    ["longitude below range", { longitude: -181 }],
    ["string latitude", { latitude: "49.25" }],
    ["string longitude", { longitude: "-123.12" }],
    ["null latitude", { latitude: null }],
    ["null longitude", { longitude: null }],
    ["non-populated feature", { feature_code: "LK" }],
    ["missing feature", { feature_code: undefined }],
    ["invalid province", { province: 123 }],
    ["invalid region", { region: [] }],
    ["invalid country", { country: false }],
    ["invalid timezone", { timezone: 123 }],
    ["negative population", { population: -1 }],
    ["fractional population", { population: 1.5 }],
    ["invalid population type", { population: "1000" }],
    ["similarity above range", { similarity: 1.1 }],
    ["similarity below range", { similarity: -0.1 }],
    ["invalid similarity type", { similarity: "0.9" }],
    ["negative edit distance", { edit_distance: -1 }],
    ["fractional edit distance", { edit_distance: 1.5 }],
    ["invalid edit distance type", { edit_distance: "1" }],
  ])("rejects %s", (_description, overrides) => {

    writeRawStorage({
      version: 1,
      searches: [
        {
          location: {
            ...vancouver,
            ...overrides,
          },
          searchedAt: "2026-12-01T12:00:00.000Z",
        },
      ],
    });

    expect(loadRecentSearches()).toEqual([]);

  });


  it("rejects a null geographic location", () => {

    writeRawStorage({
      version: 1,
      searches: [
        {
          location: null,
          searchedAt: "2026-12-01T12:00:00.000Z",
        },
      ],
    });

    expect(loadRecentSearches()).toEqual([]);

  });


  it("accepts valid nullable geographic metadata", () => {

    const location = createLocation({
      province: null,
      region: null,
      country: null,
      timezone: null,
      population: null,
      similarity: null,
      edit_distance: null,
    });

    writeRawStorage({
      version: 1,
      searches: [createSearch(location)],
    });

    expect(loadRecentSearches()).toHaveLength(1);

  });


  it("accepts valid fuzzy search metadata", () => {

    const location = createLocation({
      similarity: 0.94,
      edit_distance: 1,
    });

    writeRawStorage({
      version: 1,
      searches: [createSearch(location)],
    });

    expect(loadRecentSearches()).toHaveLength(1);

  });


  it("accepts valid coordinate boundary values", () => {

    const location = createLocation({
      latitude: 90,
      longitude: -180,
    });

    writeRawStorage({
      version: 1,
      searches: [createSearch(location)],
    });

    expect(loadRecentSearches()).toHaveLength(1);

  });

});


// ==========================================
// CLEARING PERSISTED HISTORY
// ==========================================

describe("clearRecentSearchStorage", () => {

  it("removes persisted history", () => {

    saveRecentSearches(createHistory());

    expect(clearRecentSearchStorage()).toBe(true);

    expect(
      localStorage.getItem(RECENT_SEARCH_STORAGE_KEY)
    ).toBeNull();

  });


  it("preserves unrelated browser storage", () => {

    localStorage.setItem(
      "unrelated-application",
      "preserve-me"
    );

    saveRecentSearches(createHistory());

    clearRecentSearchStorage();

    expect(
      localStorage.getItem("unrelated-application")
    ).toBe("preserve-me");

  });


  it("handles clearing an already empty history", () => {

    expect(clearRecentSearchStorage()).toBe(true);

  });

});


// ==========================================
// BROWSER STORAGE FAILURE SIMULATION
// ==========================================

describe("Browser storage fault tolerance", () => {

  it("recovers when storage access is denied", () => {

    vi.spyOn(
      Storage.prototype,
      "getItem"
    ).mockImplementation(() => {

      throw new DOMException(
        "Storage access denied",
        "SecurityError"
      );

    });

    expect(loadRecentSearches()).toEqual([]);

  });


  it("returns false when the storage quota is exceeded", () => {

    vi.spyOn(
      Storage.prototype,
      "setItem"
    ).mockImplementation(() => {

      throw new DOMException(
        "Storage quota exceeded",
        "QuotaExceededError"
      );

    });

    expect(
      saveRecentSearches(createHistory())
    ).toBe(false);

  });


  it("returns false when persisted history cannot be removed", () => {

    vi.spyOn(
      Storage.prototype,
      "removeItem"
    ).mockImplementation(() => {

      throw new DOMException(
        "Storage access denied",
        "SecurityError"
      );

    });

    expect(clearRecentSearchStorage()).toBe(false);

  });

});
