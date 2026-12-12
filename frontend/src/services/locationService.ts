import type {
  LocationSearchResponse,
} from "../types/location";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export async function searchLocations(
  query: string,
  limit: number = 10,
  signal?: AbortSignal
): Promise<LocationSearchResponse> {

  const normalizedQuery = query.trim();

  if (normalizedQuery.length < 2) {
    return {
      query: normalizedQuery,
      count: 0,
      results: [],
      strategy: "none",
    };
  }

  const params = new URLSearchParams({
    q: normalizedQuery,
    limit: String(limit),
  });

  const response = await fetch(
    `${API_BASE_URL}/locations/search?${params.toString()}`,
    {
      method: "GET",
      signal,
    }
  );

  if (!response.ok) {

    if (response.status === 504) {
      throw new Error(
        "Location search timed out. Please try again."
      );
    }

    if (response.status === 502) {
      throw new Error(
        "Location search is temporarily unavailable."
      );
    }

    if (response.status === 503) {
      throw new Error(
        "Intelligent location search is temporarily unavailable."
      );
    }

    if (response.status === 422) {
      throw new Error(
        "Please enter a valid community name."
      );
    }

    throw new Error(
      "Unable to retrieve location suggestions."
    );
  }

  const data: LocationSearchResponse =
    await response.json();

  return data;
}
