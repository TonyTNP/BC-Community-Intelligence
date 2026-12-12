export type SearchStrategy =
  | "primary"
  | "fuzzy"
  | "none";

export interface LocationSuggestion {
  id: number;
  city: string;
  province: string | null;
  region: string | null;
  country: string | null;
  latitude: number;
  longitude: number;
  population: number | null;
  timezone: string | null;
  feature_code: string;

  similarity?: number | null;
  edit_distance?: number | null;
}

export interface LocationSearchResponse {
  query: string;
  count: number;
  results: LocationSuggestion[];
  strategy: SearchStrategy;
}
