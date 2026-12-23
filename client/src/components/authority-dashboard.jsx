"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PLACE_CATEGORIES } from "../data/places";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  BellRing,
  Building2,
  CalendarDays,
  Check,
  ClipboardCheck,
  Compass,
  Globe2,
  Map,
  MapPin,
  Megaphone,
  Pencil,
  Plus,
  Users,
  X,
} from "lucide-react";
import { AUTHORITY_ACCESS_ROLES, USER_ROLES } from "../lib/access-control";
import BookingRequests from "./booking-requests";
import DashboardPhotoUpload from "./dashboard-photo-upload";
import NewNotifications from "./new-notifications";
import TmsDashboardShell from "./tms-dashboard-shell";

const DISTRICTS = [
  "Bo", "Bombali", "Bonthe", "Falaba", "Kailahun", "Kambia", "Karene",
  "Kenema", "Koinadugu", "Kono", "Moyamba", "Port Loko", "Pujehun",
  "Tonkolili", "Western Area Rural", "Western Area Urban",
];
const blankDestination = { name: "", slug: "", district: "", category: "beach", description: "", imageUrl: "", images: [], status: "draft", featured: false };
const blankAnnouncement = { title: "", body: "", audience: "all", status: "draft" };

function monthLabel(value) {
  return value ? new Intl.DateTimeFormat("en-SL", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value)) : "";
}

function displayLabel(value) {
  return String(value || "").replaceAll("_", " ");
}

