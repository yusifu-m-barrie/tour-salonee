"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowDownToLine,
  BedDouble,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  CirclePlus,
  Clock3,
  Compass,
  CircleDollarSign,
  Download,
  ExternalLink,
  Globe2,
  LogOut,
  Map,
  MapPin,
  Pencil,
  Plus,
  Search,
  Shield,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatPrice } from "../data/format-price";
import { PROVIDER_APPLICATION_ROLES, ROLE_LABELS, STAFF_MANAGEMENT_ROLES, USER_ROLES } from "../lib/access-control";
import { BED_TYPES } from "../lib/rooms";
import { decideBooking, roomSummary } from "./booking-requests";
import { DashboardThemeToggle, useDashboardTheme } from "./dashboard-theme";
import NewNotifications from "./new-notifications";
import PaymentNumberHistory from "./payment-number-history";
import StayPayment from "./stay-payment";

const blankProperty = {
  name: "",
  slug: "",
  location: "",
  city: "",
  category: "Hotels",
  description: "",
  price: "",
  currency: "SLE",
  rating: "",
  reviews: "0",
  images: [],
  amenities: [],
  maxGuests: "",
  inventoryUnits: "1",
  roomTypes: [],
  managerId: "",
  orangeMoneyNumber: "",
  afrimoneyNumber: "",
  checkInDate: "",
  checkInTime: "",
  checkInLegacyTime: false,
  checkOutDate: "",
  checkOutTime: "",
  checkOutLegacyTime: false,
  cancellationPolicy: "",
  featured: false,
  status: "draft",
};

const blankRoom = { name: "", bed: "double", price: "", maxGuests: "2", units: "1" };
const blankUser = { name: "", email: "", role: USER_ROLES.tourOperator, organizationName: "", phone: "", password: "" };

function temporaryPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.getRandomValues(new Uint32Array(14)), (value) => letters[value % letters.length]).join("");
}

const categories = ["Hotels", "Beach stays", "Boutique hotels", "Island escapes", "Nature stays", "Guest houses", "Apartments"];
const amenityOptions = [
  "Wi-Fi", "Breakfast", "Restaurant", "Swimming pool", "Free parking", "Air conditioning",
  "Airport shuttle", "Sea view", "Bar", "Laundry", "Family rooms", "24-hour front desk",
  "Hot water", "Private bathroom", "Garden", "Room service", "Accessible facilities",
  "Kitchen", "Pet-friendly", "Conference facilities",
];

function dateTimeToForm(value) {
  if (!value) return { date: "", time: "" };
  if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return { date: "", time: value, legacy: true };
  const match = /^(\d{4}-\d{2}-\d{2})T((?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
  return match ? { date: match[1], time: match[2] } : { date: "", time: "" };
}

function formDateTime(date, time) {
  if (!date && !time) return "";
  if (!date && time) return time;
  return date && time ? `${date}T${time}` : "";
}

function propertyToForm(property) {
  const checkIn = dateTimeToForm(property.checkInFrom);
  const checkOut = dateTimeToForm(property.checkOutBy);
  return {
    ...blankProperty,
    ...property,
    price: String(property.price ?? ""),
    rating: property.rating == null ? "" : String(property.rating),
    reviews: String(property.reviews ?? 0),
    maxGuests: property.maxGuests == null ? "" : String(property.maxGuests),
    inventoryUnits: String(property.inventoryUnits ?? 1),
    images: property.images || [],
    amenities: property.amenities || [],
    checkInDate: checkIn.date,
    checkInTime: checkIn.time,
    checkInLegacyTime: checkIn.legacy || false,
    checkOutDate: checkOut.date,
    checkOutTime: checkOut.time,
    checkOutLegacyTime: checkOut.legacy || false,
  };
}

function formToProperty(values) {
  return {
    ...values,
    checkInFrom: formDateTime(values.checkInDate, values.checkInTime),
    checkOutBy: formDateTime(values.checkOutDate, values.checkOutTime),
    images: values.images.map((image) => ({ ...image, alt: image.alt || values.name })),
  };
}

function validDateTimePair(date, time, isLegacyTime) {
  return (!date && !time) || (Boolean(date) && Boolean(time)) || (!date && Boolean(time) && isLegacyTime);
}

function dateLabel(date) {
  const isCalendarDate = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date);
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(isCalendarDate ? { timeZone: "UTC" } : {}),
  }).format(new Date(date));
}

function bookingTypeLabel(type) {
  if (type === "accommodation") return "Stay";
  if (type === "destination_visit") return "Destination visit";
  return "Tour package";
}

function bookingStatusTone(status) {
  if (["confirmed", "completed", "paid"].includes(status)) return "published";
  if (["cancelled", "rejected", "refunded", "void"].includes(status)) return "cancelled";
  return "draft";
}

