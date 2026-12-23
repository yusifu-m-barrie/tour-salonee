"use client";

import { useState } from "react";
import { Banknote, Check } from "lucide-react";
import { formatPrice } from "../data/format-price";
import { needsTransactionId, STAY_PAYMENT_METHODS } from "../lib/stay-payments";

/** Payment for one hotel booking: what was paid, or the form for recording it. */
export default function StayPayment({ booking, onSaved }) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState("orange_money");
  const [reference, setReference] = useState("");
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (booking.type !== "accommodation" || booking.isTest) return null;

  async function save(payment, message) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/reservations/${booking.id}/payment`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payment),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not record this payment.");
      setOpen(false);
      setDeclining(false);
      await onSaved(message);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    save({ status: "paid", method, reference }, `Payment recorded for ${booking.code}.`);
  }

  function refund() {
    if (!window.confirm(`Have you given ${formatPrice(booking.amount, booking.currency)} back to ${booking.touristName}? This marks booking ${booking.code} as refunded.`)) return;
    save({ status: "refunded" }, `Refund recorded for ${booking.code}.`);
  }

  function decline(event) {
    event.preventDefault();
    save({ status: "declined", note, reference: booking.paymentReference }, `Payment for ${booking.code} rejected. ${booking.touristName} can send it again.`);
  }

  const submitted = booking.paymentStatus === "submitted";
  const proofUrl = `/api/reservations/${booking.id}/payment/proof`;
  const recorded = booking.paymentStatus === "paid" || booking.paymentStatus === "refunded";
  const mobile = needsTransactionId(method);

  return (
    <div className="stay-payment">
      {submitted && (
        <>
          <p><strong>Payment to check</strong>, {STAY_PAYMENT_METHODS[booking.paymentMethod]}, transaction ID {booking.paymentReference}</p>
          <a className="payment-proof" href={proofUrl} rel="noreferrer" target="_blank">
            {/* A private image, so it is loaded directly and never optimised or cached. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt={`Proof of payment from ${booking.touristName}. Opens full size.`} loading="lazy" src={proofUrl} />
          </a>
          {declining ? (
            <form className="booking-decision" onSubmit={decline}>
              <input aria-label="What is wrong with the payment" maxLength={300} onChange={(event) => setNote(event.target.value)} placeholder="What is wrong, such as: money not received" required value={note} />
              <button className="tms-secondary-button" disabled={busy} onClick={() => setDeclining(false)} type="button">Cancel</button>
              <button className="tms-primary-button" disabled={busy} type="submit">Reject payment</button>
            </form>
          ) : (
            <div className="booking-decision">
              <button className="tms-secondary-button" disabled={busy} onClick={() => setDeclining(true)} type="button">Reject payment</button>
              <button className="tms-primary-button" disabled={busy} onClick={() => save({ status: "confirmed", reference: booking.paymentReference }, `Payment confirmed for ${booking.code}.`)} type="button"><Check size={14} /> Confirm {formatPrice(booking.amount, booking.currency)} received</button>
            </div>
          )}
        </>
      )}
      {recorded && (
        <p>
          <strong>{booking.paymentStatus === "paid" ? "Paid" : "Refunded"}</strong>, {STAY_PAYMENT_METHODS[booking.paymentMethod]}
          {booking.paymentReference && <>, {needsTransactionId(booking.paymentMethod) ? "transaction ID" : "receipt"} {booking.paymentReference}</>}
          {booking.hasProof && needsTransactionId(booking.paymentMethod) && <>, <a href={proofUrl} rel="noreferrer" target="_blank">view proof</a></>}
        </p>
      )}
      {booking.paymentStatus === "paid" && <button className="tms-secondary-button" disabled={busy} onClick={refund} type="button">Mark as refunded</button>}
      {!recorded && !submitted && booking.status === "confirmed" && !open && (
        <button className="tms-secondary-button" onClick={() => setOpen(true)} type="button"><Banknote size={14} /> Record payment</button>
      )}
      {!recorded && !submitted && open && (
        <form className="booking-decision" onSubmit={submit}>
          <select aria-label="Payment method" onChange={(event) => setMethod(event.target.value)} value={method}>
            {Object.entries(STAY_PAYMENT_METHODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <input
            aria-label={mobile ? "Transaction ID" : "Receipt number (optional)"}
            maxLength={60}
            onChange={(event) => setReference(event.target.value)}
            placeholder={mobile ? "Transaction ID" : "Receipt number (optional)"}
            required={mobile}
            value={reference}
          />
          <button className="tms-secondary-button" disabled={busy} onClick={() => { setOpen(false); setError(""); }} type="button">Cancel</button>
          <button className="tms-primary-button" disabled={busy} type="submit"><Check size={14} /> Confirm {formatPrice(booking.amount, booking.currency)} received</button>
        </form>
      )}
      {error && <p className="tms-inline-error" role="alert">{error}</p>}
    </div>
  );
}