export default function AuthorityDashboard() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [overview, setOverview] = useState(null);
  const [destinations, setDestinations] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [destinationOpen, setDestinationOpen] = useState(false);
  const [destinationId, setDestinationId] = useState("");
  const [destinationForm, setDestinationForm] = useState(blankDestination);
  const [destinationUploading, setDestinationUploading] = useState(false);
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [announcementId, setAnnouncementId] = useState("");
  const [announcementForm, setAnnouncementForm] = useState(blankAnnouncement);
  const [reviewNote, setReviewNote] = useState({});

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

  const refresh = useCallback(async (account) => {
    const paths = [
      request("/api/dashboard/overview"),
      request("/api/destinations"),
      request("/api/announcements"),
    ];
    if (account?.role === USER_ROLES.authorityAdmin || account?.role === USER_ROLES.superAdmin) {
      paths.push(request("/api/admin/provider-applications"));
    }
    const [overviewData, destinationData, announcementData, applicationData] = await Promise.all(paths);
    setOverview(overviewData);
    setDestinations(destinationData.destinations);
    setAnnouncements(announcementData.announcements);
    if (applicationData) setApplications(applicationData.applications);
  }, [request]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const session = await request("/api/auth/session");
        const account = session.user;
        if (!AUTHORITY_ACCESS_ROLES.includes(account.role)) {
          router.replace(account.role === USER_ROLES.superAdmin || account.role === USER_ROLES.authorityAdmin ? "/admin" : "/workspace");
          return;
        }
        if (account.status !== "active") {
          router.replace("/workspace");
          return;
        }
        if (active) setUser(account);
        await refresh(account);
      } catch (loadError) {
        if (loadError.status === 401) {
          router.replace("/login");
          return;
        }
        if (active) setError(loadError.message || "Could not load the authority dashboard.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [refresh, request, router]);

  const monthlyMax = useMemo(() => Math.max(1, ...(overview?.monthlyVisits || []).map((item) => Number(item.count))), [overview]);
  const districtMax = useMemo(() => Math.max(1, ...(overview?.districtVisits || []).map((item) => Number(item.visits))), [overview]);
  const registrationMax = useMemo(() => Math.max(1, ...(overview?.businessRegistrations || []).map((item) => Number(item.count))), [overview]);

  function openDestination(destination) {
    setDestinationId(destination?.id || "");
    setDestinationForm(destination ? {
      name: destination.name,
      slug: destination.slug,
      district: destination.district,
      category: destination.category,
      description: destination.description,
      imageUrl: destination.imageUrl || "",
      images: destination.images || (destination.imageUrl ? [{ url: destination.imageUrl, alt: destination.name }] : []),
      status: destination.status,
      featured: destination.featured,
    } : { ...blankDestination });
    setDestinationOpen(true);
  }

  function updateDestinationField(key, value) {
    setDestinationForm((current) => ({ ...current, [key]: value }));
    if (key === "name" && !destinationId) {
      setDestinationForm((current) => ({
        ...current,
        name: value,
        slug: value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      }));
    }
  }

  async function saveDestination(event) {
    event.preventDefault();
    if (destinationUploading) {
      setError("Wait for the selected destination photos to finish uploading before saving.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await request(destinationId ? `/api/destinations/${destinationId}` : "/api/destinations", {
        method: destinationId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...destinationForm, imageUrl: destinationForm.images[0]?.url || "" }),
      });
      setNotice(destinationId ? "Destination updated." : "Destination created.");
      setDestinationOpen(false);
      await refresh(user);
      if (result.destination) setDestinations((current) => current.map((item) => item.id === result.destination.id ? result.destination : item));
    } catch (saveError) {
      setError(saveError.message || "Could not save this destination.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteDestination(destination) {
    if (!window.confirm(`Archive "${destination.name}"?`)) return;
    setBusy(true);
    setError("");
    try {
      await request(`/api/destinations/${destination.id}`, { method: "DELETE" });
      setNotice("Destination archived.");
      await refresh(user);
    } catch (deleteError) {
      setError(deleteError.message || "Could not archive this destination.");
    } finally {
      setBusy(false);
    }
  }

  function openAnnouncement(announcement) {
    setAnnouncementId(announcement?.id || "");
    setAnnouncementForm(announcement ? {
      title: announcement.title,
      body: announcement.body,
      audience: announcement.audience,
      status: announcement.status,
    } : { ...blankAnnouncement });
    setAnnouncementOpen(true);
  }

  async function saveAnnouncement(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await request(announcementId ? `/api/announcements/${announcementId}` : "/api/announcements", {
        method: announcementId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(announcementForm),
      });
      setAnnouncementOpen(false);
      setNotice(announcementForm.status === "published" ? "Announcement published." : "Announcement saved as a draft.");
      await refresh(user);
    } catch (saveError) {
      setError(saveError.message || "Could not save this announcement.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteAnnouncement(announcement) {
    if (!window.confirm(`Delete "${announcement.title}"?`)) return;
    setBusy(true);
    setError("");
    try {
      await request(`/api/announcements/${announcement.id}`, { method: "DELETE" });
      setNotice("Announcement deleted.");
      await refresh(user);
    } catch (deleteError) {
      setError(deleteError.message || "Could not delete this announcement.");
    } finally {
      setBusy(false);
    }
  }

  async function decideApplication(application, decision) {
    setBusy(true);
    setError("");
    try {
      await request("/api/admin/provider-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: application.id,
          decision,
          reviewNote: reviewNote[application.id] || "",
        }),
      });
      setNotice(`Application ${decision}.`);
      await refresh(user);
    } catch (decisionError) {
      setError(decisionError.message || "Could not review this application.");
    } finally {
      setBusy(false);
    }
  }

  function exportVisits() {
    const rows = [
      ["District", "Recorded visits"],
      ...(overview?.districtVisits || []).map((item) => [item.district, item.visits]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "tour-salone-district-visits.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const canReviewApplications = user?.role === USER_ROLES.authorityAdmin || user?.role === USER_ROLES.superAdmin;
  const navigation = [
    { id: "overview", label: "Overview", href: "#overview", icon: Compass },
    { id: "booking-requests", label: "Bookings", href: "#booking-requests", icon: CalendarDays },
    { id: "destinations", label: "Destinations", href: "#destinations", icon: Map },
    ...(canReviewApplications && applications.length ? [{ id: "approvals", label: "Business approvals", href: "#approvals", icon: ClipboardCheck, count: applications.length }] : []),
    { id: "announcements", label: "Announcements", href: "#announcements", icon: Megaphone },
    { id: "reports", label: "Tourism reports", href: "#reports", icon: Globe2 },
  ];

  if (loading) return <div className="tms-loading"><span className="admin-spinner" /> Loading authority workspace…</div>;
  if (!overview) return <div className="tms-loading"><p className="tms-inline-error" role="alert">{error || "Could not load authority data."}</p></div>;

  return (
    <TmsDashboardShell active="overview" navigation={navigation} title="Tourism insights" user={user} toolbar={<button className="tms-secondary-button" onClick={exportVisits} type="button"><ArrowUpRight size={15} /> Export district report</button>}>
      {error && <p className="tms-inline-error" role="alert">{error}</p>}
      {notice && <p className="tms-inline-success" role="status"><Check size={15} />{notice}</p>}
      <NewNotifications />

      <section className="tms-stat-grid" id="overview">
        <article className="tms-stat-card"><span className="tms-stat-icon green"><Map size={18} /></span><span>Tourist destinations</span><strong>{overview?.metrics.destinations ?? 0}</strong><small>Published destinations</small></article>
        <article className="tms-stat-card"><span className="tms-stat-icon blue"><Building2 size={18} /></span><span>Tourism businesses</span><strong>{overview?.metrics.businesses ?? 0}</strong><small>Active registered providers</small></article>
        <article className="tms-stat-card"><span className="tms-stat-icon amber"><Users size={18} /></span><span>Total tourist visits</span><strong>{overview?.metrics.visits ?? 0}</strong><small>Provider-recorded check-ins</small></article>
        <article className="tms-stat-card"><span className="tms-stat-icon blue"><MapPin size={18} /></span><span>Domestic visits</span><strong>{overview?.metrics.domestic_visits ?? 0}</strong><small>Visitors from Sierra Leone</small></article>
        <article className="tms-stat-card"><span className="tms-stat-icon green"><Globe2 size={18} /></span><span>International visits</span><strong>{overview?.metrics.international_visits ?? 0}</strong><small>Visitors from abroad</small></article>
        <article className="tms-stat-card"><span className="tms-stat-icon amber"><ClipboardCheck size={18} /></span><span>Pending registrations</span><strong>{overview?.metrics.pending_registrations ?? 0}</strong><small>Provider applications</small></article>
      </section>

      <BookingRequests
        description={canReviewApplications ? "Accept or reject hotel stays, visits and tours." : "Accept or reject requests to visit a destination."}
        emptyText="No requests are waiting for an answer."
        title="Booking requests"
      />

      <div className="tms-two-column tms-authority-charts" id="reports">
        <section className="tms-panel tms-section-panel">
          <div className="tms-panel-heading"><div><h2>Visits by month</h2><p>Recorded tourist check-ins for the last six months.</p></div><Globe2 size={18} /></div>
          <div className="tms-bar-chart" role="img" aria-label="Tourist visits by month">{(overview?.monthlyVisits || []).map((item) => <div className="tms-bar-column" key={item.label}><strong>{item.count}</strong><span style={{ height: `${Math.max(4, Number(item.count) / monthlyMax * 100)}%` }} /><small>{item.label}</small></div>)}</div>
        </section>
        <section className="tms-panel tms-section-panel">
          <div className="tms-panel-heading"><div><h2>Visits by district</h2><p>Check-ins grouped by destination district.</p></div><MapPin size={18} /></div>
          <div className="tms-horizontal-bars">{(overview?.districtVisits || []).map((item) => <div className="tms-horizontal-bar" key={item.district}><span>{item.district}</span><div><i style={{ width: `${Number(item.visits) / districtMax * 100}%` }} /></div><strong>{item.visits}</strong></div>)}</div>
        </section>
      </div>

      <section className="tms-panel tms-section-panel">
        <div className="tms-panel-heading"><div><h2>Popular destinations</h2><p>Places with the most completed provider check-ins.</p></div><MapPin size={18} /></div>
        <div className="tms-popular-grid">{(overview?.popularDestinations || []).map((item, index) => <article className="tms-popular-card" key={item.id}><span className="tms-popular-rank">{index + 1}</span><div><strong>{item.name}</strong><small>{item.district}</small></div><b>{item.visits} <small>visits</small></b></article>)}
          {!overview?.popularDestinations?.length && <p className="tms-empty-message">Popular destinations will appear after the first visit check-ins.</p>}
        </div>
      </section>

      {canReviewApplications && applications.length > 0 && <section className="tms-panel tms-section-panel" id="approvals">
        <div className="tms-panel-heading"><div><h2>Pending business approvals</h2><p>Review applications before provider accounts can publish services.</p></div><span className="tms-panel-chip">{applications.length} awaiting review</span></div>
        <div className="tms-application-list">{applications.map((application) => <article className="tms-application-card" key={application.id}><div className="tms-application-heading"><span className="tms-stat-icon blue"><Building2 size={17} /></span><div><strong>{application.organizationName || application.name}</strong><small>{application.roleLabel} · {application.name}</small></div><time>{monthLabel(application.createdAt)}</time></div><p>{application.applicationNote || "No application note provided."}</p><small>{application.email} · {application.phone || "No phone provided"}</small><label>Review note<textarea maxLength={1000} onChange={(event) => setReviewNote({ ...reviewNote, [application.id]: event.target.value })} placeholder="Optional note for the applicant" value={reviewNote[application.id] || ""} /></label><div className="tms-application-actions"><button className="tms-secondary-button is-danger" disabled={busy} onClick={() => decideApplication(application, "rejected")} type="button">Reject</button><button className="tms-primary-button" disabled={busy} onClick={() => decideApplication(application, "approved")} type="button"><Check size={14} /> Approve provider</button></div></article>)}
        </div>
      </section>}

      <section className="tms-panel tms-section-panel" id="destinations">
        <div className="tms-panel-heading"><div><h2>Manage destinations</h2><p>Maintain the published destinations used by local providers.</p></div><button className="tms-primary-button" onClick={() => openDestination()} type="button"><Plus size={15} /> Add destination</button></div>
        <div className="tms-table-wrap"><table className="tms-table"><thead><tr><th>Destination</th><th>District</th><th>Visits</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {destinations.map((destination) => <tr key={destination.id}><td><span className="tms-destination-table-cell">{destination.images?.[0] && <img alt="" src={destination.images[0].url} />}<span><strong>{destination.name}</strong><small>/{destination.slug}</small></span></span></td><td>{destination.district}</td><td>{destination.visits}</td><td><span className={`tms-status ${destination.status}`}>{destination.status}</span></td><td className="tms-table-actions"><button aria-label={`Edit ${destination.name}`} onClick={() => openDestination(destination)} type="button"><Pencil size={14} /></button><button aria-label={`Archive ${destination.name}`} className="is-danger" disabled={busy} onClick={() => deleteDestination(destination)} type="button"><X size={15} /></button></td></tr>)}
          {!destinations.length && <tr><td className="tms-table-empty" colSpan="5">No destinations created yet.</td></tr>}
        </tbody></table></div>
      </section>

      <div className="tms-two-column">
        <section className="tms-panel tms-section-panel">
          <div className="tms-panel-heading"><div><h2>Business registrations</h2><p>Provider applications submitted each month.</p></div><Building2 size={18} /></div>
          <div className="tms-bar-chart compact-chart" role="img" aria-label="Business registrations by month">{(overview?.businessRegistrations || []).map((item) => <div className="tms-bar-column" key={item.label}><strong>{item.count}</strong><span style={{ height: `${Math.max(4, Number(item.count) / registrationMax * 100)}%` }} /><small>{item.label}</small></div>)}</div>
        </section>
        <section className="tms-panel tms-section-panel" id="announcements">
          <div className="tms-panel-heading"><div><h2>Tourism announcements</h2><p>Publish updates for travellers and local businesses.</p></div><button className="tms-primary-button" onClick={() => openAnnouncement()} type="button"><Plus size={15} /> New announcement</button></div>
          <div className="tms-announcement-list">{announcements.map((announcement) => <article className="tms-announcement-card" key={announcement.id}><div><span className={`tms-status ${announcement.status}`}>{announcement.status}</span><small>{displayLabel(announcement.audience)} · {monthLabel(announcement.published_at || announcement.created_at)}</small></div><h3>{announcement.title}</h3><p>{announcement.body}</p><div className="tms-announcement-actions"><button onClick={() => openAnnouncement(announcement)} type="button"><Pencil size={14} /> Edit</button><button className="is-danger" disabled={busy} onClick={() => deleteAnnouncement(announcement)} type="button"><X size={14} /> Delete</button></div></article>)}
            {!announcements.length && <div className="tms-empty-message"><BellRing size={18} /> No announcements published or drafted yet.</div>}
          </div>
        </section>
      </div>

      {destinationOpen && <div className="tms-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDestinationOpen(false); }}><section aria-labelledby="destination-title" aria-modal="true" className="tms-modal" role="dialog"><div className="tms-modal-header"><div><h2 id="destination-title">{destinationId ? "Edit destination" : "Add destination"}</h2></div><button aria-label="Close" className="tms-icon-button" onClick={() => setDestinationOpen(false)} type="button"><X size={18} /></button></div>
        <form className="tms-form-grid" onSubmit={saveDestination}>
          <label>Destination name<input maxLength={120} onChange={(event) => updateDestinationField("name", event.target.value)} required value={destinationForm.name} /></label>
          <label>URL slug<input maxLength={120} onChange={(event) => updateDestinationField("slug", event.target.value)} required value={destinationForm.slug} /></label>
          <label>District<select onChange={(event) => updateDestinationField("district", event.target.value)} required value={destinationForm.district}><option value="">Select a district</option>{DISTRICTS.map((district) => <option key={district}>{district}</option>)}</select></label>
          <label>Type of place<select onChange={(event) => updateDestinationField("category", event.target.value)} value={destinationForm.category}>{Object.entries(PLACE_CATEGORIES).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <div className="tms-form-wide"><DashboardPhotoUpload images={destinationForm.images} label="Destination photos" onChange={(images) => setDestinationForm((current) => ({ ...current, images, imageUrl: images[0]?.url || "" }))} onUploadingChange={setDestinationUploading} /></div>
          <label className="tms-form-wide">Description<textarea maxLength={4000} minLength={20} onChange={(event) => updateDestinationField("description", event.target.value)} required rows={4} value={destinationForm.description} /></label>
          <label>Visibility<select onChange={(event) => updateDestinationField("status", event.target.value)} value={destinationForm.status}><option value="draft">Draft</option><option value="published">Published</option></select></label>
          <label className="tms-check-label"><input checked={destinationForm.featured} onChange={(event) => updateDestinationField("featured", event.target.checked)} type="checkbox" /> Feature on discovery pages</label>
          <div className="tms-form-actions"><button className="tms-secondary-button" onClick={() => setDestinationOpen(false)} type="button">Cancel</button><button className="tms-primary-button" disabled={busy || destinationUploading} type="submit">{busy ? "Saving…" : "Save destination"}</button></div>
        </form></section></div>}

      {announcementOpen && <div className="tms-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAnnouncementOpen(false); }}><section aria-labelledby="announcement-title" aria-modal="true" className="tms-modal" role="dialog"><div className="tms-modal-header"><div><h2 id="announcement-title">{announcementId ? "Edit announcement" : "Create announcement"}</h2></div><button aria-label="Close" className="tms-icon-button" onClick={() => setAnnouncementOpen(false)} type="button"><X size={18} /></button></div>
        <form className="tms-form-grid" onSubmit={saveAnnouncement}>
          <label className="tms-form-wide">Title<input maxLength={160} minLength={3} onChange={(event) => setAnnouncementForm({ ...announcementForm, title: event.target.value })} required value={announcementForm.title} /></label>
          <label className="tms-form-wide">Message<textarea maxLength={3000} minLength={10} onChange={(event) => setAnnouncementForm({ ...announcementForm, body: event.target.value })} required rows={5} value={announcementForm.body} /></label>
          <label>Audience<select onChange={(event) => setAnnouncementForm({ ...announcementForm, audience: event.target.value })} value={announcementForm.audience}><option value="all">Everyone</option><option value="tourists">Tourists</option><option value="providers">Tourism businesses</option></select></label>
          <label>Publication<select onChange={(event) => setAnnouncementForm({ ...announcementForm, status: event.target.value })} value={announcementForm.status}><option value="draft">Save draft</option><option value="published">Publish now</option></select></label>
          <div className="tms-form-actions"><button className="tms-secondary-button" onClick={() => setAnnouncementOpen(false)} type="button">Cancel</button><button className="tms-primary-button" disabled={busy} type="submit">{busy ? "Saving…" : announcementForm.status === "published" ? "Publish announcement" : "Save draft"}</button></div>
        </form></section></div>}
    </TmsDashboardShell>
  );
}
