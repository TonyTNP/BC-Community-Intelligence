import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  searchLocations,
} from "../../services/locationService";

import type {
  LocationSearchResponse,
} from "../../types/location";

import {
  vancouver,
  victoria,
  fuzzyVancouver,
  richmondCommunities,
} from "../fixtures/locations";


// ==========================================
// SHARED HTTP MOCKS
// ==========================================

const fetchMock = vi.fn<typeof fetch>();


beforeEach(() => {

  fetchMock.mockReset();

  vi.stubGlobal("fetch", fetchMock);

});


function mockJsonResponse(
  data: LocationSearchResponse,
  status = 200
): void {

  fetchMock.mockResolvedValueOnce(
    new Response(
      JSON.stringify(data),
      {
        status,
        headers: {
          "Content-Type": "application/json",
        },
      }
    )
  );

}


function mockHttpError(status: number): void {

  fetchMock.mockResolvedValueOnce(
    new Response(null, { status })
  );

}


function createEmptyResponse(
  query: string
): LocationSearchResponse {

  return {
    query,
    count: 0,
    results: [],
    strategy: "none",
  };

}


function getRequestedUrl(): URL {

  const request = fetchMock.mock.calls[0][0];

  return new URL(String(request));

}


// ==========================================
// INPUT VALIDATION
// ==========================================

describe("searchLocations input validation", () => {

  it.each([
    ["empty input", "", ""],
    ["whitespace input", "   ", ""],
    ["single character", "V", "V"],
    ["padded single character", "  V  ", "V"],
    ["tabs and newlines", "\t\n", ""],
  ])(
    "returns empty results for %s",
    async (_description, query, expectedQuery) => {

      const result = await searchLocations(query);

      expect(result).toEqual({
        query: expectedQuery,
        count: 0,
        results: [],
        strategy: "none",
      });

      expect(fetchMock).not.toHaveBeenCalled();

    }
  );


  it("allows a query containing exactly two characters", async () => {

    mockJsonResponse(
      createEmptyResponse("Vi")
    );

    await searchLocations("Vi");

    expect(fetchMock).toHaveBeenCalledTimes(1);

    expect(
      getRequestedUrl().searchParams.get("q")
    ).toBe("Vi");

  });

});


// ==========================================
// HTTP REQUEST CONSTRUCTION
// ==========================================

describe("searchLocations HTTP requests", () => {

  it("uses the location search endpoint", async () => {

    mockJsonResponse(
      createEmptyResponse("Victoria")
    );

    await searchLocations("Victoria");

    expect(
      getRequestedUrl().pathname
    ).toBe("/locations/search");

  });


  it("uses the GET HTTP method", async () => {

    mockJsonResponse(
      createEmptyResponse("Victoria")
    );

    await searchLocations("Victoria");

    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        method: "GET",
      })
    );

  });


  it("uses q as the search query parameter", async () => {

    mockJsonResponse(
      createEmptyResponse("Victoria")
    );

    await searchLocations("Victoria");

    const url = getRequestedUrl();

    expect(
      url.searchParams.get("q")
    ).toBe("Victoria");

    expect(
      url.searchParams.has("query")
    ).toBe(false);

  });


  it("uses a default result limit of ten", async () => {

    mockJsonResponse(
      createEmptyResponse("Victoria")
    );

    await searchLocations("Victoria");

    expect(
      getRequestedUrl().searchParams.get("limit")
    ).toBe("10");

  });


  it("supports a custom result limit", async () => {

    mockJsonResponse(
      createEmptyResponse("Victoria")
    );

    await searchLocations("Victoria", 5);

    expect(
      getRequestedUrl().searchParams.get("limit")
    ).toBe("5");

  });


  it("removes leading and trailing query whitespace", async () => {

    mockJsonResponse(
      createEmptyResponse("Victoria")
    );

    await searchLocations("  Victoria  ");

    expect(
      getRequestedUrl().searchParams.get("q")
    ).toBe("Victoria");

  });


  it("preserves spaces within community names", async () => {

    mockJsonResponse(
      createEmptyResponse("Prince George")
    );

    await searchLocations("Prince George");

    expect(
      getRequestedUrl().searchParams.get("q")
    ).toBe("Prince George");

  });


  it("correctly encodes accented community names", async () => {

    mockJsonResponse(
      createEmptyResponse("Québec")
    );

    await searchLocations("Québec");

    expect(
      getRequestedUrl().searchParams.get("q")
    ).toBe("Québec");

    expect(
      String(fetchMock.mock.calls[0][0])
    ).toContain("Qu%C3%A9bec");

  });


  it("correctly encodes reserved URL characters", async () => {

    const query = "Test & Community + Name?";

    mockJsonResponse(
      createEmptyResponse(query)
    );

    await searchLocations(query);

    const url = getRequestedUrl();

    expect(
      url.searchParams.get("q")
    ).toBe(query);

    expect(
      url.searchParams.get("limit")
    ).toBe("10");

    expect(
      Array.from(url.searchParams.keys())
    ).toEqual(["q", "limit"]);

  });

});


