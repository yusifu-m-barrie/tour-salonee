"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Compass, LoaderCircle } from "lucide-react";
import { homePathForRole } from "../lib/redirects";

const initialSetupState = {
  name: "",
  email: "",
  password: "",
  setupKey: "",
};

export default function AdminAccessForm({ mode, inviteToken = "" }) {
  const router = useRouter();
  const [values, setValues] = useState(initialSetupState);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [setupReady, setSetupReady] = useState(mode !== "setup");
  const [setupIssue, setSetupIssue] = useState("");

  useEffect(() => {
    if (mode !== "setup") return undefined;
    let active = true;

    fetch("/api/admin/setup", { cache: "no-store" })
      .then(async (response) => {
        const status = await response.json();
        if (!response.ok) throw new Error(status.error || "Could not check the initial setup status.");
        if (!status.databaseConfigured) throw new Error("Set DATABASE_URL in client/.env.local before setting up the owner account.");
        if (!status.setupEnabled) throw new Error("Set ADMIN_SETUP_KEY in client/.env.local before setting up the owner account.");
        if (!status.setupRequired) throw new Error("Initial admin setup is already complete. Sign in instead.");
        if (active) setSetupReady(true);
      })
      .catch((statusError) => {
        if (active) setSetupIssue(statusError.message || "Could not check initial setup.");
      });

    return () => { active = false; };
  }, [mode]);

  const isSetup = mode === "setup";
  const isSignup = mode === "signup";
  const title = isSetup ? "Create your owner account" : "Accept your invitation";

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      if (isSetup) {
        const statusResponse = await fetch("/api/admin/setup", { cache: "no-store" });
        const status = await statusResponse.json();
        if (!statusResponse.ok || !status.setupRequired || !status.setupEnabled) {
          throw new Error(status.error || "Initial setup is unavailable. Check your admin configuration.");
        }
      }

      const endpoint = isSetup
        ? "/api/admin/setup"
        : "/api/admin/invitations/accept";
      const payload = {
        email: values.email,
        password: values.password,
        name: values.name,
        ...(isSetup ? { setupKey: values.setupKey } : {}),
        ...(isSignup ? { token: inviteToken } : {}),
      };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not complete the request.");
      const signedInRole = result.user?.role || result.admin?.role;
      router.replace(homePathForRole(signedInRole));
      router.refresh();
    } catch (requestError) {
      setError(requestError.message || "Could not reach the admin service.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-auth-page">
      <section className="admin-auth-card">
        <Link aria-label="Tour Salone home" className="admin-auth-brand" href="/">
          <span className="admin-brand-icon"><Compass size={23} /></span>
          <span><strong>tour salone</strong><small>Tourism management</small></span>
        </Link>
        <h1>{title}</h1>
        <p className="admin-auth-intro">
          {isSetup
            ? "Set up the first administrator for your property dashboard."
            : "Create your account with the email address this invitation was sent to."}
        </p>
        {setupIssue && <p className="admin-form-error" role="alert">{setupIssue}</p>}

        <form className="admin-auth-form" onSubmit={submit}>
          <label>
            Full name
            <input autoComplete="name" maxLength={80} onChange={(event) => setValues({ ...values, name: event.target.value })} required value={values.name} />
          </label>
          <label>
            Email address
            <input autoComplete="email" maxLength={254} onChange={(event) => setValues({ ...values, email: event.target.value })} required type="email" value={values.email} />
          </label>
          <label>
            Password
            <input autoComplete="new-password" minLength={12} onChange={(event) => setValues({ ...values, password: event.target.value })} required type="password" value={values.password} />
            <small>Use at least 12 characters.</small>
          </label>
          {isSetup && (
            <label>
              One-time setup key
              <input autoComplete="off" onChange={(event) => setValues({ ...values, setupKey: event.target.value })} required type="password" value={values.setupKey} />
              <small>This is the ADMIN_SETUP_KEY configured on the server.</small>
            </label>
          )}
          {error && <p className="admin-form-error" role="alert">{error}</p>}
          {isSignup && !inviteToken && <p className="admin-form-error" role="alert">This invitation link is missing its token.</p>}
          <button className="admin-primary-button" disabled={busy || (isSignup && !inviteToken) || (isSetup && !setupReady)} type="submit">
            {busy ? <LoaderCircle className="admin-spinner" size={17} /> : null}
            {busy ? "Please wait…" : isSetup ? "Create owner account" : "Accept invitation"}
          </button>
        </form>

        <Link className="admin-auth-back" href="/login">
          <ArrowLeft size={16} /> Back to sign in
        </Link>
      </section>
      <aside className="admin-auth-aside">
        <h2>Local places.<br />Thoughtfully managed.</h2>
        <p>Keep property details, publishing and admin access together in one place.</p>
      </aside>
    </div>
  );
}
