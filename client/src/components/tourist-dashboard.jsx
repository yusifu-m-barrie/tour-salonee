"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CalendarDays,
  Check,
  Compass,
  Heart,
  MapPin,
  Plane,
  Star,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { roomSummary } from "./booking-requests";
import DashboardPhotoUpload from "./dashboard-photo-upload";
import { STAY_PAYMENT_METHODS } from "../lib/stay-payments";
import PaymentProofForm from "./payment-proof-form";
import TmsDashboardShell from "./tms-dashboard-shell";

const COUNTRIES = [
  "Sierra Leone", "Guinea", "Liberia", "Gambia", "Senegal", "Ghana", "Nigeria",
  "Côte d’Ivoire", "United Kingdom", "United States", "Canada", "France",
  "Germany", "Netherlands", "Spain", "Italy", "Portugal", "South Africa",
  "Kenya", "Australia", "Other",
];
function dateLabel(value) {
  return value
    ? new Intl.DateTimeFormat("en-SL", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value))
    : "Date not set";
}

function money(amount, currency) {
  return new Intl.NumberFormat("en-SL", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
}

export default function TouristDashboard({ user }) {
  const [data, setData] = useState(null);
  const [destinations, setDestinations] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [bookingPackage, setBookingPackage] = useState(null);
  const [bookingForm, setBookingForm] = useState({ tourDate: "", participants: "1", visitorOrigin: "domestic", specialRequests: "" });
  const [reviewBooking, setReviewBooking] = useState(null);
  const [reviewForm, setReviewForm] = useState({ rating: "5", comment: "" });
  const [profileForm, setProfileForm] = useState({ name: user?.name || "", phone: "", country: "Sierra Leone", avatarUrl: "" });
  const [avatarUploading, setAvatarUploading] = useState(false);

  const request = useCallback(async (url, options) => {
    const response = await fetch(url, { cache: "no-store", ...options });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "The request could not be completed.");
    return result;
  }, []);

  const refresh = useCallback(async () => {
    const [result, destinationData, reservationData] = await Promise.all([
      request("/api/dashboard/overview"),
      request("/api/destinations"),
      request("/api/reservations"),
    ]);
    setData(result);
    setDestinations(destinationData.destinations);
    setReservations(reservationData.reservations);
    setProfileForm({
      name: result.profile?.name || user?.name || "",
      phone: result.profile?.phone || "",
      country: result.profile?.country || "Sierra Leone",
      avatarUrl: result.profile?.avatarUrl || "",
    });
  }, [request, user?.name]);

  useEffect(() => {
    let active = true;
    refresh()
      .catch((loadError) => { if (active) setError(loadError.message || "Could not load your dashboard."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  const favoriteKeys = useMemo(() => new Set((data?.favorites || []).map((favorite) => (
    favorite.packageId ? `package:${favorite.packageId}` : `destination:${favorite.destinationId}`
  ))), [data]);

  const stayPayments = reservations.filter((stay) => ["paid", "refunded"].includes(stay.paymentStatus));
  const unreadCount = useMemo(() => (data?.notifications || []).filter((item) => !item.read_at).length, [data]);

  async function toggleFavorite(type, id) {
    setBusy(true);
    setError("");
    try {
      const saved = favoriteKeys.has(`${type}:${id}`);
      const result = await request(saved
        ? `/api/favorites?targetType=${type}&targetId=${encodeURIComponent(id)}`
        : "/api/favorites", saved
          ? { method: "DELETE" }
          : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetType: type, targetId: id }) });
      setNotice(saved ? "Removed from your saved list." : "Added to your saved list.");
      await refresh();
      return result;
    } catch (favoriteError) {
      setError(favoriteError.message || "Could not update your saved list.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  function startBooking(packageItem) {
    setError("");
    setNotice("");
    setBookingPackage(packageItem);
    setBookingForm({ tourDate: "", participants: "1", visitorOrigin: "domestic", specialRequests: "" });
  }

  async function submitBooking(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await request("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId: bookingPackage.id,
          ...bookingForm,
          participants: Number(bookingForm.participants),
        }),
      });
      setBookingPackage(null);
      setNotice(`Request ${result.booking.code} sent. The provider will confirm availability.`);
      await refresh();
    } catch (bookingError) {
      setError(bookingError.message || "Could not submit your booking request.");
    } finally {
      setBusy(false);
    }
  }

  async function saveReview(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await request(`/api/bookings/${reviewBooking.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: Number(reviewForm.rating), comment: reviewForm.comment }),
      });
      setReviewBooking(null);
      setNotice("Thank you — your review has been submitted.");
      await refresh();
    } catch (reviewError) {
      setError(reviewError.message || "Could not submit your review.");
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (avatarUploading) {
      setError("Wait for your profile photo to finish uploading before saving.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await request("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profileForm),
      });
      setNotice("Your profile has been updated.");
      setData((current) => ({
        ...current,
        profile: { ...current.profile, ...result.user.profile, name: result.user.name },
      }));
    } catch (profileError) {
      setError(profileError.message || "Could not update your profile.");
    } finally {
      setBusy(false);
    }
  }

  async function markNotificationsRead(id) {
    setBusy(true);
    setError("");
    try {
      await request("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { id } : { markAll: true }),
      });
      await refresh();
    } catch (notificationError) {
      setError(notificationError.message || "Could not update notifications.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelBooking(booking) {
    if (!window.confirm(`Cancel booking ${booking.code}?`)) return;
    setBusy(true);
    setError("");
    try {
      await request(`/api/bookings/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      setNotice(`Booking ${booking.code} cancelled.`);
      await refresh();
    } catch (cancelError) {
      setError(cancelError.message || "Could not cancel this booking.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelReservation(reservation) {
    if (!window.confirm(`Cancel booking ${reservation.code}?`)) return;
    setBusy(true);
    setError("");
    try {
      await request(`/api/reservations/${reservation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      setNotice(`Booking ${reservation.code} cancelled.`);
      await refresh();
    } catch (cancelError) {
      setError(cancelError.message || "Could not cancel this booking.");
    } finally {
      setBusy(false);
    }
  }

  const navigation = [
    { id: "overview", label: "My trips", href: "#overview", icon: Plane },
    { id: "bookings", label: "Bookings", href: "#bookings", icon: CalendarDays },
    { id: "discover", label: "Discover tours", href: "#discover", icon: Compass },
    { id: "saved", label: "Saved places", href: "#saved", icon: Heart },
    { id: "payments", label: "Payment history", href: "#payments", icon: Wallet },
    { id: "profile", label: "My profile", href: "#profile", icon: UserRound },
    { id: "notifications", label: "Notifications", href: "#notifications", icon: Bell, count: unreadCount },
  ];

  if (loading) return <div className="tms-loading"><span className="admin-spinner" /> Loading your travel dashboard…</div>;

  const bookings = data?.bookings || [];
  const upcoming = data?.upcomingTrips || [];
  return (
    <TmsDashboardShell active="overview" navigation={navigation} title="My travel dashboard" user={user}>
      {error && <p className="tms-inline-error" role="alert">{error}</p>}
      {notice && <p className="tms-inline-success" role="status"><Check size={15} />{notice}</p>}

      <section className="tms-stat-grid" id="overview">
        <article className="tms-stat-card"><span className="tms-stat-icon blue"><Plane size={18} /></span><span>Upcoming trips</span><strong>{upcoming.length + reservations.filter((reservation) => reservation.status === "confirmed" && (reservation.checkIn || reservation.visitDate) >= new Date().toISOString().slice(0, 10)).length}</strong><small>Confirmed adventures</small></article>
        <article className="tms-stat-card"><span className="tms-stat-icon amber"><Clock3Icon /></span><span>Awaiting confirmation</span><strong>{[...bookings, ...reservations].filter((booking) => booking.status === "pending").length}</strong><small>Requests not answered yet</small></article>
        <article className="tms-stat-card"><span className="tms-stat-icon green"><Heart size={18} /></span><span>Saved places</span><strong>{data?.favorites?.length ?? 0}</strong><small>Places and tour packages</small></article>
        <article className="tms-stat-card"><span className="tms-stat-icon amber"><Bell size={18} /></span><span>Unread updates</span><strong>{unreadCount}</strong><small>Booking and account alerts</small></article>
      </section>

      <section className="tms-panel tms-section-panel" id="bookings">
        <div className="tms-panel-heading"><div><h2>My bookings</h2><p>Your tours, hotel stays and visits, with the answer to each request.</p></div><span className="tms-panel-chip">{bookings.length + reservations.length} total</span></div>
        <div className="tms-booking-list">
          {bookings.map((booking) => (
            <article className="tms-booking-row tourist-booking-row" key={booking.id}>
              <span className="tms-stat-icon blue"><MapPin size={17} /></span>
              <div className="tms-booking-info"><strong>{booking.packageTitle} <span>· {booking.code}</span></strong><small>{booking.destinationName} · {booking.providerName}</small><small>{dateLabel(booking.tourDate)} · {booking.participants} traveller(s) · {money(booking.totalAmount, booking.currency)}</small></div>
              <span className={`tms-status ${booking.status}`}>{booking.status}</span>
              <div className="tms-booking-actions">
                {booking.status === "pending" && <button className="tms-secondary-button is-danger" disabled={busy} onClick={() => cancelBooking(booking)} type="button">Cancel request</button>}
                {booking.status === "completed" && !data.reviews?.some((review) => review.booking_code === booking.code) && <button className="tms-secondary-button" onClick={() => { setReviewBooking(booking); setReviewForm({ rating: "5", comment: "" }); }} type="button"><Star size={14} /> Write a review</button>}
              </div>
            </article>
          ))}
          {reservations.map((reservation) => (
            <article className="tms-booking-row tourist-booking-row" key={reservation.id}>
              <span className="tms-stat-icon green"><MapPin size={17} /></span>
              <div className="tms-booking-info">
                <strong>{reservation.propertyName || reservation.destinationName} <span>· {reservation.code}</span></strong>
                <small>{reservation.type === "accommodation" ? roomSummary({ ...reservation, startsOn: reservation.checkIn, endsOn: reservation.checkOut }) : `Destination visit${reservation.destinationDistrict ? ` · ${reservation.destinationDistrict}` : ""}`}</small>
                <small>
                  {reservation.type === "accommodation"
                    ? `${dateLabel(reservation.checkIn)} – ${dateLabel(reservation.checkOut)} · ${reservation.guests} guest(s) · ${money(reservation.totalAmount, reservation.currency)}`
                    : `${dateLabel(reservation.visitDate)} · ${reservation.guests} visitor(s) · No charge`}
                </small>
                {reservation.status === "pending" && <small>Waiting for an answer</small>}
                {["paid", "refunded"].includes(reservation.paymentStatus) && <small>{reservation.paymentStatus === "paid" ? "Paid" : "Refunded"}, {STAY_PAYMENT_METHODS[reservation.paymentMethod]}</small>}
                {reservation.decisionNote && <small className="booking-note">Message: {reservation.decisionNote}</small>}
                {reservation.paymentStatus === "submitted" && <small className="booking-note">Payment sent, waiting for the hotel to confirm it. Transaction ID {reservation.paymentReference}. <a href={`/api/reservations/${reservation.id}/payment/proof`} rel="noreferrer" target="_blank">View proof</a></small>}
                {reservation.paymentNote && <small className="booking-note">Payment not confirmed: {reservation.paymentNote}</small>}
                {reservation.type === "accommodation" && reservation.status === "confirmed" && reservation.paymentStatus === "not_charged" && !reservation.isTest && <PaymentProofForm onSent={(message) => { setNotice(message); return refresh(); }} reservation={reservation} />}
              </div>
              <span className={`tms-status ${reservation.status}`}>{reservation.status === "confirmed" ? "accepted" : reservation.status}</span>
              <div className="tms-booking-actions">
                {["pending", "confirmed"].includes(reservation.status) && (reservation.checkIn || reservation.visitDate) >= new Date().toISOString().slice(0, 10) && <button className="tms-secondary-button is-danger" disabled={busy} onClick={() => cancelReservation(reservation)} type="button">Cancel booking</button>}
              </div>
            </article>
          ))}
          {!bookings.length && !reservations.length && <div className="tms-empty-message">You have no bookings yet. Find a local experience below and start planning.</div>}
        </div>
      </section>

      <section className="tms-panel tms-section-panel" id="discover">
        <div className="tms-panel-heading"><div><h2>Discover local tours</h2><p>Request a booking directly from a verified service provider.</p></div><Compass size={18} /></div>
        <div className="tms-package-grid">
          {(data?.packages || []).map((item) => (
            <article className="tms-package-card tourist-package-card" key={item.id}>
              {item.images?.[0] && <img alt={item.images[0].alt || item.title} className="tms-package-cover" src={item.images[0].url} />}
              <div className="tms-package-card-top"><span className="tms-package-place"><MapPin size={14} />{item.destinationName}, {item.district}</span><button aria-label={`${favoriteKeys.has(`package:${item.id}`) ? "Remove" : "Save"} ${item.title}`} disabled={busy} onClick={() => toggleFavorite("package", item.id)} type="button"><Heart fill={favoriteKeys.has(`package:${item.id}`) ? "currentColor" : "none"} size={17} /></button></div>
              <h3>{item.title}</h3><p>{item.description}</p>
              <div className="tms-package-meta"><span>{item.durationDays} {item.durationDays === 1 ? "day" : "days"} · Up to {item.maxGroupSize}</span><strong>{money(item.price, item.currency)} <small>/ person</small></strong></div>
              <div className="tms-tour-provider">Hosted by {item.providerName}</div>
              <button className="tms-primary-button tms-full-button" onClick={() => startBooking(item)} type="button">Request to book</button>
            </article>
          ))}
          {!data?.packages?.length && <p className="tms-empty-message">There are no published tour packages at the moment. Check back soon.</p>}
        </div>
        <div className="tms-subsection-heading"><h3>Destinations to discover</h3></div>
        <div className="tms-destination-grid">{destinations.slice(0, 6).map((destination) => <article className="tms-destination-card" key={destination.id}>
          {destination.images?.[0] && <img alt={destination.images[0].alt || destination.name} className="tms-destination-cover" src={destination.images[0].url} />}
          <div className="tms-destination-card-heading"><span className="tms-package-place"><MapPin size={14} />{destination.district}</span><button aria-label={`${favoriteKeys.has(`destination:${destination.id}`) ? "Remove" : "Save"} ${destination.name}`} disabled={busy} onClick={() => toggleFavorite("destination", destination.id)} type="button"><Heart fill={favoriteKeys.has(`destination:${destination.id}`) ? "currentColor" : "none"} size={16} /></button></div>
          <h3>{destination.name}</h3><p>{destination.description}</p><small>{destination.visits} recorded visits</small>
        </article>)}
          {!destinations.length && <p className="tms-empty-message">Published destinations will appear here as they are added.</p>}
        </div>
      </section>

      <section className="tms-panel tms-section-panel" id="saved">
        <div className="tms-panel-heading"><div><h2>Saved places & experiences</h2><p>Keep the Sierra Leone destinations and tours you love in one place.</p></div><Heart size={18} /></div>
        <div className="tms-saved-grid">{(data?.favorites || []).map((favorite) => {
          const type = favorite.packageId ? "package" : "destination";
          const id = favorite.packageId || favorite.destinationId;
          return <article className="tms-saved-card" key={favorite.id}><span className="tms-stat-icon green"><Heart size={16} fill="currentColor" /></span><div><strong>{favorite.packageTitle || favorite.destinationName}</strong><small>{favorite.packageId ? `Tour package · ${favorite.destinationName || "Sierra Leone"}` : "Destination"}</small></div><button aria-label="Remove saved item" disabled={busy} onClick={() => toggleFavorite(type, id)} type="button"><X size={16} /></button></article>;
        })}{!data?.favorites?.length && <p className="tms-empty-message">Save an experience with the heart icon to build your shortlist.</p>}</div>
      </section>

      <div className="tms-two-column">
        <section className="tms-panel tms-section-panel" id="payments">
          <div className="tms-panel-heading"><div><h2>Payment history</h2><p>Payments are recorded by hotels and providers; Tour Salone does not process them online.</p></div><Wallet size={18} /></div>
          <div className="tms-table-wrap"><table className="tms-table"><thead><tr><th>Booking</th><th>Method / reference</th><th>Amount</th><th>Status</th></tr></thead><tbody>
            {(data?.payments || []).map((payment) => <tr key={payment.id}><td><strong>{payment.package_title}</strong><small>{payment.booking_code}</small></td><td>{payment.method || "—"}<small>{payment.reference || "No reference"}</small></td><td>{money(payment.amount, payment.currency)}</td><td><span className={`tms-status ${payment.status}`}>{payment.status}</span></td></tr>)}
            {stayPayments.map((stay) => <tr key={stay.id}><td><strong>{stay.propertyName}</strong><small>{stay.code}</small></td><td>{STAY_PAYMENT_METHODS[stay.paymentMethod]}<small>{stay.paymentReference || "No reference"}</small></td><td>{money(stay.totalAmount, stay.currency)}</td><td><span className={`tms-status ${stay.paymentStatus}`}>{stay.paymentStatus}</span></td></tr>)}
            {!data?.payments?.length && !stayPayments.length && <tr><td className="tms-table-empty" colSpan="4">No payment records yet.</td></tr>}
          </tbody></table></div>
        </section>
        <section className="tms-panel tms-section-panel" id="notifications">
          <div className="tms-panel-heading"><div><h2>Notifications</h2><p>Booking updates and important account information.</p></div>{unreadCount > 0 && <button className="tms-text-button" disabled={busy} onClick={() => markNotificationsRead()} type="button">Mark all read</button>}</div>
          <div className="tms-notification-list">{(data?.notifications || []).map((item) => <article className={`tms-notification-row ${item.read_at ? "" : "unread"}`} key={item.id}><span className="tms-notification-dot" /><div><strong>{item.title}</strong><p>{item.body}</p><small>{dateLabel(item.created_at)}</small></div>{!item.read_at && <button aria-label="Mark as read" disabled={busy} onClick={() => markNotificationsRead(item.id)} type="button"><Check size={15} /></button>}</article>)}
            {!data?.notifications?.length && <p className="tms-empty-message">You are all caught up. New updates will appear here.</p>}
          </div>
        </section>
      </div>

      <section className="tms-panel tms-section-panel" id="profile">
        <div className="tms-panel-heading"><div><h2>My profile</h2><p>Keep your contact information up to date for your providers.</p></div><UserRound size={18} /></div>
        <form className="tms-profile-form" onSubmit={saveProfile}>
          <label>Full name<input autoComplete="name" maxLength={80} minLength={2} onChange={(event) => setProfileForm({ ...profileForm, name: event.target.value })} required value={profileForm.name} /></label>
          <label>Email address<input disabled value={user?.email || ""} /></label>
          <label>Phone<input autoComplete="tel" maxLength={40} onChange={(event) => setProfileForm({ ...profileForm, phone: event.target.value })} value={profileForm.phone} /></label>
          <label>Country<select onChange={(event) => setProfileForm({ ...profileForm, country: event.target.value })} value={profileForm.country}>{COUNTRIES.map((country) => <option key={country}>{country}</option>)}</select></label>
          <div className="tms-profile-photo"><DashboardPhotoUpload images={profileForm.avatarUrl ? [{ url: profileForm.avatarUrl, alt: `${profileForm.name} profile photo` }] : []} label="Profile photo" max={1} onChange={(images) => setProfileForm((current) => ({ ...current, avatarUrl: images[0]?.url || "" }))} onUploadingChange={setAvatarUploading} replace /></div>
          <button className="tms-primary-button" disabled={busy || avatarUploading} type="submit">{busy ? "Saving…" : "Save profile"}</button>
        </form>
      </section>

      {bookingPackage && (
        <div className="tms-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setBookingPackage(null); }}>
          <section aria-labelledby="tour-booking-title" aria-modal="true" className="tms-modal" role="dialog">
            <div className="tms-modal-header"><div><h2 id="tour-booking-title">{bookingPackage.title}</h2></div><button aria-label="Close" className="tms-icon-button" onClick={() => setBookingPackage(null)} type="button"><X size={18} /></button></div>
            <p className="tms-modal-copy">Your request is not a confirmed booking. The provider will review availability and respond.</p>
            <form className="tms-form-grid" onSubmit={submitBooking}>
              <label>Preferred date<input min={new Date().toISOString().slice(0, 10)} onChange={(event) => setBookingForm({ ...bookingForm, tourDate: event.target.value })} required type="date" value={bookingForm.tourDate} /></label>
              <label>Travellers<input max={bookingPackage.maxGroupSize} min="1" onChange={(event) => setBookingForm({ ...bookingForm, participants: event.target.value })} required type="number" value={bookingForm.participants} /></label>
              <label className="tms-form-wide">Visitor origin<select onChange={(event) => setBookingForm({ ...bookingForm, visitorOrigin: event.target.value })} value={bookingForm.visitorOrigin}><option value="domestic">Domestic visitor</option><option value="international">International visitor</option></select></label>
              <label className="tms-form-wide">Special requests <span className="tms-optional">optional</span><textarea maxLength={1000} onChange={(event) => setBookingForm({ ...bookingForm, specialRequests: event.target.value })} rows={3} value={bookingForm.specialRequests} /></label>
              <div className="tms-form-total"><span>Estimated total</span><strong>{money(bookingPackage.price * Number(bookingForm.participants || 0), bookingPackage.currency)}</strong></div>
              <div className="tms-form-actions"><button className="tms-secondary-button" onClick={() => setBookingPackage(null)} type="button">Cancel</button><button className="tms-primary-button" disabled={busy} type="submit">{busy ? "Sending…" : "Send booking request"}</button></div>
            </form>
          </section>
        </div>
      )}

      {reviewBooking && (
        <div className="tms-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setReviewBooking(null); }}>
          <section aria-labelledby="review-title" aria-modal="true" className="tms-modal tms-small-modal" role="dialog">
            <div className="tms-modal-header"><div><h2 id="review-title">Review your tour</h2></div><button aria-label="Close" className="tms-icon-button" onClick={() => setReviewBooking(null)} type="button"><X size={18} /></button></div>
            <form className="tms-form-grid" onSubmit={saveReview}>
              <label className="tms-form-wide">Your rating<select onChange={(event) => setReviewForm({ ...reviewForm, rating: event.target.value })} value={reviewForm.rating}><option value="5">5 — Excellent</option><option value="4">4 — Very good</option><option value="3">3 — Good</option><option value="2">2 — Fair</option><option value="1">1 — Poor</option></select></label>
              <label className="tms-form-wide">Your review<textarea maxLength={1500} onChange={(event) => setReviewForm({ ...reviewForm, comment: event.target.value })} rows={4} value={reviewForm.comment} /></label>
              <div className="tms-form-actions"><button className="tms-secondary-button" onClick={() => setReviewBooking(null)} type="button">Cancel</button><button className="tms-primary-button" disabled={busy} type="submit">Submit review</button></div>
            </form>
          </section>
        </div>
      )}
    </TmsDashboardShell>
  );
}

function Clock3Icon() {
  return <CalendarDays size={18} />;
}
