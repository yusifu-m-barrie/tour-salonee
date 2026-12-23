"use client";

import { useEffect, useState } from "react";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Who changed a property's payment numbers, and when. Shows nothing until there is a change. */
export default function PaymentNumberHistory({ propertyId }) {
  const [changes, setChanges] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch(`/api/admin/properties/${propertyId}/payment-numbers`, { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load the payment number history.");
        if (active) setChanges(result.changes);
      } catch (loadError) {
        if (active) setError(loadError.message);
      }
    }
    load();
    return () => { active = false; };
  }, [propertyId]);

  if (error) return <p className="payment-number-history span-two" role="alert">{error}</p>;
  if (!changes.length) return null;
  return (
    <details className="payment-number-history span-two">
      <summary>Payment number history ({changes.length === 10 ? "last 10" : changes.length})</summary>
      <ul>{changes.map((change) => <li key={change.id}>{change.text}<small>{change.actorName}, {dateFormat.format(new Date(change.createdAt))}</small></li>)}</ul>
    </details>
  );
}
