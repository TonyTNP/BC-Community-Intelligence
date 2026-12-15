import type { LocationSuggestion } from "../../types/location";


// ==========================================
// SHARED GEOGRAPHIC TEST FIXTURES
// ==========================================

export const vancouver: LocationSuggestion = {
  id: 6173331,
  city: "Vancouver",
  province: "British Columbia",
  region: "Metro Vancouver Regional District",
  country: "Canada",
  latitude: 49.24966,
  longitude: -123.11934,
  population: 600000,
  timezone: "America/Vancouver",
  feature_code: "PPL",
};


export const victoria: LocationSuggestion = {
  id: 6174041,
  city: "Victoria",
  province: "British Columbia",
  region: "Capital Regional District",
  country: "Canada",
  latitude: 48.43294,
  longitude: -123.36930,
  population: 90000,
  timezone: "America/Vancouver",
  feature_code: "PPLA",
};


export const richmondBC: LocationSuggestion = {
  id: 6122085,
  city: "Richmond",
  province: "British Columbia",
  region: "Metro Vancouver Regional District",
  country: "Canada",
  latitude: 49.17003,
  longitude: -123.13683,
  population: 209937,
  timezone: "America/Vancouver",
  feature_code: "PPL",
};


export const richmondQC: LocationSuggestion = {
  id: 6122078,
  city: "Richmond",
  province: "Quebec",
  region: "Estrie",
  country: "Canada",
  latitude: 45.66677,
  longitude: -72.14910,
  population: 3232,
  timezone: "America/Toronto",
  feature_code: "PPL",
};


export const richmondPEI1: LocationSuggestion = {
  id: 6122073,
  city: "Richmond",
  province: "Prince Edward Island",
  region: "Prince County",
  country: "Canada",
  latitude: 46.51684,
  longitude: -63.98203,
  population: null,
  timezone: "America/Halifax",
  feature_code: "PPL",
};


export const richmondPEI2: LocationSuggestion = {
  id: 6122072,
  city: "Richmond",
  province: "Prince Edward Island",
  region: "Prince County",
  country: "Canada",
  latitude: 46.50014,
  longitude: -63.98203,
  population: null,
  timezone: "America/Halifax",
  feature_code: "PPLL",
};


export const calgary: LocationSuggestion = {
  id: 5913490,
  city: "Calgary",
  province: "Alberta",
  region: "Calgary",
  country: "Canada",
  latitude: 51.05011,
  longitude: -114.08529,
  population: 1000000,
  timezone: "America/Edmonton",
  feature_code: "PPL",
};


// ==========================================
// FUZZY SEARCH FIXTURE
// ==========================================

export const fuzzyVancouver: LocationSuggestion = {
  ...vancouver,
  similarity: 0.94,
  edit_distance: 1,
};


// ==========================================
// GEOGRAPHIC FIXTURE COLLECTIONS
// ==========================================

export const richmondCommunities = [
  richmondBC,
  richmondQC,
  richmondPEI1,
  richmondPEI2,
];


export const allCommunities = [
  vancouver,
  victoria,
  richmondBC,
  richmondQC,
  richmondPEI1,
  richmondPEI2,
  calgary,
];


// ==========================================
// FIXTURE FACTORY
// ==========================================

export function createLocation(
  overrides: Partial<LocationSuggestion> = {}
): LocationSuggestion {

  return {
    ...vancouver,
    ...overrides,
  };

}
