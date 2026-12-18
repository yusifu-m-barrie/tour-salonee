"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Compass, LogOut, MapPin } from "lucide-react";
import { ROLE_LABELS } from "../lib/access-control";
import { DashboardThemeToggle, useDashboardTheme } from "./dashboard-theme";

export default function TmsDashboardShell({ user, title, eyebrow, active = "overview", navigation = [], children, toolbar }) {
  const router = useRouter();
  const { theme, toggleTheme } = useDashboardTheme();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setSigningOut(true);
    setError("");
    try {
      const response = await fetch("/api/auth/session", { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not sign out.");
      router.replace("/account");
      router.refresh();
    } catch (signOutError) {
      setError(signOutError.message || "Could not sign out.");
      setSigningOut(false);
    }
  }

  return (
    <div className="tms-dashboard" data-dashboard-theme={theme}>
      <aside className="tms-sidebar">
        <Link className="tms-brand" href="/">
          <span className="tms-brand-mark"><Compass size={21} /></span>
          <span><strong>tour salone</strong><small>TOURISM MANAGEMENT</small></span>
        </Link>
        <span className="tms-nav-caption">WORKSPACE</span>
        <nav aria-label="Dashboard sections" className="tms-nav">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <a className={item.id === active ? "is-active" : ""} href={item.href} key={item.id}>
                <Icon size={17} />{item.label}
                {item.count > 0 && <span className="tms-nav-count">{item.count}</span>}
              </a>
            );
          })}
        </nav>
        <div className="tms-sidebar-bottom">
          <span className="tms-country"><span className="sierra-flag"><i /><i /><i /></span><MapPin size={14} /> Sierra Leone</span>
          <div className="tms-sidebar-user">
            <span className="tms-avatar">{user?.name?.slice(0, 1).toUpperCase() || "U"}</span>
            <span><strong>{user?.name || "Tour Salone member"}</strong><small>{ROLE_LABELS[user?.role] || "Account"}</small></span>
          </div>
          <button className="tms-signout" disabled={signingOut} onClick={signOut} type="button"><LogOut size={16} />{signingOut ? "Signing out…" : "Sign out"}</button>
        </div>
      </aside>

      <section className="tms-main">
        <header className="tms-topbar">
          <div className="tms-breadcrumb"><span>Workspace</span><span>/</span><strong>{title}</strong></div>
          <div className="tms-topbar-actions">
            {toolbar}
            <DashboardThemeToggle onToggle={toggleTheme} theme={theme} />
            <button className="tms-mobile-signout" disabled={signingOut} onClick={signOut} type="button">
              <LogOut size={15} />{signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </header>
        <div className="tms-content">
          <div className="tms-page-heading">
            <div><span className="tms-eyebrow">{eyebrow}</span><h1>{title}</h1></div>
            <span className="tms-date-label">{new Intl.DateTimeFormat("en-SL", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</span>
          </div>
          {error && <p className="tms-inline-error" role="alert">{error}</p>}
          {children}
          <footer className="tms-page-footer"><span>Tour Salone · Tourism management for Sierra Leone</span><span>Freetown · SLE</span></footer>
        </div>
      </section>
    </div>
  );
}
