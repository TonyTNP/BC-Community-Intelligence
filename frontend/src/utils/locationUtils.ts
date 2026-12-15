import type { LocationSuggestion } from "../types/location";

const FEATURE_DESCRIPTIONS: Record<string, string> = {
  PPL: "Populated place",
  PPLA: "Administrative capital",
  PPLA2: "Regional administrative seat",
  PPLA3: "Local administrative seat",
  PPLA4: "Local administrative seat",
  PPLA5: "Local administrative seat",
  PPLC: "National capital",
  PPLL: "Populated locality",
  PPLX: "Section of a populated place",
  PPLS: "Group of populated places",
  PPLF: "Farm village",
  PPLG: "Seat of government",
};


// Return a readable geographic feature description.
export function getFeatureDescription(
  featureCode: string
): string {
  return (
    FEATURE_DESCRIPTIONS[featureCode] ??
    "Geographic community"
  );
}


// Construct the geographic region displayed to users.
export function getLocationRegion(
  location: LocationSuggestion
): string {
  return (
    [location.province, location.region]
      .filter(Boolean)
      .join(" · ") ||
    location.country ||
    "Canada"
  );
}


// Generate a normalized key for duplicate detection.
export function getLocationDisplayKey(
  location: LocationSuggestion
): string {
  return JSON.stringify([
    location.city.trim().toLowerCase(),
    getLocationRegion(location).trim().toLowerCase(),
  ]);
}


// Identify communities with identical display labels
// but different geographic identifiers.
export function findAmbiguousLocationIds(
  locations: LocationSuggestion[]
): Set<number> {

  const groups = new Map<string, Set<number>>();

  for (const location of locations) {

    const key = getLocationDisplayKey(location);

    const ids = groups.get(key) ?? new Set<number>();

    ids.add(location.id);

    groups.set(key, ids);

  }

  const ambiguousIds = new Set<number>();

  for (const ids of groups.values()) {

    if (ids.size > 1) {

      for (const id of ids) {
        ambiguousIds.add(id);
      }

    }

  }

  return ambiguousIds;

}


// Convert decimal coordinates into readable labels.
export function formatCoordinates(
  latitude: number,
  longitude: number
): string {

  const latitudeDirection =
    latitude >= 0 ? "N" : "S";

  const longitudeDirection =
    longitude >= 0 ? "E" : "W";

  return (
    `${Math.abs(latitude).toFixed(5)}° ${latitudeDirection}, ` +
    `${Math.abs(longitude).toFixed(5)}° ${longitudeDirection}`
  );

}
