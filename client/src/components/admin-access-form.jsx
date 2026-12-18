"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Compass, LoaderCircle, ShieldCheck } from "lucide-react";
import { USER_ROLES } from "../lib/access-control";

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
  const title = isSetup ? "Create your owner account" : isSignup ? "Accept your invitation" : "Welcome back";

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
        : isSignup
          ? "/api/admin/invitations/accept"
          : "/api/admin/session";
      const payload = {
        email: values.email,
        password: values.password,
        ...(isSetup || isSignup ? { name: values.name } : {}),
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
      router.replace(signedInRole === USER_ROLES.superAdmin
        ? "/admin"
        : signedInRole === USER_ROLES.authorityAdmin || signedInRole === USER_ROLES.destinationManager
          ? "/authority"
          : "/workspace");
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
          <span><strong>tour salone</strong><small>PROPERTY ADMIN</small></span>
        </Link>
        <span className="admin-auth-kicker"><ShieldCheck size={15} /> SECURE ADMIN ACCESS</span>
        <h1>{title}</h1>
        <p className="admin-auth-intro">
          {isSetup
            ? "Set up the first administrator for your property dashboard."
            : isSignup
              ? "Create your account with the email address this invitation was sent to."
              : "Sign in to manage stays and property information."}
        </p>
        {setupIssue && <p className="admin-form-error" role="alert">{setupIssue}</p>}

        <form className="admin-auth-form" onSubmit={submit}>
          {(isSetup || isSignup) && (
            <label>
              Full name
              <input autoComplete="name" maxLength={80} onChange={(event) => setValues({ ...values, name: event.target.value })} required value={values.name} />
            </label>
          )}
          <label>
            Admin email
            <input autoComplete="email" maxLength={254} onChange={(event) => setValues({ ...values, email: event.target.value })} required type="email" value={values.email} />
          </label>
          <label>
            Password
            <input autoComplete={isSetup || isSignup ? "new-password" : "current-password"} minLength={isSetup || isSignup ? 12 : 1} onChange={(event) => setValues({ ...values, password: event.target.value })} required type="password" value={values.password} />
            {(isSetup || isSignup) && <small>Use at least 12 characters.</small>}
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
            {busy ? "Please wait…" : isSetup ? "Create owner account" : isSignup ? "Accept invitation" : "Sign in"}
          </button>
        </form>

        {mode !== "setup" && (
          <Link className="admin-auth-back" href={mode === "signup" ? "/admin/login" : "/"}>
            <ArrowLeft size={15} /> {mode === "signup" ? "Back to admin sign in" : "Return to Tour Salone"}
          </Link>
        )}
      </section>
      <aside className="admin-auth-aside">
        <span>SIERRA LEONE · YOUR STAYS</span>
        <h2>Local places.<br /><em>Thoughtfully managed.</em></h2>
        <p>Keep property details, publishing and admin access together in one place.</p>
        <span className="admin-auth-aside-rule" />
      </aside>
    </div>
  );
}
