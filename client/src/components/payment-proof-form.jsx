"use client";

import { useState } from "react";
import { Upload } from "lucide-react";
import { MAX_PROOF_BYTES, needsTransactionId, STAY_PAYMENT_METHODS } from "../lib/stay-payments";

/** Where a traveller sends the transaction ID and a picture of the payment for an accepted stay. */
export default function PaymentProofForm({ reservation, onSent }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    if (body.get("proof").size > MAX_PROOF_BYTES) {
      setError("The picture must be smaller than 5 MB.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/reservations/${reservation.id}/payment`, { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not send your proof of payment.");
      await onSent(`Proof of payment sent for ${reservation.code}. ${reservation.propertyName} will check it.`);
    } catch (sendError) {
      setError(sendError.message);
      setBusy(false);
    }
  }

  if (!open) {
    return <button className="tms-secondary-button payment-proof-open" onClick={() => setOpen(true)} type="button"><Upload size={14} /> Send proof of payment</button>;
  }

  return (
    <form className="payment-proof-form" onSubmit={submit}>
      <label>How you paid
        <select name="method">
          {Object.entries(STAY_PAYMENT_METHODS).filter(([value]) => needsTransactionId(value)).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Transaction ID<input autoComplete="off" maxLength={60} name="reference" required /></label>
      <label>Picture showing the transaction ID<input accept="image/jpeg,image/png,image/webp" name="proof" required type="file" /></label>
      <small>A screenshot or photo of the payment message, up to 5 MB. Only you, the hotel and the administrators can see it. If you pay cash, the hotel records it for you.</small>
      {error && <p className="tms-inline-error" role="alert">{error}</p>}
      <div>
        <button className="tms-secondary-button" disabled={busy} onClick={() => { setOpen(false); setError(""); }} type="button">Cancel</button>
        <button className="tms-primary-button" disabled={busy} type="submit">{busy ? "Sending…" : "Send"}</button>
      </div>
    </form>
  );
}
