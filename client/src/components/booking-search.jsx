"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, MapPin, Minus, Plus, Search, Users } from "lucide-react";

function localDateOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default function BookingSearch({
  compact = false,
  initialCheckIn,
  initialCheckOut,
  initialDestination = "",
  initialGuests = 2,
  initialRooms = 1,
  detailSearch = false,
}) {
  const router = useRouter();
  const [destination, setDestination] = useState(initialDestination);
  const [checkIn, setCheckIn] = useState(initialCheckIn || "");
  const [checkOut, setCheckOut] = useState(initialCheckOut || "");
  const [today, setToday] = useState("");
  const [guests, setGuests] = useState(initialGuests);
  const [rooms, setRooms] = useState(initialRooms);
  const [guestPanelOpen, setGuestPanelOpen] = useState(false);

  useEffect(() => {
    setDestination(initialDestination);
  }, [initialDestination]);

  useEffect(() => {
    setGuests(initialGuests);
    setRooms(initialRooms);
  }, [initialGuests, initialRooms]);

  useEffect(() => {
    const defaultCheckIn = initialCheckIn || localDateOffset(14);
    const defaultCheckOut = localDateOffsetFrom(defaultCheckIn, 3);
    setToday(localDateOffset(0));
    setCheckIn((current) => initialCheckIn || current || defaultCheckIn);
    setCheckOut((current) => {
      const desiredCheckOut = initialCheckOut || current;
      return desiredCheckOut > defaultCheckIn ? desiredCheckOut : defaultCheckOut;
    });
  }, [initialCheckIn, initialCheckOut]);

  function submitSearch(event) {
    event.preventDefault();
    const query = new URLSearchParams({
      destination: destination.trim(),
      checkIn,
      checkOut,
      guests: String(guests),
      rooms: String(rooms),
    });
    router.push(`/hotels?${query.toString()}`);
  }

  return (
    <form
      className={`booking-search${compact ? " booking-search-compact" : ""}${detailSearch ? " booking-search-detail" : ""}`}
      onSubmit={submitSearch}
    >
      {!detailSearch && (
        <label className="search-field search-destination">
          <MapPin aria-hidden="true" size={19} />
          <span>
            <span className="search-label">Where to?</span>
            <input
              autoComplete="off"
              name="destination"
              onChange={(event) => setDestination(event.target.value)}
              placeholder="City, beach or island"
              value={destination}
            />
          </span>
        </label>
      )}

      <label className="search-field search-date">
        <CalendarDays aria-hidden="true" size={18} />
        <span>
          <span className="search-label">Check in</span>
          <input
            aria-label="Check-in date"
            min={today || undefined}
            required
            name="checkIn"
            onChange={(event) => {
              setCheckIn(event.target.value);
              if (event.target.value >= checkOut) {
                const nextDay = new Date(`${event.target.value}T12:00:00`);
                nextDay.setDate(nextDay.getDate() + 1);
                setCheckOut(
                  `${nextDay.getFullYear()}-${String(nextDay.getMonth() + 1).padStart(2, "0")}-${String(nextDay.getDate()).padStart(2, "0")}`,
                );
              }
            }}
            type="date"
            value={checkIn}
          />
        </span>
      </label>

      <label className="search-field search-date">
        <CalendarDays aria-hidden="true" size={18} />
        <span>
          <span className="search-label">Check out</span>
          <input
            aria-label="Check-out date"
            min={checkIn ? localDateOffsetFrom(checkIn, 1) : today || undefined}
            required
            name="checkOut"
            onChange={(event) => setCheckOut(event.target.value)}
            type="date"
            value={checkOut}
          />
        </span>
      </label>

      <div className="search-field search-guests">
        <Users aria-hidden="true" size={19} />
        <button
          aria-expanded={guestPanelOpen}
          className="guest-trigger"
          onClick={() => setGuestPanelOpen((open) => !open)}
          type="button"
        >
          <span className="search-label">Travellers</span>
          <span>{guests} guests · {rooms} room{rooms === 1 ? "" : "s"}</span>
        </button>
        {guestPanelOpen && (
          <div className="guest-popover">
            <Counter label="Guests" value={guests} min={1} onChange={setGuests} />
            <Counter label="Rooms" value={rooms} min={1} onChange={setRooms} />
            <button
              className="guest-done"
              onClick={() => setGuestPanelOpen(false)}
              type="button"
            >
              Done
            </button>
          </div>
        )}
      </div>

      <button className="search-submit" type="submit">
        <Search aria-hidden="true" size={18} />
        <span>{detailSearch ? "Explore stays" : compact ? "Search" : "Find your stay"}</span>
      </button>
    </form>
  );
}

function localDateOffsetFrom(value, days) {
  if (!value) return "";
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function Counter({ label, min, onChange, value }) {
  return (
    <div className="guest-counter">
      <span>{label}</span>
      <div>
        <button
          aria-label={`Decrease ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange((current) => Math.max(min, current - 1))}
          type="button"
        >
          <Minus size={14} />
        </button>
        <span aria-live="polite">{value}</span>
        <button
          aria-label={`Increase ${label.toLowerCase()}`}
          onClick={() => onChange((current) => current + 1)}
          type="button"
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}
