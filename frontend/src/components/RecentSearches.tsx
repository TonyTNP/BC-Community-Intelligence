import type { LocationSuggestion } from "../types/location";

import type { RecentSearch } from "../types/recentSearch";

import {
  findAmbiguousLocationIds,
  formatCoordinates,
  getFeatureDescription,
  getLocationRegion,
} from "../utils/locationUtils";

import "./RecentSearches.css";


// ==========================================
// COMPONENT CONTRACT
// ==========================================

interface RecentSearchesProps {

  searches: RecentSearch[];

  onSelect: (location: LocationSuggestion) => void;

  onRemove: (locationId: number) => void;

  onClear: () => void;

  disabled?: boolean;

}


// ==========================================
// RECENT SEARCHES COMPONENT
// ==========================================

export default function RecentSearches({
  searches,
  onSelect,
  onRemove,
  onClear,
  disabled = false,
}: RecentSearchesProps) {


  // Hide the component when there is no history.
  if (searches.length === 0) {
    return null;
  }


  // Detect geographically ambiguous history entries.
  const ambiguousLocationIds =
    findAmbiguousLocationIds(
      searches.map((search) => search.location)
    );


  return (

    <section
      className="recent-searches"
      aria-label="Recently explored communities"
    >

      {/* HISTORY HEADER */}

      <div className="recent-searches-header">

        <div className="recent-searches-heading">

          <span aria-hidden="true">
            🕘
          </span>

          <h2>
            Recently explored
          </h2>

          <span className="recent-searches-count">
            {searches.length}
          </span>

        </div>


        <button
          type="button"
          className="recent-clear-button"
          onClick={onClear}
          disabled={disabled}
        >
          Clear history
        </button>

      </div>


      {/* HISTORY ENTRIES */}

      <ul className="recent-searches-list">

        {searches.map(({ location }) => {

          const isAmbiguous =
            ambiguousLocationIds.has(location.id);

          return (

            <li
              key={location.id}
              className="recent-search-item"
            >

              {/* EXPLORE COMMUNITY */}

              <button
                type="button"
                className="recent-location-button"
                onClick={() => onSelect(location)}
                disabled={disabled}
                aria-label={
                  `Explore ${location.city}, ` +
                  `${getLocationRegion(location)}, ` +
                  `location ID ${location.id}`
                }
              >

                <span
                  className="recent-location-icon"
                  aria-hidden="true"
                >
                  📍
                </span>


                <span className="recent-location-details">

                  <span className="recent-location-name">
                    {location.city}
                  </span>

                  <span className="recent-location-region">
                    {getLocationRegion(location)}
                  </span>


                  {isAmbiguous && (

                    <span className="recent-location-extra">

                      <span>
                        {getFeatureDescription(
                          location.feature_code
                        )}
                      </span>

                      <span>
                        {formatCoordinates(
                          location.latitude,
                          location.longitude
                        )}
                      </span>

                      <span>
                        Location ID: {location.id}
                      </span>

                    </span>

                  )}

                </span>


                <span
                  className="recent-location-arrow"
                  aria-hidden="true"
                >
                  ↗
                </span>

              </button>


              {/* REMOVE INDIVIDUAL ENTRY */}

              <button
                type="button"
                className="recent-remove-button"
                onClick={() => onRemove(location.id)}
                disabled={disabled}
                aria-label={
                  `Remove ${location.city}, ` +
                  `${getLocationRegion(location)}, ` +
                  `location ID ${location.id} from history`
                }
                title="Remove from history"
              >
                <span aria-hidden="true">
                  ×
                </span>
              </button>

            </li>

          );

        })}

      </ul>

    </section>

  );

}
