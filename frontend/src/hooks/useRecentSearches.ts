import { useEffect, useState } from "react";

import type { LocationSuggestion } from "../types/location";

import type { RecentSearch } from "../types/recentSearch";

import {
  loadRecentSearches,
  saveRecentSearches,
  addRecentSearch,
  removeRecentSearch,
  clearRecentSearchStorage,
} from "../services/recentSearchStorage";


// ==========================================
// RECENT SEARCHES STATE MANAGEMENT
// ==========================================

export function useRecentSearches() {

  const [recentSearches, setRecentSearches] =
    useState<RecentSearch[]>(loadRecentSearches);


  // ==========================================
  // SYNCHRONIZE STATE WITH BROWSER STORAGE
  // ==========================================

  useEffect(() => {

    if (recentSearches.length === 0) {

      clearRecentSearchStorage();

      return;

    }

    saveRecentSearches(recentSearches);

  }, [recentSearches]);


  // ==========================================
  // RECORD A SUCCESSFUL SEARCH
  // ==========================================

  function recordSearch(location: LocationSuggestion) {

    setRecentSearches((previousSearches) =>
      addRecentSearch(previousSearches, location)
    );

  }


  // ==========================================
  // REMOVE AN INDIVIDUAL SEARCH
  // ==========================================

  function removeSearch(locationId: number) {

    setRecentSearches((previousSearches) =>
      removeRecentSearch(previousSearches, locationId)
    );

  }


  // ==========================================
  // CLEAR ALL RECENT SEARCHES
  // ==========================================

  function clearHistory() {

    setRecentSearches([]);

  }


  // ==========================================
  // PUBLIC HOOK INTERFACE
  // ==========================================

  return {
    recentSearches,
    recordSearch,
    removeSearch,
    clearHistory,
  };

}
