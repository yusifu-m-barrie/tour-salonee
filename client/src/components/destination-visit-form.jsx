"use client";

import { useState } from "react";
import { ArrowRight, BadgeCheck, LoaderCircle } from "lucide-react";

export default function DestinationVisitForm({ destination, initialVisitDate = "", initialGuests = 2 }) {
  const [visitDate, setVisitDate] = useState(initialVisitDate);
  const [guests, setGuests] = useState(String(initialGuests));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reservation, setReservation] = useState(null);
  const minDate = new Date().toISOString().slice(0, 10);

  function redirectToAccount() {
    const query = new URLSearchParams({
      visitDestination: destination.id,
      visitDate,
      guests,
    });
    window.location.assign(`/account?mode=login&redirect=${encodeURIComponent(`/attractions?${query.toString()}#bookable-destinations`)}`);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "destination_visit", destinationId: destination.id, visitDate, guests: Number(guests) }),
      });
      const result = await response.json();
      if (response.status === 401) {
        redirectToAccount();
        return;
      }
      if (!response.ok) throw new Error(result.error || "Could not reserve this visit.");
      setReservation(result.reservation);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the reservation service.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="destination-visit-booking">
      {reservation ? (
        <div className="reservation-confirmation compact" role="status">
          <BadgeCheck size={20} />
          <strong>Test visit confirmed</strong>
          <span>{reservation.code} · No payment taken</span>
          <a href="/workspace#bookings">View reservation <ArrowRight size={14} /></a>
        </div>
      ) : (
        <form className="destination-visit-form" onSubmit={submit}>
          <label>Visit date<input min={minDate} onChange={(event) => setVisitDate(event.target.value)} required type="date" value={visitDate} /></label>
          <label>Visitors<input max="100" min="1" onChange={(event) => setGuests(event.target.value)} required type="number" value={guests} /></label>
          {error && <p className="reservation-error" role="alert">{error}</p>}
          <button className="tms-primary-button" disabled={busy} type="submit">
            {busy ? <LoaderCircle className="account-spinner" size={15} /> : null}
            {busy ? "Confirming…" : "Reserve free test visit"}
          </button>
          <small>No payment required. Sign in or create a traveller account to confirm.</small>
        </form>
      )}
    </div>
  );
}
