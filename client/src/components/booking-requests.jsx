"use client";

import { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";
import { formatPrice } from "../data/format-price";
import { BED_TYPES } from "../lib/rooms";
import { nightsBetween } from "../lib/travel-reservations";
import { STAY_PAYMENT_METHODS } from "../lib/stay-payments";
import StayPayment from "./stay-payment";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dateLabel = (value) => dateFormat.format(new Date(`${value}T00:00:00Z`));
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Accepts or rejects one booking. Tours and reservations are kept in separate tables. */
export async function decideBooking(booking, status, note = "") {
  const response = await fetch(`/api/${booking.type === "tour" ? "bookings" : "reservations"}/${booking.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status, note }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not update this booking.");
}

/** The stay itself in words, such as "Deluxe double (Double bed), 2 rooms, 3 nights". */
export function roomSummary(booking) {
  if (booking.type !== "accommodation") return "";
  const bed = BED_TYPES[booking.bedType] || "";
  const room = booking.roomName ? `${booking.roomName}${bed ? ` (${bed})` : ""}` : bed;
  return [room, plural(booking.units, "room"), plural(nightsBetween(booking.startsOn, booking.endsOn), "night")].filter(Boolean).join(", ");
}

const payToText = (payTo) => Object.entries(payTo).filter(([, number]) => number).map(([method, number]) => `${STAY_PAYMENT_METHODS[method]} ${number}`).join(" or ");

/** The bookings this officer is in charge of. The server decides which ones those are. */
export default function BookingRequests({ title, description, emptyText }) {
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/admin/bookings?status=${status}&page=${page}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load bookings.");
      setResult(data);
    } catch (loadError) {
      setError(loadError.message);
    }
  }, [page, status]);

  useEffect(() => { load(); }, [load]);

  async function decide(booking, decision) {
    if (decision === "rejected" && !window.confirm(`Reject booking ${booking.code} from ${booking.touristName}?`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await decideBooking(booking, decision, notes[booking.id]);
      setNotice(`Booking ${booking.code} ${decision === "confirmed" ? "accepted" : "rejected"}. ${booking.touristName} can see the answer in their bookings.${decision === "confirmed" && booking.type === "accommodation" ? " They can now pay and send proof, which appears under Payments to check. Record cash under Accepted." : ""}`);
    } catch (decisionError) {
      setError(decisionError.message);
    }
    await load();
    setBusy(false);
  }

  const bookings = result?.bookings || [];
  const totalPages = result?.pagination.totalPages || 1;

  return (
    <section className="tms-panel tms-section-panel" id="booking-requests">
      <div className="tms-panel-heading">
        <div><h2>{title}</h2><p>{description}</p></div>
        <label className="booking-filter">
          <span className="visually-hidden">Show bookings</span>
          <select onChange={(event) => { setStatus(event.target.value); setPage(1); }} value={status}>
            <option value="pending">Waiting for an answer</option>
            <option value="payment_submitted">Payments to check</option>
            <option value="confirmed">Accepted</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
            <option value="all">All bookings</option>
          </select>
        </label>
      </div>
      {error && <p className="tms-inline-error" role="alert">{error}</p>}
      {notice && <p className="tms-inline-success" role="status"><Check size={15} />{notice}</p>}
      <div className="booking-requests">
        {bookings.map((booking) => (
          <article className="booking-request" key={`${booking.type}-${booking.id}`}>
            <div className="booking-request-heading">
              <strong>{booking.serviceName}</strong>
              <span className={`tms-status ${booking.status}`}>{booking.status === "confirmed" ? "accepted" : booking.status}</span>
            </div>
            <p>{dateLabel(booking.startsOn)}{booking.endsOn ? ` to ${dateLabel(booking.endsOn)}` : ""}, {plural(booking.guests, "guest")}</p>
            {booking.type === "accommodation" && <p>{roomSummary(booking)}. Total {formatPrice(booking.amount, booking.currency)}</p>}
            <p>{booking.touristName}, <a href={`mailto:${booking.touristEmail}`}>{booking.touristEmail}</a>{booking.touristPhone && <>, <a href={`tel:${booking.touristPhone}`}>{booking.touristPhone}</a></>}</p>
            {booking.specialRequests && <p>Request: {booking.specialRequests}</p>}
            <small>Reference {booking.code}</small>
            {booking.type === "accommodation" && !booking.isTest && ["pending", "confirmed"].includes(booking.status) && booking.paymentStatus === "not_charged" && (
              <p>{payToText(booking.payTo) ? `The traveller is told to pay to ${payToText(booking.payTo)}.` : `No number to pay to is saved for this property. ${booking.status === "pending" ? "Put it in your message, or ask" : "Ask"} the administrator to add it.`}</p>
            )}
            <StayPayment booking={booking} onSaved={(message) => { setError(""); setNotice(message); return load(); }} />
            {booking.status === "pending" && (
              <div className="booking-decision">
                {booking.type !== "tour" && <input aria-label={`Message to ${booking.touristName}`} maxLength={500} onChange={(event) => setNotes((current) => ({ ...current, [booking.id]: event.target.value }))} placeholder="Message to the traveller (optional)" value={notes[booking.id] || ""} />}
                <button className="tms-secondary-button" disabled={busy} onClick={() => decide(booking, "rejected")} type="button">Reject</button>
                <button className="tms-primary-button" disabled={busy} onClick={() => decide(booking, "confirmed")} type="button"><Check size={14} /> Accept</button>
              </div>
            )}
          </article>
        ))}
        {!bookings.length && <p className="tms-empty-message">{!result ? "Loading bookings…" : status === "pending" ? emptyText : "No bookings to show here."}</p>}
      </div>
      {totalPages > 1 && (
        <div className="booking-pages">
          <button className="tms-secondary-button" disabled={page <= 1} onClick={() => setPage(page - 1)} type="button">Previous</button>
          <span>Page {page} of {totalPages}</span>
          <button className="tms-secondary-button" disabled={page >= totalPages} onClick={() => setPage(page + 1)} type="button">Next</button>
        </div>
      )}
    </section>
  );
}