// ==========================================
// SUCCESSFUL PRIMARY SEARCH
// ==========================================

describe("searchLocations primary search", () => {

  it("returns a successful primary search response", async () => {

    const response: LocationSearchResponse = {
      query: "Vancouver",
      count: 1,
      strategy: "primary",
      results: [vancouver],
    };

    mockJsonResponse(response);

    const result = await searchLocations("Vancouver");

    expect(result).toEqual(response);

  });


  it("preserves geographic identity and metadata", async () => {

    mockJsonResponse({
      query: "Victoria",
      count: 1,
      strategy: "primary",
      results: [victoria],
    });

    const result = await searchLocations("Victoria");

    expect(result.results[0]).toEqual(victoria);

    expect(result.results[0].id).toBe(victoria.id);

    expect(result.results[0].latitude).toBe(
      victoria.latitude
    );

    expect(result.results[0].longitude).toBe(
      victoria.longitude
    );

  });


  it("preserves geographically ambiguous communities", async () => {

    mockJsonResponse({
      query: "Richmond",
      count: richmondCommunities.length,
      strategy: "primary",
      results: richmondCommunities,
    });

    const result = await searchLocations("Richmond");

    expect(result.results).toHaveLength(4);

    expect(
      result.results.map((location) => location.id)
    ).toEqual(
      richmondCommunities.map(
        (location) => location.id
      )
    );

  });

});


// ==========================================
// FUZZY SEARCH RESPONSES
// ==========================================

describe("searchLocations fuzzy search", () => {

  it("preserves the fuzzy search strategy", async () => {

    mockJsonResponse({
      query: "Vancuver",
      count: 1,
      strategy: "fuzzy",
      results: [fuzzyVancouver],
    });

    const result = await searchLocations("Vancuver");

    expect(result.strategy).toBe("fuzzy");

    expect(result.results[0].city).toBe("Vancouver");

  });


  it("preserves fuzzy similarity and edit distance", async () => {

    mockJsonResponse({
      query: "Vancuver",
      count: 1,
      strategy: "fuzzy",
      results: [fuzzyVancouver],
    });

    const result = await searchLocations("Vancuver");

    expect(
      result.results[0].similarity
    ).toBe(0.94);

    expect(
      result.results[0].edit_distance
    ).toBe(1);

    expect(
      result.results[0].id
    ).toBe(vancouver.id);

  });


  it("preserves the original search query", async () => {

    mockJsonResponse({
      query: "Vancuver",
      count: 1,
      strategy: "fuzzy",
      results: [fuzzyVancouver],
    });

    const result = await searchLocations("Vancuver");

    expect(result.query).toBe("Vancuver");

  });

});


// ==========================================
// EMPTY SEARCH RESPONSES
// ==========================================

describe("searchLocations empty responses", () => {

  it("returns an empty result without throwing an error", async () => {

    const response = createEmptyResponse("zzzzzz");

    mockJsonResponse(response);

    await expect(
      searchLocations("zzzzzz")
    ).resolves.toEqual(response);

  });

});


// ==========================================
// HTTP ERROR HANDLING
// ==========================================

describe("searchLocations HTTP error handling", () => {

  it.each([
    [
      422,
      "Please enter a valid community name.",
    ],
    [
      502,
      "Location search is temporarily unavailable.",
    ],
    [
      503,
      "Intelligent location search is temporarily unavailable.",
    ],
    [
      504,
      "Location search timed out. Please try again.",
    ],
    [
      400,
      "Unable to retrieve location suggestions.",
    ],
    [
      401,
      "Unable to retrieve location suggestions.",
    ],
    [
      403,
      "Unable to retrieve location suggestions.",
    ],
    [
      404,
      "Unable to retrieve location suggestions.",
    ],
    [
      429,
      "Unable to retrieve location suggestions.",
    ],
    [
      500,
      "Unable to retrieve location suggestions.",
    ],
  ])(
    "handles HTTP %i with the expected error message",
    async (status, message) => {

      mockHttpError(status);

      await expect(
        searchLocations("Victoria")
      ).rejects.toThrow(message);

    }
  );


  it("does not parse unsuccessful HTTP responses", async () => {

    const response = new Response(
      "Invalid JSON response",
      { status: 503 }
    );

    const jsonSpy = vi.spyOn(response, "json");

    fetchMock.mockResolvedValueOnce(response);

    await expect(
      searchLocations("Victoria")
    ).rejects.toThrow(
      "Intelligent location search is temporarily unavailable."
    );

    expect(jsonSpy).not.toHaveBeenCalled();

  });

});


