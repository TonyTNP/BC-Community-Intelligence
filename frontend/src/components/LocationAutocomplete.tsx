import {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import type { KeyboardEvent } from "react";

import type {
  LocationSuggestion,
  SearchStrategy,
} from "../types/location";

import { searchLocations } from "../services/locationService";

import {
  findAmbiguousLocationIds,
  formatCoordinates,
  getFeatureDescription,
  getLocationRegion,
} from "../utils/locationUtils";

import "./LocationAutocomplete.css";


interface LocationAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onSelect: (location: LocationSuggestion) => void;
  selectedLocation: LocationSuggestion | null;
  disabled?: boolean;
}

const DEBOUNCE_DELAY = 300;
const MIN_QUERY_LENGTH = 2;
const MAX_SUGGESTIONS = 10;


export default function LocationAutocomplete({
  value,
  onChange,
  onSelect,
  selectedLocation, 
  disabled = false,
}: LocationAutocompleteProps) {

  const [suggestions, setSuggestions] =
    useState<LocationSuggestion[]>([]);

  const [strategy, setStrategy] =
    useState<SearchStrategy>("none");

  const [loading, setLoading] = useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [hasSearched, setHasSearched] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  const selectedValue = selectedLocation
  ? [
      selectedLocation.city,
      selectedLocation.province ||
        selectedLocation.country,
    ]
      .filter(Boolean)
      .join(", ")
  : null;

  const listboxId = useId();


  // ==========================================
  // DEBOUNCED HYBRID LOCATION SEARCH
  // ==========================================

  useEffect(() => {

    const query = value.trim();

    if (
      disabled ||
      !isOpen ||
      query.length < MIN_QUERY_LENGTH ||
      value === selectedValue
    ) {
      return;
    }

    const controller = new AbortController();

    const timer = window.setTimeout(async () => {

      setLoading(true);
      setError(null);
      setSuggestions([]);
      setStrategy("none");
      setHasSearched(false);
      setActiveIndex(-1);

      try {

        const response = await searchLocations(
          query,
          MAX_SUGGESTIONS,
          controller.signal
        );

        if (controller.signal.aborted) {
          return;
        }

        setSuggestions(response.results);
        setStrategy(response.strategy);
        setHasSearched(true);

      } catch (err) {

        if (controller.signal.aborted) {
          return;
        }

        setSuggestions([]);
        setStrategy("none");

        setError(
          err instanceof Error
            ? err.message
            : "Unable to retrieve suggestions."
        );

      } finally {

        if (!controller.signal.aborted) {
          setLoading(false);
        }

      }

    }, DEBOUNCE_DELAY);


    // Cancel obsolete timers and network requests.
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };

  }, [value, disabled, isOpen, selectedValue]);


  // ==========================================
  // DISMISS DROPDOWN ON OUTSIDE CLICK
  // ==========================================

  useEffect(() => {

    function handleOutsideClick(event: PointerEvent) {

      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
        setActiveIndex(-1);
        setLoading(false);
      }

    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );
    };

  }, []);


  // ==========================================
  // KEEP ACTIVE KEYBOARD OPTION VISIBLE
  // ==========================================

  useEffect(() => {

    if (!isOpen || activeIndex < 0) {
      return;
    }

    const activeOption = document.getElementById(
      `${listboxId}-${activeIndex}`
    );

    activeOption?.scrollIntoView({
      block: "nearest",
    });

  }, [activeIndex, isOpen, listboxId]);


  // ==========================================
  // INPUT AND LOCATION SELECTION
  // ==========================================

  function handleInputChange(nextValue: string) {

    
    setSuggestions([]);
    setStrategy("none");
    setError(null);
    setLoading(false);
    setHasSearched(false);
    setActiveIndex(-1);
    setIsOpen(true);

    onChange(nextValue);

  }


  function handleSelect(location: LocationSuggestion) {

    const label = [
      location.city,
      location.province || location.country,
    ]
      .filter(Boolean)
      .join(", ");


    setIsOpen(false);
    setSuggestions([]);
    setStrategy("none");
    setActiveIndex(-1);
    setLoading(false);
    setError(null);
    setHasSearched(false);

    onChange(label);
    onSelect(location);

  }


  // ==========================================
  // KEYBOARD NAVIGATION
  // ==========================================

  function handleKeyDown(
    event: KeyboardEvent<HTMLInputElement>
  ) {

    if (event.key === "Escape") {

      event.preventDefault();

      setIsOpen(false);
      setActiveIndex(-1);
      setLoading(false);

      return;

    }

    if (!showDropdown || suggestions.length === 0) {
  return;
}

    if (event.key === "ArrowDown") {

      event.preventDefault();

      setActiveIndex((previous) =>
        (previous + 1) % suggestions.length
      );

    } else if (event.key === "ArrowUp") {

      event.preventDefault();

      setActiveIndex((previous) =>
        previous <= 0
          ? suggestions.length - 1
          : previous - 1
      );

    } else if (
      event.key === "Enter" &&
      activeIndex >= 0 &&
      activeIndex < suggestions.length
    ) {

      event.preventDefault();

      handleSelect(suggestions[activeIndex]);

    }

  }


  // ==========================================
  // COMPONENT RENDERING CONDITIONS
  // ==========================================

  const showDropdown =
    !disabled &&
    isOpen &&
    value.trim().length >= MIN_QUERY_LENGTH &&
    value !== selectedValue &&
    (
      loading ||
      error !== null ||
      hasSearched ||
      suggestions.length > 0
    );

  const showSearchHeader =
    !loading &&
    !error &&
    suggestions.length > 0;

  const isFuzzySearch = strategy === "fuzzy";


  // ==========================================
  // ADVANCED GEOGRAPHIC DISAMBIGUATION
  // ==========================================

  const ambiguousLocationIds =
    findAmbiguousLocationIds(suggestions);


  // ==========================================
  // COMPONENT RENDERING
  // ==========================================

  return (

    <div
      className="location-autocomplete"
      ref={containerRef}
      onBlur={(event) => {

        if (
          !event.currentTarget.contains(
            event.relatedTarget as Node | null
          )
        ) {
          setIsOpen(false);
          setActiveIndex(-1);
          setLoading(false);
        }

      }}
    >

      <input
        type="text"
        className="location-search-input"
        value={value}
        disabled={disabled}
        maxLength={100}
        placeholder="Search a Canadian community..."
        autoComplete="off"
        role="combobox"
        aria-label="Search Canadian communities"
        aria-autocomplete="list"
        aria-expanded={showDropdown}
        aria-controls={showDropdown ? listboxId : undefined}
        aria-activedescendant={
          showDropdown && activeIndex >= 0
            ? `${listboxId}-${activeIndex}`
            : undefined
        }
        onChange={(event) =>
          handleInputChange(event.target.value)
        }
        onFocus={() => setIsOpen(true)}
        onKeyDown={handleKeyDown}
      />


      {showDropdown && (

        <div className="location-dropdown">

          {/* Loading state */}

          {loading && (

            <div
              className="location-status"
              role="status"
            >
              Searching Canadian communities...
            </div>

          )}


          {/* Error state */}

          {error && (

            <div
              className="location-status location-error"
              role="alert"
            >
              {error}
            </div>

          )}


          {/* Empty search results */}

          {!loading &&
            !error &&
            hasSearched &&
            suggestions.length === 0 && (

              <div
                className="location-status"
                role="status"
              >
                No matching communities found.
                Try another spelling.
              </div>

          )}


          {/* Intelligent search strategy header */}

          {showSearchHeader && (

            <div
              className={
                isFuzzySearch
                  ? "location-search-header fuzzy-search-header"
                  : "location-search-header"
              }
              role="status"
            >

              <div className="location-search-heading">

                <span aria-hidden="true">
                  {isFuzzySearch ? "✨" : "🔎"}
                </span>

                <span>
                  {isFuzzySearch
                    ? "Did you mean?"
                    : "Matching communities"}
                </span>

              </div>


              {isFuzzySearch && (

                <p className="location-search-description">
                  We found communities with similar names.
                  Select the community you intended.
                </p>

              )}


              <span className="location-result-count">
                {suggestions.length}{" "}
                {suggestions.length === 1
                  ? "community"
                  : "communities"} found
              </span>

            </div>

          )}


          {/* Location suggestions */}

          <ul
            id={listboxId}
            className="location-list"
            role="listbox"
            aria-label="Suggested communities"
          >

            {!loading &&
              !error &&
              suggestions.map((location, index) => (

                <li
                  key={location.id}
                  id={`${listboxId}-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  className={
                    index === activeIndex
                      ? "location-option active"
                      : "location-option"
                  }
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handleSelect(location)}
                >

                  <span
                    className="location-pin"
                    aria-hidden="true"
                  >
                    📍
                  </span>


                  <div className="location-option-details">

                    <span className="location-name">
                      {location.city}
                    </span>

                    <span className="location-region">
                      {getLocationRegion(location)}
                    </span>


                    {/* Additional details for ambiguous communities */}

                    {ambiguousLocationIds.has(location.id) && (

                      <div className="location-geographic-details">

                        <span className="location-feature-type">
                          {getFeatureDescription(
                            location.feature_code
                          )}
                        </span>

                        <span className="location-coordinates">
                          {formatCoordinates(
                            location.latitude,
                            location.longitude
                          )}
                        </span>

                        <span className="location-geographic-id">
                          Location ID: {location.id}
                        </span>

                      </div>

                    )}

                  </div>


                  <span
                    className="location-select-arrow"
                    aria-hidden="true"
                  >
                    ↖
                  </span>

                </li>

              ))}

          </ul>

        </div>

      )}

    </div>

  );

}
