"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { PLACE_CATEGORIES } from "../data/places";
import { filterPlaces } from "../lib/search";
import PlaceCard from "./place-card";

/** `category` fixes the page to one type of place. Without it, visitors can switch between types. */
export default function PlacesExplorer({ places, category = "", initialQuery = "", initialType = "", initialDistrict = "" }) {
  const [query, setQuery] = useState(initialQuery);
  const [type, setType] = useState(category || initialType);
  const [district, setDistrict] = useState(initialDistrict);

  const available = useMemo(() => places.filter((place) => !category || place.category === category), [category, places]);
  const districts = useMemo(() => [...new Set(available.map((place) => place.district))].sort(), [available]);
  const results = useMemo(
    () => filterPlaces(available, { query, category: type, district }),
    [available, district, query, type],
  );
  const filtered = Boolean(query || district || (!category && type));

  // A link to the same page with different filters (for example from the home page) updates the view.
  useEffect(() => {
    setQuery(initialQuery);
    setType(category || initialType);
    setDistrict(initialDistrict);
  }, [category, initialDistrict, initialQuery, initialType]);

  // Keep the address in step so a filtered list can be shared or reloaded.
  useEffect(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (!category && type) params.set("type", type);
    if (district) params.set("district", district);
    const search = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`);
  }, [category, district, query, type]);

  function clear() {
    setQuery("");
    setDistrict("");
    if (!category) setType("");
  }

  return (
    <div className="places-explorer">
      <div className="places-filters">
        <label className="places-search">
          <Search aria-hidden="true" size={17} />
          <span className="visually-hidden">Search places</span>
          <input onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, district or activity" type="text" value={query} />
          {query && <button aria-label="Clear search" onClick={() => setQuery("")} type="button"><X size={15} /></button>}
        </label>
        <label>
          <span className="visually-hidden">District</span>
          <select onChange={(event) => setDistrict(event.target.value)} value={district}>
            <option value="">All districts</option>
            {districts.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      </div>

      {!category && (
        <div aria-label="Type of place" className="places-types" role="group">
          <button aria-pressed={!type} onClick={() => setType("")} type="button">All</button>
          {Object.entries(PLACE_CATEGORIES).map(([key, { plural }]) => (
            <button aria-pressed={type === key} key={key} onClick={() => setType(key)} type="button">{plural}</button>
          ))}
        </div>
      )}

      <p aria-live="polite" className="places-count">
        {results.length} {results.length === 1 ? "place" : "places"}
        {filtered && <button onClick={clear} type="button">Clear filters</button>}
      </p>

      {results.length ? (
        <div className="place-grid">{results.map((place) => <PlaceCard key={place.slug} place={place} />)}</div>
      ) : (
        <div className="empty-results">
          <h3>No places match</h3>
          <p>Try a shorter name, or choose another district.</p>
        </div>
      )}
    </div>
  );
}
