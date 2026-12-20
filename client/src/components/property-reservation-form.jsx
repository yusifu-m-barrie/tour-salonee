"use client";

import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, LoaderCircle } from "lucide-react";
import { formatPrice } from "../data/format-price";
import { addNights, BASIC_BED_TYPES, BED_TYPES } from "../lib/rooms";
import { nightsBetween } from "../lib/travel-reservations";

const dateFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function dateLabel(value) {
  return dateFormat.format(new Date(`${value}T00:00:00Z`));
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** viewer is "guest" (not signed in), "traveller" or "staff". */
export default function PropertyReservationForm({ stay, initial, viewer, enabled }) {
  const roomTypes = stay.roomTypes || [];
  const [checkIn, setCheckIn] = useState(initial.checkIn);
  const [nights, setNights] = useState(String(nightsBetween(initial.checkIn, initial.checkOut) || 1));
  const [choice, setChoice] = useState(
    roomTypes.length
      ? (roomTypes.find((room) => room.id === initial.room) || roomTypes[0]).id
      : BASIC_BED_TYPES.includes(initial.room) ? initial.room : "double",
  );
  const [rooms, setRooms] = useState(String(initial.rooms));
  const [guests, setGuests] = useState(String(initial.guests));
  const [specialRequests, setSpecialRequests] = useState(initial.notes);
  const [available, setAvailable] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reservation, setReservation] = useState(null);

  const room = roomTypes.find((item) => item.id === choice);
  const price = room?.price || stay.price;
  const guestsPerRoom = room?.maxGuests || stay.maxGuests || 100;
  const nightCount = Number(nights);
  const checkOut = checkIn && nightCount >= 1 && nightCount <= 90 ? addNights(checkIn, nightCount) : "";
  const left = available ? (room ? available.rooms[room.id] : available.total) : null;
  const tooMany = left !== null && Number(rooms) > left;
  const minDate = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    setAvailable(null);
    if (!enabled || !checkOut) return undefined;
    const controller = new AbortController();
    fetch(`/api/stays/${stay.id}/availability?checkIn=${checkIn}&checkOut=${checkOut}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then(setAvailable)
      .catch(() => {}); // The server checks again when the request is sent.
    return () => controller.abort();
  }, [checkIn, checkOut, enabled, stay.id]);

  function signInFirst() {
    const query = new URLSearchParams({ checkIn, checkOut, room: choice, rooms, guests });
    if (specialRequests.trim()) query.set("notes", specialRequests.trim());
    window.location.assign(`/login?redirect=${encodeURIComponent(`${window.location.pathname}?${query}#book`)}`);
  }

  async function submit(event) {
    event.preventDefault();
    if (viewer === "guest") {
      signInFirst();
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "accommodation", propertySlug: stay.id, checkIn, checkOut,
          guests: Number(guests), units: Number(rooms), specialRequests,
          ...(room ? { roomTypeId: room.id } : { bedType: choice }),
        }),
      });
      const result = await response.json();
      if (response.status === 401) {
        signInFirst();
        return;
      }
      if (!response.ok) throw new Error(result.error || "Could not send this booking request.");
      setReservation(result.reservation);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the booking service.");
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) {
    return <p className="reservation-unavailable">Online booking is available for properties published in the Tour Salone database.</p>;
  }

  if (reservation) {
    return (
      <div className="reservation-widget reservation-confirmation" role="status">
        <BadgeCheck size={23} />
        <strong>Booking request sent</strong>
        <span>Reference {reservation.code}</span>
        <p>
          {reservation.roomName || BED_TYPES[reservation.bedType]}, {plural(reservation.units, "room")}, {plural(reservation.nights, "night")} from {dateLabel(reservation.checkIn)}.
          Total {formatPrice(reservation.totalAmount, reservation.currency)}.
        </p>
        <p>The room is held while your request is reviewed. The answer will appear in your bookings.</p>
        <a href="/workspace#bookings">View your bookings <ArrowRight size={14} /></a>
      </div>
    );
  }

  return (
    <form className="reservation-widget reservation-form" onSubmit={submit}>
      <div className="reservation-field-grid">
        <label>Check-in<input min={minDate} onChange={(event) => setCheckIn(event.target.value)} required type="date" value={checkIn} /></label>
        <label>Nights<input max="90" min="1" onChange={(event) => setNights(event.target.value)} required type="number" value={nights} /></label>
      </div>
      {checkOut && <p className="reservation-checkout">Check-out {dateLabel(checkOut)}</p>}

      <fieldset className="room-options">
        <legend>{roomTypes.length ? "Room" : "Bed type"}</legend>
        {(roomTypes.length ? roomTypes : BASIC_BED_TYPES.map((bed) => ({ id: bed, name: BED_TYPES[bed] }))).map((item) => {
          const free = available?.rooms[item.id];
          return (
            <label className="room-option" key={item.id}>
              <input checked={choice === item.id} name="room" onChange={() => setChoice(item.id)} type="radio" value={item.id} />
              <span>
                <strong>{item.name}</strong>
                {item.bed && <small>{BED_TYPES[item.bed]}, sleeps {item.maxGuests}</small>}
                {free !== undefined && <small className={free ? "" : "is-full"}>{free ? `${plural(free, "room")} left for these dates` : "Fully booked for these dates"}</small>}
              </span>
              {item.price && <b>{formatPrice(item.price, stay.currency)}<small>a night</small></b>}
            </label>
          );
        })}
        {!roomTypes.length && available && <small className={available.total ? "" : "is-full"}>{available.total ? `${plural(available.total, "room")} left for these dates` : "Fully booked for these dates"}</small>}
      </fieldset>

      <div className="reservation-field-grid">
        <label>Rooms<input max={room?.units || stay.inventoryUnits || 1} min="1" onChange={(event) => setRooms(event.target.value)} required type="number" value={rooms} /></label>
        <label>Guests<input max={guestsPerRoom * (Number(rooms) || 1)} min="1" onChange={(event) => setGuests(event.target.value)} required type="number" value={guests} /></label>
      </div>
      <label>Special requests (optional)<textarea maxLength={500} onChange={(event) => setSpecialRequests(event.target.value)} placeholder="For example, a late arrival or a ground-floor room" rows={2} value={specialRequests} /></label>

      {checkOut && Number(rooms) > 0 && (
        <div className="reservation-estimate">
          <span>{formatPrice(price, stay.currency)} × {plural(Number(rooms), "room")} × {plural(nightCount, "night")}</span>
          <strong>{formatPrice(price * Number(rooms) * nightCount, stay.currency)}</strong>
        </div>
      )}
      {error && <p className="reservation-error" role="alert">{error}</p>}
      {viewer === "staff" ? (
        <p className="reservation-error">Only traveller accounts can book. You are signed in with a staff or business account.</p>
      ) : (
        <button className="button button-primary reservation-submit" disabled={busy || !checkOut || tooMany} type="submit">
          {busy ? <LoaderCircle className="account-spinner" size={16} /> : null}
          {busy ? "Sending…" : tooMany ? "Not enough rooms for these dates" : "Book"}
        </button>
      )}
    </form>
  );
}