function activityLabel(action) {
  const labels = {
    "account.invitation_accepted": "Staff invitation accepted",
    "account.initial_owner_created": "Owner account created",
    "account.registered": "Account registered",
    "provider.application_approved": "Provider application approved",
    "provider.application_rejected": "Provider application rejected",
    "account.password_changed": "Password changed",
    "reservation.requested": "Booking requested",
    "reservation.confirmed": "Booking accepted",
    "reservation.rejected": "Booking rejected",
    "reservation.cancelled": "Booking cancelled",
    "staff.created": "User added",
    "property.payment_numbers_changed": "Payment number changed",
    "staff.deactivated": "Staff access removed",
    "staff.invitation_revoked": "Staff invitation revoked",
    "staff.invitation_updated": "Staff invitation updated",
    "staff.updated": "Staff account updated",
  };
  return labels[action] || String(action || "")
    .replace(/[._]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function activityEntityLabel(entityType) {
  return String(entityType || "record")
    .replace(/[._]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function AdminDashboard() {
  const router = useRouter();
  const { theme, toggleTheme } = useDashboardTheme();
  const [admin, setAdmin] = useState(null);
  const [overview, setOverview] = useState(null);
  const [platformBookings, setPlatformBookings] = useState([]);
  const [bookingPagination, setBookingPagination] = useState({ page: 1, pageSize: 25, total: 0, totalPages: 1 });
  const [bookingTypeFilter, setBookingTypeFilter] = useState("all");
  const [bookingStatusFilter, setBookingStatusFilter] = useState("all");
  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [properties, setProperties] = useState([]);
  const [applications, setApplications] = useState([]);
  const [reviewNotes, setReviewNotes] = useState({});
  const [invitations, setInvitations] = useState([]);
  const [staff, setStaff] = useState([]);
  const [staffSearch, setStaffSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [values, setValues] = useState(blankProperty);
  const [propertyFormError, setPropertyFormError] = useState("");
  const [photoUploading, setPhotoUploading] = useState(false);
  const [amenitiesOpen, setAmenitiesOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editingInvitationId, setEditingInvitationId] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState(USER_ROLES.authorityAdmin);
  const [createdInvite, setCreatedInvite] = useState("");
  const [userForm, setUserForm] = useState(null);
  const [createdUser, setCreatedUser] = useState(null);
  const [staffEditorOpen, setStaffEditorOpen] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState("");
  const [staffForm, setStaffForm] = useState({ name: "", email: "", role: USER_ROLES.accommodationManager });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const request = useCallback(async (url, options) => {
    const response = await fetch(url, { cache: "no-store", ...options });
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401) router.replace("/login");
      throw new Error(result.error || "The admin request failed.");
    }
    return result;
  }, [router]);

  const refreshData = useCallback(async () => {
    const session = await request("/api/admin/session");
    if (session.admin.role === USER_ROLES.authorityAdmin) {
      router.replace("/authority");
      return;
    }
    const canReviewApplications = session.admin.isOwner || session.admin.role === USER_ROLES.authorityAdmin;
    const [propertyData, inviteData, staffData, applicationData, overviewData, bookingData] = await Promise.all([
      request("/api/admin/properties"),
      session.admin.isOwner ? request("/api/admin/invitations") : Promise.resolve({ invitations: [] }),
      session.admin.isOwner ? request("/api/admin/staff") : Promise.resolve({ staff: [] }),
      canReviewApplications ? request("/api/admin/provider-applications") : Promise.resolve({ applications: [] }),
      request("/api/dashboard/overview"),
      request("/api/admin/bookings"),
    ]);
    setAdmin(session.admin);
    setProperties(propertyData.properties);
    setInvitations(inviteData.invitations);
    setStaff(staffData.staff);
    setApplications(applicationData.applications);
    setOverview(overviewData);
    setPlatformBookings(bookingData.bookings);
    setBookingPagination(bookingData.pagination);
  }, [request, router]);

  async function loadBookings(page = 1) {
    setBookingsLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        type: bookingTypeFilter,
        status: bookingStatusFilter,
      });
      if (bookingSearch.trim()) params.set("q", bookingSearch.trim());
      const result = await request(`/api/admin/bookings?${params.toString()}`);
      setPlatformBookings(result.bookings);
      setBookingPagination(result.pagination);
    } catch (loadError) {
      setError(loadError.message || "Could not load platform bookings.");
    } finally {
      setBookingsLoading(false);
    }
  }

  async function answerBooking(booking, status) {
    const question = `${status === "confirmed" ? "Accept" : "Reject"} booking ${booking.code} from ${booking.touristName}?`;
    let note = "";
    if (booking.type === "accommodation" || (status === "rejected" && booking.type !== "tour")) {
      note = window.prompt(`${question} You can add a message for the traveller${status === "confirmed" && !booking.payTo.orange_money && !booking.payTo.afrimoney ? ". This property has no saved number to pay to, so include it here" : ""}.`, "");
      if (note === null) return;
    } else if (!window.confirm(question)) return;
    setBusy(true);
    setNotice("");
    let failure = "";
    try {
      await decideBooking(booking, status, note);
      setNotice(`Booking ${booking.code} ${status === "confirmed" ? "accepted" : "rejected"}.`);
      setOverview(await request("/api/dashboard/overview"));
    } catch (decisionError) {
      failure = decisionError.message || "Could not update this booking.";
    }
    await loadBookings(bookingPagination.page);
    if (failure) setError(failure);
    setBusy(false);
  }

  async function paymentSaved(message) {
    setNotice(message);
    await loadBookings(bookingPagination.page);
    setOverview(await request("/api/dashboard/overview"));
  }

  function updateRoom(index, key, value) {
    setValues((current) => ({
      ...current,
      roomTypes: current.roomTypes.map((room, position) => (position === index ? { ...room, [key]: value } : room)),
    }));
  }

  useEffect(() => {
    let active = true;
    refreshData()
      .catch((requestError) => {
        if (active) setError(requestError.message || "Could not load the dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [refreshData]);

  const filteredProperties = useMemo(() => properties.filter((property) => {
    const matchesText = `${property.name} ${property.city} ${property.location}`.toLowerCase().includes(search.toLowerCase());
    return matchesText && (statusFilter === "all" || property.status === statusFilter);
  }), [properties, search, statusFilter]);
  const filteredStaff = useMemo(() => {
    const query = staffSearch.trim().toLowerCase();
    if (!query) return staff;
    return staff.filter((member) => (
      `${member.name} ${member.email} ${member.roleLabel} ${member.status} ${member.source}`.toLowerCase().includes(query)
    ));
  }, [staff, staffSearch]);
  const hotelOfficers = staff.filter((member) => member.role === USER_ROLES.accommodationManager && member.status === "active");
  const waitingBookings = overview?.bookingStats?.find((entry) => entry.status === "pending")?.count || 0;
  const registrations = overview?.registrations || [];
  const registrationPeak = Math.max(1, ...registrations.map((entry) => Number(entry.count)));
  const registrationPoints = registrations.map((entry, index) => ({
    x: registrations.length > 1 ? 36 + (index * 568) / (registrations.length - 1) : 320,
    y: 190 - (Number(entry.count) / registrationPeak) * 145,
  }));
  const registrationLine = registrationPoints.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join(" ");
  const registrationArea = registrationPoints.length
    ? `${registrationLine} L${registrationPoints[registrationPoints.length - 1].x},205 L${registrationPoints[0].x},205 Z`
    : "";
  const recentUsers = Number(overview?.userSegments?.recent || 0);
  const earlierUsers = Number(overview?.userSegments?.earlier || 0);
  const userSegmentTotal = recentUsers + earlierUsers;
  const recentUserPercent = userSegmentTotal ? (recentUsers / userSegmentTotal) * 100 : 0;
  const activityByDay = overview?.activityByDay || [];
  const activityPeak = Math.max(1, ...activityByDay.map((entry) => Number(entry.count)));
  function exportReport() {
    if (!overview) return;
    const rows = [
      ["Metric", "Value"],
      ["Registered users", overview.metrics.users],
      ["Destinations", overview.metrics.destinations],
      ["Approved businesses", overview.metrics.businesses],
      ["Bookings", overview.metrics.bookings],
      ["Pending approvals", overview.metrics.pendingApprovals],
      ...overview.metrics.revenueByCurrency.map((entry) => [`Paid revenue (${entry.currency})`, entry.amount]),
    ];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const downloadUrl = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = `tour-salone-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(downloadUrl);
  }

  function openEditor(property) {
    setError("");
    setPropertyFormError("");
    setNotice("");
    setEditingId(property?.adminId || "");
    setValues(property ? propertyToForm(property) : { ...blankProperty, images: [], amenities: [] });
    setAmenitiesOpen(false);
    setEditorOpen(true);
  }

  function updateField(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
    if (key === "name" && !editingId) {
      const slug = value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      setValues((current) => ({ ...current, name: value, slug }));
    }
  }

  async function saveProperty(event) {
    event.preventDefault();
    if (!validDateTimePair(values.checkInDate, values.checkInTime, values.checkInLegacyTime)
      || !validDateTimePair(values.checkOutDate, values.checkOutTime, values.checkOutLegacyTime)) {
      setPropertyFormError("Choose both a date and time for check-in and check-out.");
      return;
    }
    if (photoUploading) {
      setPropertyFormError("Wait for the selected photos to finish uploading before saving.");
      return;
    }
    setBusy(true);
    setPropertyFormError("");
    setError("");
    setNotice("");
    try {
      const endpoint = editingId ? `/api/admin/properties/${editingId}` : "/api/admin/properties";
      const result = await request(endpoint, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formToProperty(values)),
      });
      setProperties((current) => editingId
        ? current.map((property) => property.adminId === editingId ? result.property : property)
        : [result.property, ...current]);
      setEditorOpen(false);
      setNotice(editingId ? "Property updated." : "Property created.");
    } catch (requestError) {
      setPropertyFormError(requestError.message || "Could not save this property.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadPropertyPhotos(event) {
    const selectedFiles = Array.from(event.target.files || []);
    event.target.value = "";
    if (!selectedFiles.length) return;
    if (values.images.length + selectedFiles.length > 50) {
      setPropertyFormError(`You can add up to 50 photos. ${50 - values.images.length} upload slot(s) remain.`);
      return;
    }
    if (selectedFiles.some((file) => !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type))) {
      setPropertyFormError("Choose JPEG, PNG, WebP or GIF images. SVG files are not accepted.");
      return;
    }
    if (selectedFiles.some((file) => file.size > 8 * 1024 * 1024)) {
      setPropertyFormError("Each photo must be smaller than 8 MB.");
      return;
    }
    if (selectedFiles.reduce((total, file) => total + file.size, 0) > 40 * 1024 * 1024) {
      setPropertyFormError("Upload up to 40 MB of photos at a time.");
      return;
    }

    setPhotoUploading(true);
    setPropertyFormError("");
    try {
      const formData = new FormData();
      selectedFiles.forEach((file) => formData.append("photos", file));
      const response = await fetch("/api/admin/properties/photos", { method: "POST", body: formData });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not upload the selected photos.");
      setValues((current) => ({ ...current, images: [...current.images, ...result.images] }));
    } catch (uploadError) {
      setPropertyFormError(uploadError.message || "Could not upload the selected photos.");
    } finally {
      setPhotoUploading(false);
    }
  }

  function removePropertyPhoto(index) {
    setValues((current) => ({
      ...current,
      images: current.images.filter((_, photoIndex) => photoIndex !== index),
    }));
    setPropertyFormError("");
  }

  function toggleAmenity(amenity) {
    setValues((current) => ({
      ...current,
      amenities: current.amenities.includes(amenity)
        ? current.amenities.filter((item) => item !== amenity)
        : [...current.amenities, amenity],
    }));
  }

  async function removeProperty(property) {
    if (!window.confirm(`Delete "${property.name}"? This cannot be undone.`)) return;
    setError("");
    try {
      await request(`/api/admin/properties/${property.adminId}`, { method: "DELETE" });
      setProperties((current) => current.filter((entry) => entry.adminId !== property.adminId));
      setNotice("Property deleted.");
    } catch (requestError) {
      setError(requestError.message || "Could not delete this property.");
    }
  }

  function openInvitationEditor(invitation) {
    setEditingInvitationId(invitation?.id || "");
    setInviteEmail(invitation?.email || "");
    setInviteRole(invitation?.role || USER_ROLES.authorityAdmin);
    setCreatedInvite("");
    setError("");
    setInviteOpen(true);
  }

  async function saveInvitation(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await request(editingInvitationId ? `/api/admin/invitations/${editingInvitationId}` : "/api/admin/invitations", {
        method: editingInvitationId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      setCreatedInvite(result.invitation.inviteUrl);
      setInvitations((current) => editingInvitationId
        ? current.map((invitation) => invitation.id === editingInvitationId ? result.invitation : invitation)
        : [result.invitation, ...current]);
      setNotice(editingInvitationId ? "Invitation updated. Share the refreshed link with the staff member." : "Invitation created.");
    } catch (requestError) {
      setError(requestError.message || "Could not save this invitation.");
    } finally {
      setBusy(false);
    }
  }

  function openUserForm() {
    setError("");
    setCreatedUser(null);
    setUserForm({ ...blankUser, password: temporaryPassword() });
  }

  async function addUser(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await request("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userForm),
      });
      setStaff((current) => [result.staff, ...current]);
      setInvitations((current) => current.filter((invite) => invite.acceptedAt || invite.email !== result.staff.email));
      setCreatedUser({ ...result.staff, password: userForm.password });
      setNotice(`${result.staff.name} was added as ${result.staff.roleLabel.toLowerCase()}.`);
    } catch (requestError) {
      setError(requestError.message || "Could not add this user.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeInvitation(invitation) {
    if (!window.confirm(`Revoke the pending invitation for ${invitation.email}? Its link will stop working.`)) return;
    setBusy(true);
    setError("");
    try {
      await request(`/api/admin/invitations/${invitation.id}`, { method: "DELETE" });
      setInvitations((current) => current.filter((entry) => entry.id !== invitation.id));
      setNotice(`Invitation for ${invitation.email} revoked.`);
    } catch (requestError) {
      setError(requestError.message || "Could not revoke this invitation.");
    } finally {
      setBusy(false);
    }
  }

  function openStaffEditor(member) {
    setEditingStaffId(member.id);
    setStaffForm({ name: member.name, email: member.email, role: member.role });
    setError("");
    setStaffEditorOpen(true);
  }

  async function saveStaff(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await request(`/api/admin/staff/${editingStaffId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(staffForm),
      });
      setStaff((current) => current.map((member) => member.id === editingStaffId ? { ...member, ...result.staff } : member));
      setStaffEditorOpen(false);
      setNotice(result.signedOut
        ? "Staff details updated. Their active sessions were revoked because the role changed."
        : "Staff details updated.");
    } catch (requestError) {
      setError(requestError.message || "Could not update this staff account.");
    } finally {
      setBusy(false);
    }
  }

  async function deactivateStaff(member) {
    if (!window.confirm(`Delete ${member.name}'s access? Their account will be suspended and all active sessions signed out, while their records are retained.`)) return;
    setBusy(true);
    setError("");
    try {
      await request(`/api/admin/staff/${member.id}`, { method: "DELETE" });
      setStaff((current) => current.map((entry) => entry.id === member.id ? { ...entry, status: "suspended" } : entry));
      setNotice(`${member.name}'s access has been removed. Their history is retained.`);
    } catch (requestError) {
      setError(requestError.message || "Could not remove this staff member's access.");
    } finally {
      setBusy(false);
    }
  }

  async function reviewApplication(application, decision) {
    if (decision === "rejected" && !window.confirm(`Reject the application from ${application.name}?`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request("/api/admin/provider-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: application.id,
          decision,
          reviewNote: reviewNotes[application.id] || "",
        }),
      });
      setApplications((current) => current.filter((entry) => entry.id !== application.id));
      setNotice(`${application.name}'s provider application was ${decision}.`);
    } catch (requestError) {
      setError(requestError.message || "Could not review this application.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setError("");
    try {
      await request("/api/admin/session", { method: "DELETE" });
      router.replace("/login");
      router.refresh();
    } catch (requestError) {
      setError(requestError.message || "Could not sign out.");
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(createdInvite);
      setNotice("Invitation link copied.");
    } catch {
      setError("Could not copy the invitation link. Select and copy it manually.");
    }
  }

  if (loading) {
    return <div className="admin-loading"><span className="admin-spinner" /> Loading dashboard…</div>;
  }

  return (
    <div className="admin-app" data-dashboard-theme={theme}>
      <aside className="admin-sidebar">
        <Link className="admin-sidebar-brand" href="/">
          <span className="admin-brand-icon"><Compass size={22} /></span>
          <span><strong>tour salone</strong><small>Tourism management</small></span>
        </Link>
        <nav aria-label="Dashboard sections" className="admin-navigation">
          <a className="admin-side-link is-active" href="#overview"><Globe2 size={17} /> Overview</a>
          <a className="admin-side-link" href="#properties"><BedDouble size={17} /> Properties</a>
          <a className="admin-side-link" href="#booking-statistics"><CalendarDays size={17} /> Bookings{waitingBookings > 0 && <span className="tms-nav-count">{waitingBookings}</span>}</a>
          {applications.length > 0 && <a className="admin-side-link" href="#provider-applications"><Users size={17} /> Provider applications</a>}
          {admin?.isOwner && <a className="admin-side-link" href="#administrators"><Users size={17} /> Users</a>}
        </nav>
        <div className="admin-sidebar-bottom">
          <span className="admin-sidebar-country"><span className="sierra-flag"><i /><i /><i /></span> Sierra Leone</span>
          <button className="admin-side-link admin-signout" onClick={signOut} type="button"><LogOut size={17} /> Sign out</button>
        </div>
      </aside>

      <section className="admin-main">
        <header className="admin-topbar">
          <div className="admin-breadcrumb"><span>Workspace</span><span>/</span><strong>Platform overview</strong></div>
          <div className="admin-topbar-user">
            <span className="admin-avatar">{admin?.name?.slice(0, 1).toUpperCase() || "A"}</span>
            <span><strong>{admin?.name || "Administrator"}</strong><small>{ROLE_LABELS[admin?.role] || "Administrator"}</small></span>
            <ChevronDown size={15} />
            <DashboardThemeToggle onToggle={toggleTheme} theme={theme} />
            <button aria-label="Sign out" className="admin-mobile-signout" onClick={signOut} type="button"><LogOut size={16} /><span>Sign out</span></button>
            <button className="admin-report-button" onClick={exportReport} type="button"><Download size={15} /> Export report</button>
          </div>
        </header>

        <div className="admin-content" id="overview">
          <div className="admin-welcome">
            <div>
              <h1>Good to see you, {admin?.name?.split(" ")[0] || "there"}.</h1>
              <p>Monitor registrations, businesses, destinations and bookings across the platform.</p>
            </div>
            <button className="admin-primary-button admin-create-top" onClick={() => openEditor()} type="button"><Plus size={17} /> Add a property</button>
          </div>

          {error && <p className="admin-inline-error" role="alert"><X size={15} /> {error}</p>}
          {notice && <p className="admin-inline-success" role="status"><Check size={15} /> {notice}</p>}
          <NewNotifications />

          <div className="admin-stats-grid">
            <article className="admin-stat-card"><span className="admin-stat-icon green"><Users size={19} /></span><span>Registered users</span><strong>{overview?.metrics.users ?? "—"}</strong><small>All roles and account states</small></article>
            <article className="admin-stat-card"><span className="admin-stat-icon blue"><Map size={19} /></span><span>Destinations</span><strong>{overview?.metrics.destinations ?? "—"}</strong><small>Tourism directory locations</small></article>
            <article className="admin-stat-card"><span className="admin-stat-icon green"><Building2 size={19} /></span><span>Businesses</span><strong>{overview?.metrics.businesses ?? "—"}</strong><small>Approved providers</small></article>
            <article className="admin-stat-card"><span className="admin-stat-icon blue"><CalendarDays size={19} /></span><span>Total bookings</span><strong>{overview?.metrics.bookings ?? "—"}</strong><small>Tour requests and reservations</small></article>
            <article className="admin-stat-card"><span className="admin-stat-icon amber"><Clock3 size={19} /></span><span>Pending approvals</span><strong>{overview?.metrics.pendingApprovals ?? "—"}</strong><small>Provider applications</small></article>
            <article className="admin-stat-card"><span className="admin-stat-icon green"><CircleDollarSign size={19} /></span><span>Paid revenue</span><strong>{overview?.metrics.revenueByCurrency?.length === 1 ? new Intl.NumberFormat("en-SL", { maximumFractionDigits: 0 }).format(overview.metrics.revenueByCurrency[0].amount) : overview?.metrics.revenueByCurrency?.length ? `${overview.metrics.revenueByCurrency.length} currencies` : "—"}</strong><small>{overview?.metrics.revenueByCurrency?.length ? overview.metrics.revenueByCurrency.map((entry) => `${entry.currency} ${entry.amount.toLocaleString("en-SL")}`).join(" · ") : "No recorded payments"}</small></article>
          </div>

          <section className="admin-analytics-grid" id="admin-analytics">
            <article className="admin-panel admin-chart-panel">
              <div className="admin-panel-heading"><div><h2>User registrations</h2><p>New accounts added each month over the past year.</p></div><Activity size={18} /></div>
              <div className="admin-registration-chart" role="img" aria-label="Monthly user registration counts over the past twelve months">
                {registrations.length ? <>
                  <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 640 220">
                    <defs><linearGradient id="registration-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#2b9b59" stopOpacity=".24" /><stop offset="100%" stopColor="#2b9b59" stopOpacity="0" /></linearGradient></defs>
                    <g className="admin-registration-grid"><line x1="30" x2="620" y1="45" y2="45" /><line x1="30" x2="620" y1="95" y2="95" /><line x1="30" x2="620" y1="145" y2="145" /><line x1="30" x2="620" y1="205" y2="205" /></g>
                    <path className="admin-registration-area" d={registrationArea} />
                    <path className="admin-registration-line" d={registrationLine} />
                    {registrationPoints.map((point, index) => <circle cx={point.x} cy={point.y} key={registrations[index].label} r="4" />)}
                  </svg>
                  <div className="admin-registration-labels">{registrations.map((month) => <small key={month.label}>{month.label}</small>)}</div>
                </> : <p className="admin-chart-empty">Registration activity will appear here.</p>}
              </div>
            </article>
            <article className="admin-panel admin-chart-panel admin-user-segments">
              <div className="admin-panel-heading"><div><h2>User activity</h2><p>Recently joined versus established accounts.</p></div><Users size={18} /></div>
              <div className="admin-user-donut-wrap">
                <div className="admin-user-donut" style={{ background: `conic-gradient(#2c9b5b 0 ${recentUserPercent}%, #e8efea ${recentUserPercent}% 100%)` }}>
                  <div><strong>{userSegmentTotal.toLocaleString("en-SL")}</strong><small>total users</small></div>
                </div>
                <div className="admin-user-legend"><span><i className="recent" />New · 30 days<strong>{recentUsers.toLocaleString("en-SL")}</strong></span><span><i />Earlier accounts<strong>{earlierUsers.toLocaleString("en-SL")}</strong></span></div>
              </div>
            </article>
            <article className="admin-panel admin-chart-panel">
              <div className="admin-panel-heading"><div><h2>Booking statistics</h2><p>Current reservation status breakdown.</p></div><CalendarDays size={18} /></div>
              <div className="admin-status-breakdown">
                {(overview?.bookingStats || []).map((entry) => (
                  <div className="admin-status-row" key={entry.status}><span>{entry.status}</span><strong>{entry.count}</strong><span className="admin-status-track"><i style={{ width: `${overview?.metrics.bookings ? Math.max(2, (entry.count / overview.metrics.bookings) * 100) : 0}%` }} /></span></div>
                ))}
                {!overview?.bookingStats?.length && <p className="admin-chart-empty">No bookings have been requested yet.</p>}
              </div>
            </article>
            <article className="admin-panel admin-chart-panel">
              <div className="admin-panel-heading"><div><h2>Activity this week</h2><p>Recorded platform changes by day.</p></div><Activity size={18} /></div>
              <div className="admin-activity-chart" role="img" aria-label="Platform activity recorded in the past seven days">
                {activityByDay.map((day) => <div key={day.label}><strong>{day.count}</strong><span style={{ height: `${Math.max(5, (Number(day.count) / activityPeak) * 100)}%` }} /><small>{day.label}</small></div>)}
                {!activityByDay.length && <p className="admin-chart-empty">Daily activity will appear here.</p>}
              </div>
            </article>
            <article className="admin-panel admin-chart-panel">
              <div className="admin-panel-heading"><div><h2>Tourism destinations</h2><p>Provider-recorded visits by destination.</p></div><MapPin size={18} /></div>
              <div className="admin-destination-rank">
                {(overview?.destinationStats || []).map((destination, index) => (
                  <div className="admin-destination-rank-row" key={destination.name}><span className="admin-rank-number">{index + 1}</span><span><strong>{destination.name}</strong><small>{destination.district}</small></span><b>{destination.visits} visits</b></div>
                ))}
                {!overview?.destinationStats?.length && <p className="admin-chart-empty">Destinations will appear here as they are created.</p>}
              </div>
            </article>
            <article className="admin-panel admin-chart-panel">
              <div className="admin-panel-heading"><div><h2>Platform history</h2><p>Latest account and content changes.</p></div><Activity size={18} /></div>
              <div className="admin-activity-list">
                {(overview?.activity || []).map((activity) => (
                  <div className="admin-activity-row" key={activity.id}>
                    <span className="admin-activity-dot" />
                    <div className="admin-activity-detail">
                      <strong>{activityLabel(activity.action)}</strong>
                      <span className="admin-activity-meta"><span>{activity.actorName}</span><i>·</i><span>{activityEntityLabel(activity.entityType)}</span></span>
                    </div>
                    <time dateTime={activity.createdAt}>
                      <strong>{new Intl.DateTimeFormat("en-SL", { day: "numeric", month: "short" }).format(new Date(activity.createdAt))}</strong>
                      <small>{new Intl.DateTimeFormat("en-SL", { hour: "numeric", minute: "2-digit" }).format(new Date(activity.createdAt))}</small>
                    </time>
                  </div>
                ))}
                {!overview?.activity?.length && <p className="admin-chart-empty">New actions will be recorded here.</p>}
              </div>
            </article>
            <article className="admin-panel admin-recent-bookings" id="booking-statistics">
              <div className="admin-panel-heading"><div><h2>All bookings</h2><p>Accept or reject hotel stays, visits and tours. Newest first.</p></div><span className="admin-booking-total">{waitingBookings} waiting for an answer</span></div>
              <form className="admin-booking-filters" onSubmit={(event) => { event.preventDefault(); loadBookings(1); }}>
                <label className="admin-booking-search"><Search size={16} /><input aria-label="Search bookings" maxLength={100} onChange={(event) => setBookingSearch(event.target.value)} placeholder="Search code, traveller or listing" value={bookingSearch} /></label>
                <label><span>Booking type</span><select onChange={(event) => setBookingTypeFilter(event.target.value)} value={bookingTypeFilter}><option value="all">All types</option><option value="tour">Tour packages</option><option value="accommodation">Accommodation</option><option value="destination_visit">Destination visits</option></select></label>
                <label><span>Status</span><select onChange={(event) => setBookingStatusFilter(event.target.value)} value={bookingStatusFilter}><option value="all">All statuses</option><option value="pending">Pending</option><option value="payment_submitted">Payments to check</option><option value="confirmed">Accepted</option><option value="completed">Completed</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option></select></label>
                <button className="admin-secondary-button" disabled={bookingsLoading} type="submit"><Search size={14} />{bookingsLoading ? "Loading…" : "Apply filters"}</button>
              </form>
              <div className="admin-table-wrap">
                <table className="admin-property-table admin-bookings-table"><thead><tr><th>Booking</th><th>Type and listing</th><th>Traveller</th><th>Date</th><th>Party</th><th>Amount / payment</th><th>Status</th><th>Answer</th></tr></thead>
                  <tbody>{platformBookings.map((booking) => <tr key={`${booking.type}-${booking.id}`}>
                    <td><strong>{booking.code}</strong>{booking.isTest && <small className="admin-test-booking-label">TEST · NO CHARGE</small>}</td>
                    <td><span className="admin-booking-listing"><span className={`admin-booking-type ${booking.type}`}>{bookingTypeLabel(booking.type)}</span><strong>{booking.serviceName}</strong>{roomSummary(booking) && <small>{roomSummary(booking)}</small>}{booking.specialRequests && <small>Request: {booking.specialRequests}</small>}</span></td>
                    <td>{booking.touristName}<small><a href={`mailto:${booking.touristEmail}`}>{booking.touristEmail}</a></small>{booking.touristPhone && <small>{booking.touristPhone}</small>}</td>
                    <td className="booking-dates">{booking.startsOn ? dateLabel(booking.startsOn) : "—"}{booking.endsOn && <small>to {dateLabel(booking.endsOn)}</small>}</td>
                    <td>{booking.guests} guest{booking.guests === 1 ? "" : "s"}</td>
                    <td><strong>{new Intl.NumberFormat("en-SL", { style: "currency", currency: booking.currency || "SLE", maximumFractionDigits: 0 }).format(booking.amount)}</strong>{booking.type === "accommodation" && booking.paymentStatus !== "not_charged" ? null : <small>{booking.isTest ? "Not charged" : booking.type === "accommodation" ? "Not paid" : booking.paymentStatus.replaceAll("_", " ")}</small>}<StayPayment booking={booking} onSaved={paymentSaved} /></td>
                    <td><span className={`admin-status-pill ${bookingStatusTone(booking.status)}`}>{booking.status === "confirmed" ? "accepted" : booking.status.replaceAll("_", " ")}</span></td>
                    <td>{booking.status === "pending" && <span className="booking-answer"><button className="admin-primary-button" disabled={busy} onClick={() => answerBooking(booking, "confirmed")} type="button">Accept</button><button className="admin-secondary-button" disabled={busy} onClick={() => answerBooking(booking, "rejected")} type="button">Reject</button></span>}</td>
                  </tr>)}
                    {!platformBookings.length && <tr><td className="admin-empty-row" colSpan="8">{bookingsLoading ? "Loading bookings…" : "No bookings match these filters."}</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="admin-bookings-pagination">
                <span>Showing {platformBookings.length ? (bookingPagination.page - 1) * bookingPagination.pageSize + 1 : 0}–{(bookingPagination.page - 1) * bookingPagination.pageSize + platformBookings.length} of {bookingPagination.total} bookings</span>
                <div><button className="admin-secondary-button" disabled={bookingsLoading || bookingPagination.page <= 1} onClick={() => loadBookings(bookingPagination.page - 1)} type="button">Previous</button><span>Page {bookingPagination.page} of {bookingPagination.totalPages}</span><button className="admin-secondary-button" disabled={bookingsLoading || bookingPagination.page >= bookingPagination.totalPages} onClick={() => loadBookings(bookingPagination.page + 1)} type="button">Next</button></div>
              </div>
            </article>
          </section>

          {applications.length > 0 && (
            <section className="admin-panel admin-applications-panel" id="provider-applications">
              <div className="admin-panel-heading">
                <div><h2>Provider applications</h2><p>Review applications from tourism businesses and service providers.</p></div>
                <span className="admin-application-count">{applications.length} pending</span>
              </div>
              <div className="admin-applications-list">
                {applications.map((application) => (
                  <article className="admin-application-card" key={application.id}>
                    <div className="admin-application-details">
                      <div className="admin-application-title"><div><strong>{application.name}</strong><span>{application.roleLabel}</span></div><small>{dateLabel(application.createdAt)}</small></div>
                      <p className="admin-application-contact"><a href={`mailto:${application.email}`}>{application.email}</a>{application.phone && <> · <a href={`tel:${application.phone}`}>{application.phone}</a></>}{application.organizationName && <> · {application.organizationName}</>}</p>
                      <p className="admin-application-note">{application.applicationNote}</p>
                    </div>
                    <div className="admin-application-actions">
                      <label className="visually-hidden" htmlFor={`application-note-${application.id}`}>Optional review note for {application.name}</label>
                      <textarea id={`application-note-${application.id}`} maxLength={1000} onChange={(event) => setReviewNotes((current) => ({ ...current, [application.id]: event.target.value }))} placeholder="Optional feedback" value={reviewNotes[application.id] || ""} />
                      <button className="admin-secondary-button" disabled={busy} onClick={() => reviewApplication(application, "rejected")} type="button">Reject</button>
                      <button className="admin-primary-button" disabled={busy} onClick={() => reviewApplication(application, "approved")} type="button"><Check size={14} /> Approve</button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="admin-panel" id="properties">
            <div className="admin-panel-heading">
              <div><h2>Property management</h2><p>Review and update your property profiles.</p></div>
              <button className="admin-secondary-button" onClick={() => openEditor()} type="button"><CirclePlus size={16} /> Add property</button>
            </div>
            <div className="admin-table-tools">
              <label className="admin-table-search"><Search size={16} /><input onChange={(event) => setSearch(event.target.value)} placeholder="Search properties" value={search} /></label>
              <label className="admin-filter-select"><span className="visually-hidden">Filter properties by status</span><select onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}><option value="all">All properties</option><option value="published">Published</option><option value="draft">Drafts</option></select><ChevronDown size={14} /></label>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-property-table">
                <thead><tr><th>Property</th><th>Location</th><th>Price / night</th><th>Status</th><th>Updated</th><th><span className="visually-hidden">Actions</span></th></tr></thead>
                <tbody>
                  {filteredProperties.map((property) => (
                    <tr key={property.adminId || property.id}>
                      <td><div className="admin-property-cell"><img alt="" src={property.image || "/images/stay-placeholder.jpg"} /><span><strong>{property.name}</strong><small>{property.category}</small></span></div></td>
                      <td><span className="admin-location-cell">{property.city}<small>{property.location}</small></span></td>
                      <td><strong>{formatPrice(property.price, property.currency)}</strong><small className="admin-room-count">{property.roomTypes.length ? `${property.roomTypes.length} room type${property.roomTypes.length === 1 ? "" : "s"}` : "No room types yet"}</small></td>
                      <td><span className={`admin-status-pill ${property.status}`}>{property.status === "published" ? <Check size={12} /> : <Clock3 size={12} />}{property.status}</span></td>
                      <td className="admin-date-cell">{dateLabel(property.updatedAt || new Date())}</td>
                      <td><div className="admin-row-actions"><button aria-label={`Edit ${property.name}`} onClick={() => openEditor(property)} title="Edit property" type="button"><Pencil size={15} /></button><Link aria-label={`View ${property.name}`} href={`/hotels/${property.id}`} title="View property"><ExternalLink size={15} /></Link><button aria-label={`Delete ${property.name}`} onClick={() => removeProperty(property)} title="Delete property" type="button"><Trash2 size={15} /></button></div></td>
                    </tr>
                  ))}
                  {!filteredProperties.length && <tr><td className="admin-empty-row" colSpan="6">{properties.length ? "No properties match those filters." : "No properties yet. Add your first stay to get started."}</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="admin-table-footer"><span>Showing {filteredProperties.length} of {properties.length} properties</span><span>Changes are saved to your admin database</span></div>
          </section>

          {admin?.isOwner && (
            <section className="admin-panel admin-invitations-panel" id="administrators">
              <div className="admin-panel-heading">
                <div><h2>Users</h2><p>Add tourism businesses, guides and staff. Travellers register themselves.</p></div>
                <div className="admin-user-actions">
                  <button className="admin-secondary-button" onClick={() => openInvitationEditor()} type="button">Send an invite link</button>
                  <button className="admin-primary-button" onClick={openUserForm} type="button"><Plus size={16} /> Add user</button>
                </div>
              </div>
              <div className="admin-staff-subheading"><div><h3>All accounts</h3><small>Everyone except travellers</small></div><span>{staff.length} account{staff.length === 1 ? "" : "s"}</span></div>
              <div className="admin-staff-tools">
                <label className="admin-staff-search"><Search size={16} /><input aria-label="Search staff directory" onChange={(event) => setStaffSearch(event.target.value)} placeholder="Search name, email, role or status" value={staffSearch} /></label>
                <span>Owner accounts are protected from changes.</span>
              </div>
              <div className="admin-staff-directory">
                {filteredStaff.map((member) => (
                  <article className="admin-staff-row" key={member.id}>
                    <div className="admin-staff-identity">
                      <span className="admin-invite-icon"><Users size={16} /></span>
                      <span><strong>{member.name}</strong><small>{member.email}</small></span>
                    </div>
                    <div className="admin-staff-role"><strong>{member.roleLabel}</strong><small>{member.source} · Added {dateLabel(member.createdAt)}</small></div>
                    <span className={`admin-status-pill ${member.status === "active" ? "published" : "draft"}`}>{member.status === "suspended" ? "Access removed" : member.status}</span>
                    {member.canManage ? (
                      <div className="admin-row-actions">
                        <button aria-label={`Edit ${member.name}`} disabled={busy} onClick={() => openStaffEditor(member)} title="Edit staff details" type="button"><Pencil size={14} /></button>
                        {member.status !== "suspended" && <button aria-label={`Delete ${member.name}`} disabled={busy} onClick={() => deactivateStaff(member)} title="Delete staff access (retains records)" type="button"><Trash2 size={14} /></button>}
                      </div>
                    ) : <span className="admin-owner-protected">Protected</span>}
                  </article>
                ))}
                {!filteredStaff.length && <p className="admin-empty-message">{staff.length ? "No users match your search." : "Users you add will appear here."}</p>}
              </div>
              <div className="admin-staff-subheading"><h3>Pending invitations</h3><span>{invitations.filter((invite) => !invite.acceptedAt).length} pending</span></div>
              <div className="admin-invite-list">
                {invitations.filter((invite) => !invite.acceptedAt).map((invite) => (
                  <div className="admin-invite-row" key={invite.id}>
                    <span className="admin-invite-icon"><Shield size={16} /></span>
                    <span><strong>{invite.email}</strong><small>{invite.roleLabel || ROLE_LABELS[invite.role]} · Expires {dateLabel(invite.expiresAt)}</small></span>
                    <span className="admin-status-pill draft">Pending</span>
                    <div className="admin-row-actions">
                      <button aria-label={`Edit invitation for ${invite.email}`} disabled={busy} onClick={() => openInvitationEditor(invite)} title="Edit invitation" type="button"><Pencil size={14} /></button>
                      <button aria-label={`Revoke invitation for ${invite.email}`} disabled={busy} onClick={() => revokeInvitation(invite)} title="Revoke invitation" type="button"><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))}
                {!invitations.some((invite) => !invite.acceptedAt) && <p className="admin-empty-message">There are no pending invitations.</p>}
              </div>
            </section>
          )}

          <footer className="admin-page-footer"><span>Tour Salone tourism management</span><span><span className="sierra-flag"><i /><i /><i /></span> Made for Sierra Leone</span></footer>
        </div>
      </section>

      {editorOpen && (
        <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditorOpen(false); }}>
          <section aria-labelledby="property-editor-title" aria-modal="true" className="admin-modal admin-property-modal" role="dialog">
            <div className="admin-modal-heading">
              <div><h2 id="property-editor-title">{editingId ? "Edit property" : "Add a property"}</h2></div>
              <button aria-label="Close property editor" className="admin-icon-button" onClick={() => setEditorOpen(false)} type="button"><X size={19} /></button>
            </div>
            <form className="admin-property-form" onSubmit={saveProperty}>
              {propertyFormError && <p className="admin-form-error" role="alert"><X size={15} />{propertyFormError}</p>}
              <div className="admin-form-grid">
                <label className="span-two">Property name<input maxLength={100} onChange={(event) => updateField("name", event.target.value)} required value={values.name} /></label>
                <label className="span-two">Public URL slug<input maxLength={90} onChange={(event) => updateField("slug", event.target.value)} required value={values.slug} /><small>Appears in the stay page address.</small></label>
                <label>Property type<select onChange={(event) => updateField("category", event.target.value)} value={values.category}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
                <label>Town / destination<input maxLength={80} onChange={(event) => updateField("city", event.target.value)} required value={values.city} /></label>
                <label className="span-two">Area or address<input maxLength={160} onChange={(event) => updateField("location", event.target.value)} required value={values.location} /></label>
                {!values.roomTypes.length && <label>Nightly price<input min="0" onChange={(event) => updateField("price", event.target.value)} required step="0.01" type="number" value={values.price} /></label>}
                <label>Currency<select onChange={(event) => updateField("currency", event.target.value)} value={values.currency}>{["SLE", "USD", "EUR", "GBP"].map((currency) => <option key={currency}>{currency}</option>)}</select></label>
                <label>Guest score<input max="5" min="0" onChange={(event) => updateField("rating", event.target.value)} placeholder="Optional" step="0.1" type="number" value={values.rating} /></label>
                <label>Guest reviews<input max="10000000" min="0" onChange={(event) => updateField("reviews", event.target.value)} type="number" value={values.reviews} /></label>
                <label className="span-two">Description<textarea maxLength={3000} minLength={20} onChange={(event) => updateField("description", event.target.value)} required rows="5" value={values.description} /><small>20–3,000 characters.</small></label>
                <div className="span-two admin-photo-field">
                  <label htmlFor="property-photo-upload">Property photos <span className="admin-photo-count">{values.images.length}/50 selected</span></label>
                  <div className="admin-photo-upload-control">
                    <input accept="image/jpeg,image/png,image/webp,image/gif" disabled={photoUploading || values.images.length >= 50} id="property-photo-upload" multiple onChange={uploadPropertyPhotos} type="file" />
                    <span>{photoUploading ? "Uploading photos…" : "Select photos from your device"}</span>
                    <small>JPEG, PNG, WebP or GIF · up to 50 photos · max 8 MB each</small>
                  </div>
                  {values.images.length > 0 && <div className="admin-photo-grid">{values.images.map((image, index) => <div className="admin-photo-preview" key={`${image.url}-${index}`}><img alt={image.alt || `Property photo ${index + 1}`} src={image.url} /><button aria-label={`Remove photo ${index + 1}`} onClick={() => removePropertyPhoto(index)} type="button"><X size={14} /></button></div>)}</div>}
                  {!values.images.length && <small>Add at least one photo before saving. Uploaded photos will be included in this listing.</small>}
                </div>
                <div className="span-two admin-amenity-field">
                  <span className="admin-field-label">Amenities <small>Select one or more</small></span>
                  <details className="admin-amenity-picker" onToggle={(event) => setAmenitiesOpen(event.currentTarget.open)} open={amenitiesOpen}>
                    <summary>{values.amenities.length ? `${values.amenities.length} selected: ${values.amenities.slice(0, 3).join(", ")}${values.amenities.length > 3 ? "…" : ""}` : "Choose amenities"}</summary>
                    <div className="admin-amenity-options">
                      {[...new Set([...amenityOptions, ...values.amenities])].map((amenity) => <label key={amenity}><input checked={values.amenities.includes(amenity)} onChange={() => toggleAmenity(amenity)} type="checkbox" />{amenity}</label>)}
                    </div>
                  </details>
                </div>
                <div className="span-two room-editor">
                  <span className="admin-field-label">Room types <small>Travellers choose one of these when they book</small></span>
                  {values.roomTypes.map((room, index) => (
                    <div className="room-editor-row" key={room.id || index}>
                      <label>Room name<input maxLength={60} minLength={2} onChange={(event) => updateRoom(index, "name", event.target.value)} placeholder="Standard double" required value={room.name} /></label>
                      <label>Bed<select onChange={(event) => updateRoom(index, "bed", event.target.value)} value={room.bed}>{Object.entries(BED_TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
                      <label>Price a night<input min="0.01" onChange={(event) => updateRoom(index, "price", event.target.value)} required step="0.01" type="number" value={room.price} /></label>
                      <label>Sleeps<input max="20" min="1" onChange={(event) => updateRoom(index, "maxGuests", event.target.value)} required type="number" value={room.maxGuests} /></label>
                      <label>Number of rooms<input max="100" min="1" onChange={(event) => updateRoom(index, "units", event.target.value)} required type="number" value={room.units} /></label>
                      <button aria-label={`Remove ${room.name || "this room type"}`} className="admin-icon-button" onClick={() => setValues((current) => ({ ...current, roomTypes: current.roomTypes.filter((_, position) => position !== index) }))} type="button"><Trash2 size={15} /></button>
                    </div>
                  ))}
                  <button className="admin-secondary-button" disabled={values.roomTypes.length >= 20} onClick={() => setValues((current) => ({ ...current, roomTypes: [...current.roomTypes, { ...blankRoom }] }))} type="button"><Plus size={15} /> Add a room type</button>
                </div>
                <label className="span-two">Hotel admin<select onChange={(event) => updateField("managerId", event.target.value)} value={values.managerId}><option value="">Administrator only</option>{hotelOfficers.map((member) => <option key={member.id} value={member.id}>{member.name} ({member.email})</option>)}</select><small>This accommodation manager answers bookings for this property and records its payments. Add one under Users.</small></label>
                <label>Orange Money number<input inputMode="tel" maxLength={20} onChange={(event) => updateField("orangeMoneyNumber", event.target.value)} placeholder="Optional" value={values.orangeMoneyNumber} /><small>Shown to travellers once accepted.</small></label>
                <label>Afrimoney number<input inputMode="tel" maxLength={20} onChange={(event) => updateField("afrimoneyNumber", event.target.value)} placeholder="Optional" value={values.afrimoneyNumber} /><small>Shown to travellers once accepted.</small></label>
                {editingId && <PaymentNumberHistory propertyId={editingId} />}
                {!values.roomTypes.length && <>
                <label>Maximum guests<input max="100" min="1" onChange={(event) => updateField("maxGuests", event.target.value)} placeholder="Optional" type="number" value={values.maxGuests} /></label>
                <label>Available rooms / units<input max="100" min="1" onChange={(event) => updateField("inventoryUnits", event.target.value)} required type="number" value={values.inventoryUnits} /><small>How many can be booked for the same dates.</small></label>
                </>}
                <label>Check-in date<input onChange={(event) => setValues((current) => ({ ...current, checkInDate: event.target.value, checkInLegacyTime: false }))} type="date" value={values.checkInDate} /></label>
                <label>Check-in time<input onChange={(event) => setValues((current) => ({ ...current, checkInTime: event.target.value, checkInLegacyTime: false }))} type="time" value={values.checkInTime} /></label>
                <label>Check-out date<input onChange={(event) => setValues((current) => ({ ...current, checkOutDate: event.target.value, checkOutLegacyTime: false }))} type="date" value={values.checkOutDate} /></label>
                <label>Check-out time<input onChange={(event) => setValues((current) => ({ ...current, checkOutTime: event.target.value, checkOutLegacyTime: false }))} type="time" value={values.checkOutTime} /></label>
                <label>Cancellation policy<input maxLength={500} onChange={(event) => updateField("cancellationPolicy", event.target.value)} value={values.cancellationPolicy} /></label>
                <label className="span-two">Publishing status<select onChange={(event) => updateField("status", event.target.value)} value={values.status}><option value="draft">Draft — hidden from public listings</option><option value="published">Published — visible to travellers</option></select></label>
                <label className="admin-checkbox-label span-two"><input checked={values.featured} onChange={(event) => updateField("featured", event.target.checked)} type="checkbox" /> Feature this property on the homepage</label>
              </div>
              <div className="admin-modal-actions"><button className="admin-secondary-button" onClick={() => setEditorOpen(false)} type="button">Cancel</button><button className="admin-primary-button" disabled={busy} type="submit">{busy ? "Saving…" : editingId ? "Save changes" : "Create property"}</button></div>
            </form>
          </section>
        </div>
      )}

      {inviteOpen && (
        <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setInviteOpen(false); }}>
          <section aria-labelledby="invite-editor-title" aria-modal="true" className="admin-modal admin-invite-modal" role="dialog">
            <div className="admin-modal-heading"><div><h2 id="invite-editor-title">{editingInvitationId ? "Edit pending invitation" : "Send an invite link"}</h2></div><button aria-label="Close invite dialog" className="admin-icon-button" onClick={() => setInviteOpen(false)} type="button"><X size={19} /></button></div>
            <p className="admin-modal-copy">{editingInvitationId ? "Saving changes creates a refreshed, single-use link and invalidates the previous link." : "The invite link works once and expires in 72 hours. Share it directly with the person you trust."}</p>
            {!createdInvite ? (
              <form className="admin-invite-form" onSubmit={saveInvitation}>
                <label>Email address<input autoComplete="email" onChange={(event) => setInviteEmail(event.target.value)} required type="email" value={inviteEmail} /></label>
                <label>Role<select onChange={(event) => setInviteRole(event.target.value)} value={inviteRole}>{STAFF_MANAGEMENT_ROLES.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}</select></label>
                <button className="admin-primary-button" disabled={busy} type="submit"><Plus size={16} /> {busy ? "Saving…" : editingInvitationId ? "Save and refresh link" : "Create invitation"}</button>
              </form>
            ) : (
              <div className="admin-created-invite">
                <label>Private invitation link<input readOnly value={createdInvite} /></label>
                <p>Send this link only to the person you invited. It expires after 72 hours and cannot be reused. Any previous link for this invitation is now invalid.</p>
                <button className="admin-primary-button" onClick={copyInvite} type="button"><ArrowDownToLine size={16} /> Copy invitation link</button>
              </div>
            )}
          </section>
        </div>
      )}

      {userForm && (
        <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setUserForm(null); }}>
          <section aria-labelledby="user-form-title" aria-modal="true" className="admin-modal admin-invite-modal" role="dialog">
            <div className="admin-modal-heading"><div><h2 id="user-form-title">{createdUser ? "User added" : "Add user"}</h2></div><button aria-label="Close add user" className="admin-icon-button" onClick={() => setUserForm(null)} type="button"><X size={19} /></button></div>
            {createdUser ? (
              <div className="admin-created-invite">
                <p>Give {createdUser.name} these sign-in details. The password is shown only once, and they will be asked to change it when they sign in.</p>
                <label>Email address<input readOnly value={createdUser.email} /></label>
                <label>Temporary password<input readOnly value={createdUser.password} /></label>
                <button className="admin-primary-button" onClick={() => setUserForm(null)} type="button"><Check size={16} /> Done</button>
              </div>
            ) : (
              <form className="admin-invite-form" onSubmit={addUser}>
                <label>Role<select onChange={(event) => setUserForm({ ...userForm, role: event.target.value })} value={userForm.role}>{STAFF_MANAGEMENT_ROLES.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}</select></label>
                <label>Full name<input autoComplete="off" maxLength={80} minLength={2} onChange={(event) => setUserForm({ ...userForm, name: event.target.value })} required value={userForm.name} /></label>
                <label>Email address<input autoComplete="off" maxLength={254} onChange={(event) => setUserForm({ ...userForm, email: event.target.value })} required type="email" value={userForm.email} /></label>
                {PROVIDER_APPLICATION_ROLES.includes(userForm.role) && (
                  <label>{userForm.role === USER_ROLES.tourGuide ? "Business name (optional)" : "Business name"}<input maxLength={120} onChange={(event) => setUserForm({ ...userForm, organizationName: event.target.value })} required={userForm.role !== USER_ROLES.tourGuide} value={userForm.organizationName} /></label>
                )}
                <label>Phone number (optional)<input maxLength={40} onChange={(event) => setUserForm({ ...userForm, phone: event.target.value })} type="tel" value={userForm.phone} /></label>
                <label>Temporary password<input autoComplete="off" maxLength={72} minLength={12} onChange={(event) => setUserForm({ ...userForm, password: event.target.value })} required value={userForm.password} /></label>
                {error && <p className="admin-form-error" role="alert">{error}</p>}
                <button className="admin-primary-button" disabled={busy} type="submit">{busy ? "Adding…" : "Add user"}</button>
              </form>
            )}
          </section>
        </div>
      )}

      {staffEditorOpen && (
        <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setStaffEditorOpen(false); }}>
          <section aria-labelledby="staff-editor-title" aria-modal="true" className="admin-modal admin-invite-modal" role="dialog">
            <div className="admin-modal-heading"><div><h2 id="staff-editor-title">Edit staff member</h2></div><button aria-label="Close staff editor" className="admin-icon-button" onClick={() => setStaffEditorOpen(false)} type="button"><X size={19} /></button></div>
            <p className="admin-modal-copy">Changing a staff member’s role signs out their active sessions. Suspended accounts stay suspended when edited.</p>
            <form className="admin-invite-form" onSubmit={saveStaff}>
              <label>Full name<input autoComplete="name" maxLength={80} minLength={2} onChange={(event) => setStaffForm({ ...staffForm, name: event.target.value })} required value={staffForm.name} /></label>
              <label>Email address<input autoComplete="email" maxLength={254} onChange={(event) => setStaffForm({ ...staffForm, email: event.target.value })} required type="email" value={staffForm.email} /></label>
              <label>Staff role<select onChange={(event) => setStaffForm({ ...staffForm, role: event.target.value })} value={staffForm.role}>{STAFF_MANAGEMENT_ROLES.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}</select></label>
              <button className="admin-primary-button" disabled={busy} type="submit">{busy ? "Saving…" : "Save staff details"}</button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
