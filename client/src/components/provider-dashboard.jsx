"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Banknote,
  BedDouble,
  CalendarDays,
  Check,
  Clock3,
  Compass,
  MapPin,
  MessageSquareText,
  PackageOpen,
  Pencil,
  Plus,
  Star,
  Users,
  X,
} from "lucide-react";
import { USER_ROLES } from "../lib/access-control";
import BookingRequests from "./booking-requests";
import DashboardPhotoUpload from "./dashboard-photo-upload";
import NewNotifications from "./new-notifications";
import TmsDashboardShell from "./tms-dashboard-shell";

const INCLUDED_OPTIONS = [
  "Local guide", "Transport", "Hotel pickup", "Meals", "Lunch", "Drinking water",
  "Entry fees", "National park fees", "Boat transfer", "Safety equipment",
  "Cultural experience", "Photography stops",
];
const blankPackage = {
  destinationId: "",
  title: "",
  slug: "",
  description: "",
  durationDays: "1",
  maxGroupSize: "8",
  price: "",
  currency: "SLE",
  startLocation: "",
  includes: [],
  customInclude: "",
  images: [],
  status: "draft",
};

function dateLabel(value) {
  return new Intl.DateTimeFormat("en-SL", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

function money(amount, currency) {
  return new Intl.NumberFormat("en-SL", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
}

export default function ProviderDashboard({ user }) {
  const [overview, setOverview] = useState(null);
  const [packages, setPackages] = useState([]);
  const [destinations, setDestinations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState(blankPackage);
  const [packageUploading, setPackageUploading] = useState(false);
  const [paymentBooking, setPaymentBooking] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("mobile_money");
  const [paymentReference, setPaymentReference] = useState("");
  const [checkinBooking, setCheckinBooking] = useState(null);
  const [visitorOrigin, setVisitorOrigin] = useState("domestic");

  const request = useCallback(async (url, options) => {
    const response = await fetch(url, { cache: "no-store", ...options });
    const result = await response.json();
    if (!response.ok) {
      const requestError = new Error(result.error || "The request could not be completed.");
      requestError.status = response.status;
      throw requestError;
    }
    return result;
  }, []);

  const refresh = useCallback(async () => {
    const [overviewData, packageData, destinationData] = await Promise.all([
      request("/api/dashboard/overview"),
      request("/api/provider/packages"),
      request("/api/destinations"),
    ]);
    setOverview(overviewData);
    setPackages(packageData.packages.map((item) => ({
      ...item,
      bookingCount: overviewData.packages.find((overviewPackage) => overviewPackage.id === item.id)?.bookingCount ?? 0,
    })));
    setDestinations(destinationData.destinations);
  }, [request]);

  useEffect(() => {
    let active = true;
    refresh()
      .catch((loadError) => { if (active) setError(loadError.message || "Could not load provider workspace."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  const upcoming = useMemo(() => (overview?.bookings || []).filter((booking) => (
    booking.status === "confirmed" && booking.tourDate >= new Date().toISOString().slice(0, 10)
  )), [overview]);

  function openEditor(packageItem) {
    setError("");
    setNotice("");
    setEditingId(packageItem?.id || "");
    setForm(packageItem ? {
      destinationId: packageItem.destinationId,
      title: packageItem.title,
      slug: packageItem.slug,
      description: packageItem.description,
      durationDays: String(packageItem.durationDays),
      maxGroupSize: String(packageItem.maxGroupSize),
      price: String(packageItem.price),
      currency: packageItem.currency,
      startLocation: packageItem.startLocation,
      includes: packageItem.includes || [],
      customInclude: "",
      images: packageItem.images || [],
      status: packageItem.status,
    } : { ...blankPackage, destinationId: destinations[0]?.id || "" });
    setEditorOpen(true);
  }

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    if (key === "title" && !editingId) {
      setForm((current) => ({
        ...current,
        title: value,
        slug: value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      }));
    }
  }

  async function savePackage(event) {
    event.preventDefault();
    if (packageUploading) {
      setError("Wait for the selected package photos to finish uploading before saving.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        ...form,
        durationDays: Number(form.durationDays),
        maxGroupSize: Number(form.maxGroupSize),
        price: Number(form.price),
      };
      const result = await request(editingId ? `/api/provider/packages/${editingId}` : "/api/provider/packages", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setPackages((current) => editingId
        ? current.map((item) => item.id === editingId ? result.package : item)
        : [result.package, ...current]);
      setEditorOpen(false);
      setNotice(editingId ? "Package updated." : "Package created.");
      await refresh();
    } catch (saveError) {
      setError(saveError.message || "Could not save this package.");
    } finally {
      setBusy(false);
    }
  }

  function toggleIncluded(item) {
    setForm((current) => ({
      ...current,
      includes: current.includes.includes(item)
        ? current.includes.filter((entry) => entry !== item)
        : [...current.includes, item],
    }));
  }

  function addCustomInclude() {
    const item = form.customInclude.trim();
    if (!item || form.includes.includes(item)) return;
    setForm((current) => ({ ...current, includes: [...current.includes, item], customInclude: "" }));
  }

  async function archivePackage(item) {
    if (!window.confirm(`Archive "${item.title}"? Existing bookings will remain in your records.`)) return;
    setBusy(true);
    setError("");
    try {
      await request(`/api/provider/packages/${item.id}`, { method: "DELETE" });
      setNotice("Package archived. Existing booking history is preserved.");
      await refresh();
    } catch (archiveError) {
      setError(archiveError.message || "Could not archive this package.");
    } finally {
      setBusy(false);
    }
  }

  async function updateBooking(booking, status) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(`/api/bookings/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setNotice(`Booking ${booking.code} ${status}.`);
      await refresh();
    } catch (actionError) {
      setError(actionError.message || "Could not update this booking.");
    } finally {
      setBusy(false);
    }
  }

  async function recordPayment(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await request(`/api/bookings/${paymentBooking.id}/payment`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "paid", method: paymentMethod, reference: paymentReference }),
      });
      setPaymentBooking(null);
      setPaymentReference("");
      setNotice(`Payment recorded for ${paymentBooking.code}.`);
      await refresh();
    } catch (paymentError) {
      setError(paymentError.message || "Could not record this payment.");
    } finally {
      setBusy(false);
    }
  }

  async function recordCheckin(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await request(`/api/bookings/${checkinBooking.id}/check-in`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorOrigin }),
      });
      setCheckinBooking(null);
      setNotice(`Visit recorded for ${checkinBooking.code}.`);
      await refresh();
    } catch (checkinError) {
      setError(checkinError.message || "Could not record this visit.");
    } finally {
      setBusy(false);
    }
  }

  const isHotelOfficer = user.role === USER_ROLES.accommodationManager;
  const navigation = [
    { id: "overview", label: "Overview", href: "#overview", icon: Compass },
    ...(isHotelOfficer ? [{ id: "booking-requests", label: "Room bookings", href: "#booking-requests", icon: BedDouble }] : []),
    { id: "packages", label: "Packages", href: "#packages", icon: PackageOpen },
    { id: "bookings", label: isHotelOfficer ? "Tour bookings" : "Bookings", href: "#bookings", icon: CalendarDays, count: overview?.metrics.pending_bookings },
    { id: "calendar", label: "Tour calendar", href: "#calendar", icon: Clock3 },
    { id: "reviews", label: "Customer reviews", href: "#reviews", icon: MessageSquareText },
  ];

  if (loading) return <div className="tms-loading"><span className="admin-spinner" /> Loading provider workspace…</div>;
  if (!overview) return <div className="tms-loading"><p className="tms-inline-error" role="alert">{error || "Could not load provider data."} <a href="/login">Sign in again</a></p></div>;

  return (
    <TmsDashboardShell active="overview" navigation={navigation} title="Provider dashboard" user={user}>
      {error && <p className="tms-inline-error" role="alert">{error}</p>}
      {notice && <p className="tms-inline-success" role="status"><Check size={15} />{notice}</p>}
      <NewNotifications />

      <section className="tms-stat-grid" id="overview">
        <article className="tms-stat-card"><span className="tms-stat-icon green"><PackageOpen size={18} /></span><span>Total packages</span><strong>{overview?.metrics.packages ?? 0}</strong><small>All statuses</small></article>
        <article className="tms-stat-card"><span className="tms-stat-icon blue"><CalendarDays size={18} /></span><span>Total bookings</span><strong>{overview?.metrics.bookings ?? 0}</strong><small>All tour requests</small></article>
        <article className="tms-stat-card"><span className="tms-stat-icon amber"><Clock3 size={18} /></span><span>Pending bookings</span><strong>{overview?.metrics.pending_bookings ?? 0}</strong><small>Need your response</small></article>
        <article className="tms-stat-card"><span className="tms-stat-icon blue"><Check size={18} /></span><span>Confirmed</span><strong>{overview?.metrics.confirmed_bookings ?? 0}</strong><small>Upcoming tours</small></article>
        <article className="tms-stat-card"><span className="tms-stat-icon green"><Users size={18} /></span><span>Completed tours</span><strong>{overview?.metrics.completed_bookings ?? 0}</strong><small>Visit check-ins recorded</small></article>
        <article className="tms-stat-card"><span className="tms-stat-icon amber"><Banknote size={18} /></span><span>Paid revenue</span><strong>{overview?.revenueByCurrency?.length ? overview.revenueByCurrency.map((entry) => `${entry.currency} ${entry.amount.toLocaleString("en-SL")}`).join(" · ") : "0"}</strong><small>Tracked separately by currency</small></article>
      </section>

      {isHotelOfficer && <BookingRequests
        description="Answer requests for the properties you are in charge of, and record payments for the ones you accepted."
        emptyText="No requests are waiting. New ones appear here once the administrator has put you in charge of a property."
        title="Room bookings"
      />}

      <section className="tms-panel tms-section-panel" id="packages">
        <div className="tms-panel-heading"><div><h2>Manage tour packages</h2><p>Create packages for published destinations and choose when they go live.</p></div><button className="tms-primary-button" onClick={() => openEditor()} type="button"><Plus size={16} /> Add package</button></div>
        <div className="tms-package-grid">
          {packages.map((item) => (
            <article className="tms-package-card" key={item.id}>
              {item.images?.[0] && <img alt={item.images[0].alt || item.title} className="tms-package-cover" src={item.images[0].url} />}
              <div className="tms-package-card-top"><span className={`tms-status ${item.status}`}>{item.status}</span><button aria-label={`Edit ${item.title}`} onClick={() => openEditor(item)} type="button"><Pencil size={15} /></button></div>
              <span className="tms-package-place"><MapPin size={14} />{item.destinationName}</span>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <div className="tms-package-meta"><span>{item.durationDays} {item.durationDays === 1 ? "day" : "days"}</span><span>{item.bookingCount} bookings</span><strong>{money(item.price, item.currency)}</strong></div>
              <div className="tms-package-card-actions"><button onClick={() => openEditor(item)} type="button">Edit details</button>{item.status === "draft" ? <span>Hidden from travellers</span> : <button className="is-danger" disabled={busy} onClick={() => archivePackage(item)} type="button">Archive</button>}</div>
            </article>
          ))}
          {!packages.length && <div className="tms-empty-card"><PackageOpen size={24} /><strong>Your first package starts here</strong><span>Add a destination-based experience to welcome travellers.</span><button className="tms-primary-button" onClick={() => openEditor()} type="button"><Plus size={15} /> Create a package</button></div>}
        </div>
      </section>

      <section className="tms-panel tms-section-panel" id="bookings">
        <div className="tms-panel-heading"><div><h2>{isHotelOfficer ? "Recent tour bookings" : "Recent bookings"}</h2><p>Confirm requests, collect payments offline and record completed visits.</p></div><span className="tms-panel-chip">{overview?.metrics.pending_bookings ?? 0} pending</span></div>
        <div className="tms-booking-list">
          {(overview?.bookings || []).map((booking) => (
            <article className="tms-booking-row" key={booking.id}>
              <div className="tms-booking-avatar">{booking.touristName?.slice(0, 1).toUpperCase() || "G"}</div>
              <div className="tms-booking-info"><strong>{booking.touristName} <span>· {booking.code}</span></strong><small>{booking.packageTitle} · {booking.destinationName}</small><small>{dateLabel(booking.tourDate)} · {booking.participants} traveller(s) · {money(booking.totalAmount, booking.currency)}</small></div>
              <span className={`tms-status ${booking.status}`}>{booking.status}</span>
              <div className="tms-booking-actions">
                {booking.status === "pending" && <><button className="tms-secondary-button" disabled={busy} onClick={() => updateBooking(booking, "rejected")} type="button">Decline</button><button className="tms-primary-button" disabled={busy} onClick={() => updateBooking(booking, "confirmed")} type="button"><Check size={14} /> Confirm</button></>}
                {["confirmed", "completed"].includes(booking.status) && booking.paymentStatus === "pending" && <button className="tms-secondary-button" onClick={() => setPaymentBooking(booking)} type="button"><Banknote size={14} /> Record payment</button>}
                {booking.status === "confirmed" && booking.tourDate <= new Date().toISOString().slice(0, 10) && <button className="tms-primary-button" onClick={() => setCheckinBooking(booking)} type="button"><Check size={14} /> Record visit</button>}
                {booking.paymentStatus === "paid" && <span className="tms-paid-label"><Check size={13} /> Paid</span>}
              </div>
            </article>
          ))}
          {!overview?.bookings?.length && <p className="tms-empty-message">Booking requests will appear here when travellers book your packages.</p>}
        </div>
      </section>

      <div className="tms-two-column">
        <section className="tms-panel tms-section-panel" id="calendar">
          <div className="tms-panel-heading"><div><h2>Upcoming tours</h2><p>Confirmed departures and guest counts.</p></div><CalendarDays size={18} /></div>
          <div className="tms-schedule-list">{upcoming.map((booking) => <div className="tms-schedule-row" key={booking.id}><span className="tms-schedule-date">{dateLabel(booking.tourDate)}</span><span><strong>{booking.packageTitle}</strong><small>{booking.destinationName} · {booking.touristName} · {booking.participants} guests</small></span><span className="tms-status confirmed">Confirmed</span></div>)}
            {!upcoming.length && <p className="tms-empty-message">Confirmed future tours will appear on your schedule.</p>}
          </div>
        </section>
        <section className="tms-panel tms-section-panel" id="reviews">
          <div className="tms-panel-heading"><div><h2>Customer reviews</h2><p>Feedback from completed experiences.</p></div><MessageSquareText size={18} /></div>
          <div className="tms-review-list">{(overview?.reviews || []).map((review) => <article className="tms-review-row" key={review.id}><div><strong>{review.tourist_name}</strong><small>{review.package_title} · {dateLabel(review.created_at)}</small></div><span className="tms-stars"><Star size={14} fill="currentColor" /> {review.rating}/5</span><p>{review.comment || "No written comment."}</p></article>)}
            {!overview?.reviews?.length && <p className="tms-empty-message">Reviews appear after a completed tour is rated by a traveller.</p>}
          </div>
        </section>
      </div>

      {editorOpen && (
        <div className="tms-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditorOpen(false); }}>
          <section aria-labelledby="package-editor-title" aria-modal="true" className="tms-modal" role="dialog">
            <div className="tms-modal-header"><div><h2 id="package-editor-title">{editingId ? "Edit package" : "Create a tour package"}</h2></div><button aria-label="Close" className="tms-icon-button" onClick={() => setEditorOpen(false)} type="button"><X size={18} /></button></div>
            <form className="tms-form-grid" onSubmit={savePackage}>
              <label>Destination<select onChange={(event) => updateField("destinationId", event.target.value)} required value={form.destinationId}><option value="">Select a published destination</option>{destinations.filter((destination) => destination.status === "published").map((destination) => <option key={destination.id} value={destination.id}>{destination.name} · {destination.district}</option>)}</select></label>
              <label>Package title<input maxLength={140} onChange={(event) => updateField("title", event.target.value)} required value={form.title} /></label>
              <label>Public URL slug<input maxLength={140} onChange={(event) => updateField("slug", event.target.value)} required value={form.slug} /></label>
              <label>Start location<input maxLength={160} onChange={(event) => updateField("startLocation", event.target.value)} required value={form.startLocation} /></label>
              <label>Duration (days)<input max="30" min="1" onChange={(event) => updateField("durationDays", event.target.value)} required type="number" value={form.durationDays} /></label>
              <label>Max group size<input max="100" min="1" onChange={(event) => updateField("maxGroupSize", event.target.value)} required type="number" value={form.maxGroupSize} /></label>
              <label>Price<input min="0" onChange={(event) => updateField("price", event.target.value)} required type="number" value={form.price} /></label>
              <label>Currency<select onChange={(event) => updateField("currency", event.target.value)} value={form.currency}>{["SLE", "USD", "EUR", "GBP"].map((currency) => <option key={currency}>{currency}</option>)}</select></label>
              <label className="tms-form-wide">Description<textarea maxLength={3000} minLength={20} onChange={(event) => updateField("description", event.target.value)} required rows={4} value={form.description} /></label>
              <div className="tms-form-wide tms-includes-field"><span className="tms-field-label">What’s included <small>Choose all that apply</small></span><details className="tms-multi-picker"><summary>{form.includes.length ? form.includes.join(", ") : "Select included services"}</summary><div className="tms-multi-options">{[...new Set([...INCLUDED_OPTIONS, ...form.includes])].map((item) => <label key={item}><input checked={form.includes.includes(item)} onChange={() => toggleIncluded(item)} type="checkbox" />{item}</label>)}</div></details></div>
              <div className="tms-form-wide tms-custom-includes"><label htmlFor="custom-package-inclusion">Add another included item <span className="tms-optional">optional</span></label><div><input id="custom-package-inclusion" maxLength={100} onChange={(event) => updateField("customInclude", event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addCustomInclude(); } }} placeholder="Add a custom service" value={form.customInclude} /><button className="tms-secondary-button" onClick={addCustomInclude} type="button">Add</button></div></div>
              <div className="tms-form-wide"><DashboardPhotoUpload images={form.images} label="Package photos" onChange={(images) => setForm((current) => ({ ...current, images }))} onUploadingChange={setPackageUploading} /></div>
              <label className="tms-form-wide">Publishing<select onChange={(event) => updateField("status", event.target.value)} value={form.status}><option value="draft">Draft — not public</option><option value="published">Published — available to travellers</option></select></label>
              <div className="tms-form-actions"><button className="tms-secondary-button" onClick={() => setEditorOpen(false)} type="button">Cancel</button><button className="tms-primary-button" disabled={busy || packageUploading || !destinations.length} type="submit">{busy ? "Saving…" : editingId ? "Save changes" : "Create package"}</button></div>
            </form>
          </section>
        </div>
      )}

      {paymentBooking && (
        <div className="tms-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPaymentBooking(null); }}>
          <section aria-labelledby="payment-title" aria-modal="true" className="tms-modal tms-small-modal" role="dialog">
            <div className="tms-modal-header"><div><h2 id="payment-title">Record payment</h2></div><button aria-label="Close" className="tms-icon-button" onClick={() => setPaymentBooking(null)} type="button"><X size={18} /></button></div>
            <p className="tms-modal-copy">Record a payment you have received outside Tour Salone. This does not process a charge.</p>
            <form className="tms-form-grid" onSubmit={recordPayment}>
              <label>Method<select onChange={(event) => setPaymentMethod(event.target.value)} value={paymentMethod}><option value="mobile_money">Mobile money</option><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></label>
              <label>Receipt / reference <span className="tms-optional">optional</span><input maxLength={120} onChange={(event) => setPaymentReference(event.target.value)} value={paymentReference} /></label>
              <div className="tms-form-actions"><button className="tms-secondary-button" onClick={() => setPaymentBooking(null)} type="button">Cancel</button><button className="tms-primary-button" disabled={busy} type="submit">Confirm payment</button></div>
            </form>
          </section>
        </div>
      )}

      {checkinBooking && (
        <div className="tms-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCheckinBooking(null); }}>
          <section aria-labelledby="checkin-title" aria-modal="true" className="tms-modal tms-small-modal" role="dialog">
            <div className="tms-modal-header"><div><h2 id="checkin-title">Record completed visit</h2></div><button aria-label="Close" className="tms-icon-button" onClick={() => setCheckinBooking(null)} type="button"><X size={18} /></button></div>
            <p className="tms-modal-copy">Confirm visitor origin at check-in. This entry contributes to the national tourism statistics.</p>
            <form className="tms-form-grid" onSubmit={recordCheckin}>
              <label className="tms-form-wide">Visitor origin<select onChange={(event) => setVisitorOrigin(event.target.value)} value={visitorOrigin}><option value="domestic">Domestic visitor</option><option value="international">International visitor</option></select></label>
              <div className="tms-form-actions"><button className="tms-secondary-button" onClick={() => setCheckinBooking(null)} type="button">Cancel</button><button className="tms-primary-button" disabled={busy} type="submit">Record visit</button></div>
            </form>
          </section>
        </div>
      )}
    </TmsDashboardShell>
  );
}
