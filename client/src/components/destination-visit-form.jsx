"use client";

import { useState } from "react";
import { ArrowRight, BadgeCheck, LoaderCircle } from "lucide-react";

export default function DestinationVisitForm({ destination, initialVisitDate = "", initialGuests = 2, viewer }) {
  const [visitDate, setVisitDate] = useState(initialVisitDate);
  const [guests, setGuests] = useState(String(initialGuests));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reservation, setReservation] = useState(null);
  const minDate = new Date().toISOString().slice(0, 10);

  function redirectToAccount() {
    const query = new URLSearchParams({
      visitDate,
      guests,
    });
    window.location.assign(`/login?redirect=${encodeURIComponent(`/places/${destination.slug}?${query.toString()}#book`)}`);
  }

  async function submit(event) {
    event.preventDefault();
    if (viewer === "guest") {
      redirectToAccount();
      return;
    }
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
      if (!response.ok) throw new Error(result.error || "Could not send this request.");
      setReservation(result.reservation);
    } catch (requestError) {
      setError(requestError.message || "Could not reach the reservation service.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="destination-visit-booking" id="book">
      {reservation ? (
        <div className="reservation-confirmation compact" role="status">
          <BadgeCheck size={20} />
          <strong>Visit request sent</strong>
          <span>Reference {reservation.code}. The answer will appear in your bookings.</span>
          <a href="/workspace#bookings">View your bookings <ArrowRight size={14} /></a>
        </div>
      ) : (
        <form className="destination-visit-form" onSubmit={submit}>
          <label>Visit date<input min={minDate} onChange={(event) => setVisitDate(event.target.value)} required type="date" value={visitDate} /></label>
          <label>Visitors<input max="100" min="1" onChange={(event) => setGuests(event.target.value)} required type="number" value={guests} /></label>
          {error && <p className="reservation-error" role="alert">{error}</p>}
          {viewer === "staff" ? <p className="reservation-error">Only traveller accounts can book. You are signed in with a staff or business account.</p> : <button className="tms-primary-button" disabled={busy} type="submit">
            {busy ? <LoaderCircle className="account-spinner" size={15} /> : null}
            {busy ? "Sending…" : "Book"}
          </button>}
        </form>
      )}
    </div>
  );
}
