"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Unread notifications for staff and providers. Takes no space when there are none. */
export default function NewNotifications() {
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load(isActive = () => true) {
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load notifications.");
      if (!isActive()) return;
      setItems(result.notifications);
      setUnread(result.unread);
    } catch (loadError) {
      if (isActive()) setError(loadError.message);
    }
  }

  useEffect(() => {
    let active = true;
    load(() => active);
    return () => { active = false; };
  }, []);

  async function markRead(change) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update notifications.");
      await load();
    } catch (updateError) {
      setError(updateError.message);
    } finally {
      setBusy(false);
    }
  }

  if (!items.length) return error ? <p className="tms-inline-error" role="alert">{error}</p> : null;

  return (
    <section className="tms-panel tms-section-panel" id="notifications">
      <div className="tms-panel-heading">
        <div><h2>New notifications ({unread})</h2></div>
        <button className="tms-text-button" disabled={busy} onClick={() => markRead({ markAll: true })} type="button">Mark all read</button>
      </div>
      {error && <p className="tms-inline-error" role="alert">{error}</p>}
      <div className="tms-notification-list">
        {items.map((item) => (
          <article className="tms-notification-row unread" key={item.id}>
            <span className="tms-notification-dot" />
            <div><strong>{item.title}</strong><p>{item.body}</p><small>{dateFormat.format(new Date(item.createdAt))}</small></div>
            <button aria-label={`Mark as read: ${item.body}`} disabled={busy} onClick={() => markRead({ id: item.id })} type="button"><Check size={15} /></button>
          </article>
        ))}
      </div>
    </section>
  );
}
