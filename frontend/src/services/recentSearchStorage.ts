import type { LocationSuggestion } from "../types/location";

import type {
  RecentSearch,
  RecentSearchStorage,
} from "../types/recentSearch";


export const MAX_RECENT_SEARCHES = 5;

export const RECENT_SEARCH_STORAGE_KEY =
  "community-compass:recent-searches";


// ==========================================
// RUNTIME DATA VALIDATION
// ==========================================

function isRecord(
  value: unknown
): value is Record<string, unknown> {

  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );

}


function isNullableString(
  value: unknown
): boolean {

  return (
    value === undefined ||
    value === null ||
    typeof value === "string"
  );

}


function isValidLocation(
  value: unknown
): value is LocationSuggestion {

  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === "number" &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&

    typeof value.city === "string" &&
    value.city.trim().length > 0 &&

    typeof value.latitude === "number" &&
    Number.isFinite(value.latitude) &&
    value.latitude >= -90 &&
    value.latitude <= 90 &&

    typeof value.longitude === "number" &&
    Number.isFinite(value.longitude) &&
    value.longitude >= -180 &&
    value.longitude <= 180 &&

    typeof value.feature_code === "string" &&
    value.feature_code.startsWith("PPL") &&

    isNullableString(value.province) &&
    isNullableString(value.region) &&
    isNullableString(value.country) &&
    isNullableString(value.timezone) &&

    (
      value.population === undefined ||
      value.population === null ||
      (
        typeof value.population === "number" &&
        Number.isSafeInteger(value.population) &&
        value.population >= 0
      )
    ) &&

    (
      value.similarity === undefined ||
      value.similarity === null ||
      (
        typeof value.similarity === "number" &&
        Number.isFinite(value.similarity) &&
        value.similarity >= 0 &&
        value.similarity <= 1
      )
    ) &&

    (
      value.edit_distance === undefined ||
      value.edit_distance === null ||
      (
        typeof value.edit_distance === "number" &&
        Number.isSafeInteger(value.edit_distance) &&
        value.edit_distance >= 0
      )
    )
  );

}


function isValidRecentSearch(
  value: unknown
): value is RecentSearch {

  if (!isRecord(value)) {
    return false;
  }

  return (
    isValidLocation(value.location) &&

    typeof value.searchedAt === "string" &&

    Number.isFinite(
      Date.parse(value.searchedAt)
    )
  );

}


// ==========================================
// HISTORY NORMALIZATION
// ==========================================

/**
 * Sort searches by recency, remove duplicate
 * geographic IDs, and enforce the history limit.
 */
export function normalizeRecentSearches(
  searches: RecentSearch[]
): RecentSearch[] {

  const sortedSearches = [...searches].sort(
    (first, second) =>
      Date.parse(second.searchedAt) -
      Date.parse(first.searchedAt)
  );

  const seenIds = new Set<number>();

  const normalized: RecentSearch[] = [];

  for (const search of sortedSearches) {

    const locationId = search.location.id;

    if (seenIds.has(locationId)) {
      continue;
    }

    seenIds.add(locationId);

    normalized.push(search);

    if (normalized.length >= MAX_RECENT_SEARCHES) {
      break;
    }

  }

  return normalized;

}


// ==========================================
// READ PERSISTED HISTORY
// ==========================================

export function loadRecentSearches(): RecentSearch[] {

  try {

    const rawData = window.localStorage.getItem(
      RECENT_SEARCH_STORAGE_KEY
    );

    if (!rawData) {
      return [];
    }

    const parsed: unknown = JSON.parse(rawData);

    if (
      !isRecord(parsed) ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.searches)
    ) {
      return [];
    }

    const validSearches = parsed.searches.filter(
      isValidRecentSearch
    );

    return normalizeRecentSearches(validSearches);

  } catch {

    // Invalid JSON or unavailable browser storage
    // must not prevent the application from working.
    return [];

  }

}


// ==========================================
// WRITE PERSISTED HISTORY
// ==========================================

export function saveRecentSearches(
  searches: RecentSearch[]
): boolean {

  try {

    const payload: RecentSearchStorage = {
      version: 1,
      searches: normalizeRecentSearches(searches),
    };

    window.localStorage.setItem(
      RECENT_SEARCH_STORAGE_KEY,
      JSON.stringify(payload)
    );

    return true;

  } catch {

    // Storage may be disabled or its quota exceeded.
    return false;

  }

}


// ==========================================
// ADD OR UPDATE A RECENT SEARCH
// ==========================================

export function addRecentSearch(
  searches: RecentSearch[],
  location: LocationSuggestion
): RecentSearch[] {

  const newSearch: RecentSearch = {
    location: { ...location },
    searchedAt: new Date().toISOString(),
  };

  const remainingSearches = searches.filter(
    (search) => search.location.id !== location.id
  );

  return [
    newSearch,
    ...remainingSearches,
  ].slice(0, MAX_RECENT_SEARCHES);

}


// ==========================================
// REMOVE AN INDIVIDUAL SEARCH
// ==========================================

export function removeRecentSearch(
  searches: RecentSearch[],
  locationId: number
): RecentSearch[] {

  return searches.filter(
    (search) => search.location.id !== locationId
  );

}


// ==========================================
// CLEAR PERSISTED HISTORY
// ==========================================

export function clearRecentSearchStorage(): boolean {

  try {

    window.localStorage.removeItem(
      RECENT_SEARCH_STORAGE_KEY
    );

    return true;

  } catch {

    return false;

  }

}
