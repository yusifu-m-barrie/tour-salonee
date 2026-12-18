"use client";

import { useState } from "react";
import { ArrowRight, BadgeCheck, LoaderCircle } from "lucide-react";
import { formatPrice } from "../data/format-price";

function nightsBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  const nights = (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000;
  return Number.isInteger(nights) && nights > 0 ? nights : 0;
}

export default function PropertyReservationForm({ stay, initialCheckIn = "", initialCheckOut = "", initialGuests = 2, initialRooms = 1, enabled }) {
  const [checkIn, setCheckIn] = useState(initialCheckIn);
  const [checkOut, setCheckOut] = useState(initialCheckOut);
  const [guests, setGuests] = useState(String(initialGuests));
  const [rooms, setRooms] = useState(String(initialRooms));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reservation, setReservation] = useState(null);
  const nights = nightsBetween(checkIn, checkOut);
  const minDate = new Date().toISOString().slice(0, 10);

  function redirectToAccount() {
    const url = new URL(window.location.href);
    url.searchParams.set("reserve", "1");
    url.searchParams.set("checkIn", checkIn);
    url.searchParams.set("checkOut", checkOut);
    url.searchParams.set("guests", guests);
    url.searchParams.set("rooms", rooms);
    window.location.assign(`/account?mode=login&redirect=${encodeURIComponent(`${url.pathname}${url.search}`)}`);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "accommodation", propertySlug: stay.id, checkIn, checkOut, guests: Number(guests), units: Number(rooms) }),
      });
      const result = await response.json();
      if (response.status === 401) {
        redirectToAccount();
        return;
      }
      if (!response.ok) throw new Error(result.error || "Could not reserve this stay.");
      setReservation(result.reservation);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the reservation service.");
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) {
    return <p className="reservation-unavailable">Online reservations are available for properties published in the Tour Salone database.</p>;
  }

  return (
    <div className="reservation-widget">
      {reservation ? (
        <div className="reservation-confirmation" role="status">
          <BadgeCheck size={23} />
          <strong>Test reservation confirmed</strong>
          <span>Reference {reservation.code}</span>
          <p>{reservation.nights} night(s) at {stay.name}. No payment was taken.</p>
          <a href="/workspace#bookings">View your reservation <ArrowRight size={14} /></a>
        </div>
      ) : (
        <form className="reservation-form" onSubmit={submit}>
          <div className="reservation-field-grid">
            <label>Check-in<input min={minDate} onChange={(event) => setCheckIn(event.target.value)} required type="date" value={checkIn} /></label>
            <label>Check-out<input min={checkIn || minDate} onChange={(event) => setCheckOut(event.target.value)} required type="date" value={checkOut} /></label>
            <label>Rooms / units<input max={stay.inventoryUnits || 1} min="1" onChange={(event) => setRooms(event.target.value)} required type="number" value={rooms} /></label>
            <label>Guests<input max={(stay.maxGuests || 100) * Number(rooms)} min="1" onChange={(event) => setGuests(event.target.value)} required type="number" value={guests} /></label>
          </div>
          {nights > 0 && <div className="reservation-estimate"><span>{formatPrice(stay.price, stay.currency)} × {rooms} unit(s) × {nights} night(s)</span><strong>{formatPrice(stay.price * Number(rooms) * nights, stay.currency)}</strong></div>}
          <p className="reservation-test-note">Test booking only. This confirms a reservation for testing; no payment is collected.</p>
          {error && <p className="reservation-error" role="alert">{error}</p>}
          <button className="button button-primary reservation-submit" disabled={busy || !nights} type="submit">
            {busy ? <LoaderCircle className="account-spinner" size={16} /> : null}
            {busy ? "Confirming…" : "Reserve with no payment"}
          </button>
          <small className="reservation-login-note">You’ll sign in or create a traveller account before confirming.</small>
        </form>
      )}
    </div>
  );
}
