"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Clock3, Compass, LogOut, MapPin, ShieldAlert } from "lucide-react";
import { PROVIDER_APPLICATION_ROLES, ROLE_LABELS, USER_ROLES } from "../lib/access-control";
import ProviderDashboard from "./provider-dashboard";
import TouristDashboard from "./tourist-dashboard";

function dateLabel(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));
}

export default function AccountWorkspace() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadAccount() {
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) {
          if (response.status === 401) {
            router.replace("/account");
            return;
          }
          throw new Error(result.error || "Could not load your account.");
        }

        if (result.user.role === USER_ROLES.superAdmin) {
          router.replace("/admin");
          return;
        }
        if (result.user.role === USER_ROLES.authorityAdmin || result.user.role === USER_ROLES.destinationManager) {
          router.replace("/authority");
          return;
        }

        let applicationResult = null;
        if (PROVIDER_APPLICATION_ROLES.includes(result.user.role)) {
          const applicationResponse = await fetch("/api/account/provider-application", { cache: "no-store" });
          applicationResult = await applicationResponse.json();
          if (!applicationResponse.ok) throw new Error(applicationResult.error || "Could not load your application.");
        }
        if (active) {
          setUser(result.user);
          setApplication(applicationResult?.application || null);
        }
      } catch (loadError) {
        if (active) setError(loadError.message || "Could not load your account.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadAccount();
    return () => { active = false; };
  }, [router]);

  async function signOut() {
    setError("");
    try {
      const response = await fetch("/api/auth/session", { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not sign out.");
      router.replace("/account");
      router.refresh();
    } catch (signOutError) {
      setError(signOutError.message || "Could not sign out.");
    }
  }

  if (loading) return <main className="workspace-loading"><span className="workspace-spinner" /> Loading your account…</main>;

  const status = application?.status || user?.status;
  const isPending = status === "pending";
  const isRejected = status === "rejected";
  const isProvider = user && PROVIDER_APPLICATION_ROLES.includes(user.role);

  if (user?.status === "active" && isProvider) return <ProviderDashboard user={user} />;
  if (user?.status === "active" && user.role === USER_ROLES.tourist) return <TouristDashboard user={user} />;

  return (
    <main className="account-workspace page-width">
      <header className="workspace-header">
        <Link aria-label="Tour Salone home" className="account-access-brand" href="/">
          <span className="account-access-brand-icon"><Compass size={21} /></span>
          <span><strong>tour salone</strong><small>YOUR WORKSPACE</small></span>
        </Link>
        <button className="workspace-signout" onClick={signOut} type="button"><LogOut size={15} /> Sign out</button>
      </header>

      <section className="workspace-welcome">
        <span className="workspace-kicker"><MapPin size={14} /> SIERRA LEONE · YOUR ACCOUNT</span>
        <h1>Good to see you, {user?.name?.split(" ")[0] || "there"}.</h1>
        <p>{ROLE_LABELS[user?.role] || "Tour Salone member"} account</p>
      </section>

      {error && <p className="account-form-error" role="alert">{error}</p>}

      {isProvider && (
        <section className={`workspace-status ${isPending ? "pending" : isRejected ? "rejected" : "approved"}`}>
          {isPending ? <Clock3 size={22} /> : isRejected ? <ShieldAlert size={22} /> : <CheckCircle2 size={22} />}
          <div>
            <h2>{isPending ? "Your application is being reviewed" : isRejected ? "Your application was not approved" : "Your provider account is active"}</h2>
            <p>
              {isPending
                ? "The tourism authority will review your details. You can continue to browse the site while you wait."
                : isRejected
                  ? (application?.reviewNote || "Please contact Tour Salone support if you have questions about this decision.")
                  : "Your provider account has been approved. Service management features will appear here as they become available."}
            </p>
            {application && <small>{application.roleLabel}{application.organizationName ? ` · ${application.organizationName}` : ""} · Submitted {dateLabel(application.createdAt)}</small>}
          </div>
        </section>
      )}

      {!isProvider && user?.status === "pending" && (
        <section className="workspace-status pending">
          <Clock3 size={22} />
          <div><h2>Your account is awaiting approval</h2><p>Some account permissions will be available after the tourism authority approves your access.</p></div>
        </section>
      )}

      {!isProvider && user?.status === "rejected" && (
        <section className="workspace-status rejected">
          <ShieldAlert size={22} />
          <div><h2>Account access was not approved</h2><p>Please contact Tour Salone support if you believe this is a mistake.</p></div>
        </section>
      )}

      <section className="workspace-card">
        <div><span className="workspace-kicker">PLAN YOUR VISIT</span><h2>Discover somewhere new.</h2><p>Explore stays and start planning your Sierra Leone trip.</p></div>
        <Link className="workspace-explore-button" href="/hotels">Explore places to stay <ArrowRight size={16} /></Link>
      </section>

      <footer className="workspace-footer"><span>Tour Salone · Made for Sierra Leone</span><Link href="/help">Need help?</Link></footer>
    </main>
  );
}