// ==========================================
// NETWORK AND RESPONSE PARSING FAILURES
// ==========================================

describe("searchLocations network failures", () => {

  it("propagates network connection failures", async () => {

    fetchMock.mockRejectedValueOnce(
      new TypeError("Failed to fetch")
    );

    await expect(
      searchLocations("Victoria")
    ).rejects.toThrow("Failed to fetch");

  });


  it("propagates malformed JSON parsing failures", async () => {

    fetchMock.mockResolvedValueOnce(
      new Response(
        "INVALID_JSON",
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
          },
        }
      )
    );

    await expect(
      searchLocations("Victoria")
    ).rejects.toBeInstanceOf(SyntaxError);

  });


  it("does not automatically retry a failed request", async () => {

    fetchMock.mockRejectedValueOnce(
      new TypeError("Network unavailable")
    );

    await expect(
      searchLocations("Victoria")
    ).rejects.toThrow("Network unavailable");

    expect(fetchMock).toHaveBeenCalledTimes(1);

  });

});


// ==========================================
// REQUEST CANCELLATION
// ==========================================

describe("searchLocations request cancellation", () => {

  it("forwards the supplied AbortSignal to fetch", async () => {

    const controller = new AbortController();

    mockJsonResponse(
      createEmptyResponse("Victoria")
    );

    await searchLocations(
      "Victoria",
      10,
      controller.signal
    );

    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        signal: controller.signal,
      })
    );

  });


  it("supports requests without an AbortSignal", async () => {

    mockJsonResponse(
      createEmptyResponse("Victoria")
    );

    await searchLocations("Victoria");

    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        signal: undefined,
      })
    );

  });


  it("propagates an aborted request", async () => {

    const controller = new AbortController();

    controller.abort();

    fetchMock.mockRejectedValueOnce(
      new DOMException(
        "The operation was aborted.",
        "AbortError"
      )
    );

    await expect(
      searchLocations(
        "Victoria",
        10,
        controller.signal
      )
    ).rejects.toMatchObject({
      name: "AbortError",
    });

  });


  it("supports cancellation while a request is pending", async () => {

    const controller = new AbortController();

    fetchMock.mockImplementationOnce(
      (_input, options) => {

        return new Promise<Response>(
          (_resolve, reject) => {

            options?.signal?.addEventListener(
              "abort",
              () => {

                reject(
                  new DOMException(
                    "Request cancelled",
                    "AbortError"
                  )
                );

              },
              { once: true }
            );

          }
        );

      }
    );

    const pendingRequest = searchLocations(
      "Victoria",
      10,
      controller.signal
    );

    const assertion = expect(
      pendingRequest
    ).rejects.toMatchObject({
      name: "AbortError",
    });

    controller.abort();

    await assertion;

    expect(controller.signal.aborted).toBe(true);

  });

});


// ==========================================
// API BASE URL CONFIGURATION
// ==========================================

describe("Location service API configuration", () => {

  it("uses the configured backend URL and removes trailing slashes", async () => {

    vi.stubEnv(
      "VITE_API_BASE_URL",
      "https://example.test///"
    );

    vi.resetModules();

    try {

      const service = await import(
        "../../services/locationService"
      );

      mockJsonResponse(
        createEmptyResponse("Victoria")
      );

      await service.searchLocations("Victoria");

      expect(
        getRequestedUrl().origin
      ).toBe("https://example.test");

      expect(
        getRequestedUrl().pathname
      ).toBe("/locations/search");

    } finally {

      vi.unstubAllEnvs();

      vi.resetModules();

    }

  });


  it("uses the local backend when no API URL is configured", async () => {

    vi.stubEnv("VITE_API_BASE_URL", "");

    vi.resetModules();

    try {

      const service = await import(
        "../../services/locationService"
      );

      mockJsonResponse(
        createEmptyResponse("Victoria")
      );

      await service.searchLocations("Victoria");

      expect(
        getRequestedUrl().origin
      ).toBe("http://127.0.0.1:8000");

    } finally {

      vi.unstubAllEnvs();

      vi.resetModules();

    }

  });

});
