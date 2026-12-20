"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownUp,
  ArrowUpRight,
  Check,
  ChevronRight,
  Grid2X2,
  List,
  MapPin,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { POPULAR_FILTERS, filterPlaces, filterStays, isPopularAmenity, stayHasAmenity } from "../lib/search";
import BookingSearch from "./booking-search";
import PlaceCard from "./place-card";
import StayCard from "./stay-card";

export default function StaysExplorer({
  initialCategory,
  initialCheckIn,
  initialCheckOut,
  initialDestination,
  initialGuests,
  initialRooms,
  places = [],
  propertyDatabaseIsConfigured,
  stays,
}) {
  const categories = ["All stays", ...new Set(stays.map((stay) => stay.category).filter(Boolean))];
  const amenities = [...new Set(stays.flatMap((stay) => stay.amenities || []))]
    .filter((amenity) => !isPopularAmenity(amenity))
    .sort();
  const priced = stays.filter((stay) => stay.price > 0);
  const currencies = [...new Set(priced.map((stay) => stay.currency || "USD"))].sort();
  const startingCategory = categories.includes(initialCategory) ? initialCategory : "All stays";
  const [destination, setDestination] = useState(initialDestination);
  const [category, setCategory] = useState(startingCategory);
  const [sortBy, setSortBy] = useState("recommended");
  const [viewMode, setViewMode] = useState("list");
  const [priceCurrency, setPriceCurrency] = useState(currencies[0] || "USD");
  const [maxPrice, setMaxPrice] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [minimumRating, setMinimumRating] = useState("any");
  const [selectedAmenities, setSelectedAmenities] = useState([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [favourites, setFavourites] = useState([]);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    setDestination(initialDestination);
  }, [initialDestination]);

  useEffect(() => {
    setCategory(startingCategory);
  }, [startingCategory]);

  // The slider reaches just past the dearest listing in the chosen currency.
  const dearest = Math.max(0, ...priced.filter((stay) => (stay.currency || "USD") === priceCurrency).map((stay) => stay.price));
  const step = dearest > 1000 ? 100 : 10;
  const sliderMax = Math.max(step, Math.ceil(dearest / step) * step);

  useEffect(() => {
    function syncFavourites() {
      setFavourites(JSON.parse(window.localStorage.getItem("tour-salone-favourites") || "[]"));
    }

    syncFavourites();
    window.addEventListener("tour-salone-favourites-updated", syncFavourites);
    return () => window.removeEventListener("tour-salone-favourites-updated", syncFavourites);
  }, []);

  const results = useMemo(() => filterStays(stays, {
    destination,
    category: category === "All stays" ? "" : category,
    minPrice,
    maxPrice,
    currency: priceCurrency,
    minimumRating: minimumRating === "any" ? 0 : Number(minimumRating),
    amenities: selectedAmenities,
    guests: initialGuests,
    rooms: initialRooms,
    savedIds: savedOnly ? favourites : null,
    sortBy,
  }), [category, destination, favourites, initialGuests, initialRooms, maxPrice, minPrice, minimumRating, priceCurrency, savedOnly, selectedAmenities, sortBy, stays]);
  const matchingPlaces = destination.trim() ? filterPlaces(places, { query: destination }).slice(0, 3) : [];
  const detailSearch = new URLSearchParams(Object.entries({
    checkIn: initialCheckIn, checkOut: initialCheckOut, guests: String(initialGuests), rooms: String(initialRooms),
  }).filter(([, value]) => value)).toString();

  const hasActiveFilters = Boolean(
    destination || category !== "All stays" || maxPrice || minPrice
    || minimumRating !== "any" || selectedAmenities.length || savedOnly,
  );

  function clearFilters() {
    setDestination("");
    setCategory("All stays");
    setMaxPrice("");
    setMinPrice("");
    setMinimumRating("any");
    setSelectedAmenities([]);
    setSavedOnly(false);
    setSortBy("recommended");
  }

  function toggleAmenity(amenity) {
    setSelectedAmenities((current) => (
      current.includes(amenity)
        ? current.filter((value) => value !== amenity)
        : [...current, amenity]
    ));
  }

  function loadFavourites() {
    setFavourites(JSON.parse(window.localStorage.getItem("tour-salone-favourites") || "[]"));
  }

  return (
    <div className="results-section marketplace-results page-width">
      <div className="results-search-panel">
        <BookingSearch
          compact
          initialCheckIn={initialCheckIn}
          initialCheckOut={initialCheckOut}
          initialDestination={initialDestination}
          initialGuests={initialGuests}
          initialRooms={initialRooms}
        />
      </div>

      <nav aria-label="Breadcrumb" className="market-breadcrumb">
        <Link href="/">Home</Link><ChevronRight size={14} />
        <Link href="/hotels">Sierra Leone</Link><ChevronRight size={14} />
        <span>{destination || (category === "All stays" ? "Places to stay" : category)}</span>
      </nav>

      <div className="results-topline">
        <div>
          <h1>{destination ? `Stays around ${destination}` : category === "All stays" ? "Places to stay" : category}</h1>
          <p>{results.length} {results.length === 1 ? "property" : "properties"} to explore</p>
        </div>
        <div className="results-controls">
          <label className="sort-control">
            <ArrowDownUp size={16} />
            <span className="visually-hidden">Sort stays</span>
            <select onChange={(event) => setSortBy(event.target.value)} value={sortBy}>
              <option value="recommended">Recommended</option>
              <option value="price-low">Price: low to high</option>
              <option value="price-high">Price: high to low</option>
              <option value="rating">Top rated</option>
            </select>
          </label>
          <div aria-label="Results layout" className="view-switch">
            <button aria-pressed={viewMode === "list"} onClick={() => setViewMode("list")} type="button">
              <List size={15} /> List
            </button>
            <button aria-pressed={viewMode === "grid"} onClick={() => setViewMode("grid")} type="button">
              <Grid2X2 size={15} /> Grid
            </button>
          </div>
        </div>
      </div>

      <div className="results-toolbar">
        <label className="results-search">
          <span className="visually-hidden">Search destination</span>
          <MapPin aria-hidden="true" size={16} />
          <input
            onChange={(event) => setDestination(event.target.value)}
            placeholder="Search a town, beach or hotel"
            value={destination}
          />
          {destination && (
            <button aria-label="Clear destination" onClick={() => setDestination("")} type="button">
              <X size={15} />
            </button>
          )}
        </label>
        <button
          aria-expanded={filtersOpen}
          className={`filter-toggle${filtersOpen ? " is-active" : ""}`}
          onClick={() => setFiltersOpen((open) => !open)}
          type="button"
        >
          <SlidersHorizontal size={16} /> Filters
        </button>
        <button
          aria-pressed={savedOnly}
          className={`saved-toggle${savedOnly ? " is-active" : ""}`}
          onClick={() => {
            loadFavourites();
            setSavedOnly((current) => !current);
          }}
          type="button"
        >
          <Check size={15} /> Saved stays
        </button>
        {hasActiveFilters && (
          <button className="clear-filters" onClick={clearFilters} type="button">Clear all</button>
        )}
      </div>

      <div className="results-layout">
        <aside aria-label="Filter properties" className={`filter-sidebar${filtersOpen ? " filters-open" : ""}`}>
          <div className="filter-sidebar-heading">
            <h2>Filter by</h2>
            {hasActiveFilters && <button onClick={clearFilters} type="button">Reset</button>}
          </div>

          <fieldset className="sidebar-filter">
            <legend>Property type</legend>
            {categories.filter((option) => option !== "All stays").map((option) => (
              <label className="checkbox-option" key={option}>
                <input checked={category === option} name="category" onChange={() => setCategory(category === option ? "All stays" : option)} type="checkbox" />
                <span>{option}</span>
                <small>{stays.filter((stay) => stay.category === option).length}</small>
              </label>
            ))}
          </fieldset>

          <fieldset className="sidebar-filter">
            <legend>Your budget <small>per night</small></legend>
            {currencies.length > 1 && (
              <select aria-label="Currency for price filter" className="sidebar-currency" onChange={(event) => { setPriceCurrency(event.target.value); setMinPrice(""); setMaxPrice(""); }} value={priceCurrency}>
                {currencies.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
              </select>
            )}
            <div className="sidebar-price-range">
              <label><span className="visually-hidden">Minimum price</span><input min="0" onChange={(event) => setMinPrice(event.target.value)} placeholder="Min" type="number" value={minPrice} /></label>
              <span>to</span>
              <label><span className="visually-hidden">Maximum price</span><input min="0" onChange={(event) => setMaxPrice(event.target.value)} placeholder="Max" type="number" value={maxPrice} /></label>
            </div>
            {dearest > 0 && (
              <>
                <label className="budget-slider-control">
                  <span>Maximum: {maxPrice ? `${priceCurrency} ${maxPrice}` : "any price"}</span>
                  <input
                    aria-label="Maximum nightly rate"
                    max={sliderMax}
                    min="0"
                    onChange={(event) => setMaxPrice(Number(event.target.value) >= sliderMax ? "" : event.target.value)}
                    step={step}
                    type="range"
                    value={maxPrice === "" ? sliderMax : Math.min(Number(maxPrice), sliderMax)}
                  />
                </label>
                <div className="budget-hints"><span>{priceCurrency} 0</span><span>{priceCurrency} {sliderMax}</span></div>
              </>
            )}
            <small className="budget-note">Setting a budget hides places whose rate is on request.</small>
          </fieldset>

          <fieldset className="sidebar-filter">
            <legend>Guest rating</legend>
            {[
              ["any", "Any score"],
              ["4", "4+ Very good"],
              ["4.5", "4.5+ Excellent"],
            ].map(([value, label]) => (
              <label className="checkbox-option" key={value}>
                <input checked={minimumRating === value} name="rating" onChange={() => setMinimumRating(value)} type="radio" />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>

          <fieldset className="sidebar-filter">
            <legend>Popular filters</legend>
            {POPULAR_FILTERS.map((amenity) => (
              <label className="checkbox-option" key={amenity}>
                <input checked={selectedAmenities.includes(amenity)} onChange={() => toggleAmenity(amenity)} type="checkbox" />
                <span>{amenity}</span>
                <small>{stays.filter((stay) => stayHasAmenity(stay, amenity)).length}</small>
              </label>
            ))}
          </fieldset>

          {amenities.length > 0 && (
            <fieldset className="sidebar-filter">
              <legend>Facilities</legend>
              {amenities.map((amenity) => (
                <label className="checkbox-option" key={amenity}>
                  <input checked={selectedAmenities.includes(amenity)} onChange={() => toggleAmenity(amenity)} type="checkbox" />
                  <span>{amenity}</span>
                  <small>{stays.filter((stay) => (stay.amenities || []).includes(amenity)).length}</small>
                </label>
              ))}
            </fieldset>
          )}
        </aside>

        <section aria-label="Stay search results" className="results-main">
          <div className="preview-notice">
            {propertyDatabaseIsConfigured
              ? "Reservations are in test mode and no payment is taken. Hotels marked “Rate on request” cannot be reserved online yet."
              : "Preview listings and rates are illustrative. Connect PostgreSQL to manage verified properties; live availability and reservations require a booking service."}
          </div>

          {results.length ? (
            <div className={`stay-grid results-grid${viewMode === "list" ? " is-list-view" : ""}`}>
              {results.map((stay) => <StayCard key={stay.id} search={detailSearch} stay={stay} viewMode={viewMode} />)}
            </div>
          ) : (
            <div className="empty-results">
              <span className="empty-icon"><SlidersHorizontal size={22} /></span>
              <h3>No stays match those filters</h3>
              <p>Try a different destination, category or price range.</p>
              <button className="button button-dark" onClick={clearFilters} type="button">
                Clear filters <ArrowUpRight size={16} />
              </button>
            </div>
          )}

          {matchingPlaces.length > 0 && (
            <section aria-label="Places that match your search" className="results-places">
              <h2>Places to visit for “{destination.trim()}”</h2>
              <div className="place-grid">{matchingPlaces.map((place) => <PlaceCard key={place.slug} place={place} />)}</div>
            </section>
          )}

          {results.length > 0 && (
            <div className="results-end">
              <span>You&apos;re all caught up for now.</span>
              <Link href="/attractions">Explore things to do <ArrowUpRight size={15} /></Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
