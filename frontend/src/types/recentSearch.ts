import type { LocationSuggestion } from "./location";


/**
 * Represents a previously explored geographic community.
 */
export interface RecentSearch {

  location: LocationSuggestion;

  searchedAt: string;

}


/**
 * Versioned representation of persisted search history.
 */
export interface RecentSearchStorage {

  version: 1;

  searches: RecentSearch[];

}
