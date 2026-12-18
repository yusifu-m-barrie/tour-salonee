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
import BookingSearch from "./booking-search";
import StayCard from "./stay-card";

const popularFilters = ["Free cancellation", "Breakfast", "Pool", "Parking", "Beach access"];

function isFreeCancellation(stay) {
  return /free.*cancel|cancel.*free/i.test(stay.cancellationPolicy || "");
}

export default function StaysExplorer({
  initialCategory,
  initialCheckIn,
  initialCheckOut,
  initialDestination,
  initialGuests,
  initialRooms,
  propertyDatabaseIsConfigured,
  stays,
}) {
  const categories = ["All stays", ...new Set(stays.map((stay) => stay.category).filter(Boolean))];
  const amenities = [...new Set(stays.flatMap((stay) => stay.amenities || []))]
    .filter((amenity) => !popularFilters.includes(amenity))
    .sort();
  const currencies = [...new Set(stays.map((stay) => stay.currency || "USD"))].sort();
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
  const [guestCount, setGuestCount] = useState(initialGuests);
  const [roomCount, setRoomCount] = useState(initialRooms);
  const [savedOnly, setSavedOnly] = useState(false);
  const [favourites, setFavourites] = useState([]);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    setDestination(initialDestination);
  }, [initialDestination]);

  useEffect(() => {
    setGuestCount(initialGuests);
    setRoomCount(initialRooms);
  }, [initialGuests, initialRooms]);

  useEffect(() => {
    function syncFavourites() {
      setFavourites(JSON.parse(window.localStorage.getItem("tour-salone-favourites") || "[]"));
    }

    syncFavourites();
    window.addEventListener("tour-salone-favourites-updated", syncFavourites);
    return () => window.removeEventListener("tour-salone-favourites-updated", syncFavourites);
  }, []);

  const results = useMemo(() => {
    const searchTerm = destination.trim().toLowerCase();
    const filtered = stays.filter((stay) => {
      const matchesDestination = !searchTerm
        || `${stay.name} ${stay.city} ${stay.location} ${stay.category}`.toLowerCase().includes(searchTerm);
      const matchesCategory = category === "All stays" || stay.category === category;
      const hasPriceRange = minPrice !== "" || maxPrice !== "";
      const matchesCurrency = !hasPriceRange || (stay.currency || "USD") === priceCurrency;
      const matchesPrice = !minPrice || stay.price >= Number(minPrice);
      const matchesMaximumPrice = !maxPrice || stay.price <= Number(maxPrice);
      const matchesRating = minimumRating === "any" || (stay.rating || 0) >= Number(minimumRating);
      const matchesAmenities = selectedAmenities.every((amenity) => (
        amenity === "Free cancellation"
          ? isFreeCancellation(stay)
          : (stay.amenities || []).includes(amenity)
      ));
      const matchesCapacity = !stay.maxGuests || guestCount <= stay.maxGuests * roomCount;
      const matchesSaved = !savedOnly || favourites.includes(stay.id);
      return matchesDestination && matchesCategory && matchesCurrency && matchesPrice
        && matchesMaximumPrice && matchesRating && matchesAmenities && matchesCapacity && matchesSaved;
    });

    return filtered.sort((first, second) => {
      if (sortBy === "price-low") return first.price - second.price;
      if (sortBy === "price-high") return second.price - first.price;
      if (sortBy === "rating") return (second.rating || 0) - (first.rating || 0);
      return Number(second.featured) - Number(first.featured);
    });
  }, [category, destination, favourites, guestCount, maxPrice, minPrice, minimumRating, priceCurrency, roomCount, savedOnly, selectedAmenities, sortBy, stays]);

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
          <span className="eyebrow">EXPLORE SIERRA LEONE</span>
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
            placeholder="Search a town, beach or property"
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
              <select aria-label="Currency for price filter" className="sidebar-currency" onChange={(event) => setPriceCurrency(event.target.value)} value={priceCurrency}>
                {currencies.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
              </select>
            )}
            <div className="sidebar-price-range">
              <label><span className="visually-hidden">Minimum price</span><input min="0" onChange={(event) => setMinPrice(event.target.value)} placeholder="Min" type="number" value={minPrice} /></label>
              <span>to</span>
              <label><span className="visually-hidden">Maximum price</span><input min="0" onChange={(event) => setMaxPrice(event.target.value)} placeholder="Max" type="number" value={maxPrice} /></label>
            </div>
            <label className="budget-slider-control">
              <span>Maximum budget: {priceCurrency} {maxPrice || "400+"}</span>
              <input
                aria-label="Maximum nightly rate"
                max="400"
                min="0"
                onChange={(event) => setMaxPrice(event.target.value === "400" ? "" : event.target.value)}
                step="10"
                type="range"
                value={maxPrice || "400"}
              />
            </label>
            <div className="budget-hints"><span>{priceCurrency} 0</span><span>{priceCurrency} 400+</span></div>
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
            {popularFilters.map((amenity) => (
              <label className="checkbox-option" key={amenity}>
                <input checked={selectedAmenities.includes(amenity)} onChange={() => toggleAmenity(amenity)} type="checkbox" />
                <span>{amenity}</span>
                <small>{stays.filter((stay) => amenity === "Free cancellation"
                  ? isFreeCancellation(stay)
                  : (stay.amenities || []).includes(amenity)).length}</small>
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
              ? "Property details and example rates come from the Tour Salone admin dashboard. Live room availability, final prices and reservations are not connected."
              : "Preview listings and rates are illustrative. Connect PostgreSQL to manage verified properties; live availability and reservations require a booking service."}
          </div>

          {results.length ? (
            <div className={`stay-grid results-grid${viewMode === "list" ? " is-list-view" : ""}`}>
              {results.map((stay) => <StayCard key={stay.id} stay={stay} viewMode={viewMode} />)}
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
