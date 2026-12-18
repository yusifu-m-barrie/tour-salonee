"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Compass, LoaderCircle, ShieldCheck } from "lucide-react";
import { PROVIDER_APPLICATION_ROLES, ROLE_LABELS, USER_ROLES } from "../lib/access-control";

const providerRoles = [
  USER_ROLES.tourOperator,
  USER_ROLES.tourGuide,
  USER_ROLES.accommodationManager,
  USER_ROLES.transportProvider,
];

export default function AccountAccess({ initialMode = "login", redirectTo = "/workspace" }) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode);
  const [role, setRole] = useState(USER_ROLES.tourist);
  const [values, setValues] = useState({
    name: "",
    email: "",
    password: "",
    organizationName: "",
    phone: "",
    applicationNote: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const isRegister = mode === "register";
  const isProvider = PROVIDER_APPLICATION_ROLES.includes(role);
  const isGuide = role === USER_ROLES.tourGuide;

  function changeMode(nextMode) {
    setError("");
    setMode(nextMode);
    const query = new URLSearchParams();
    if (nextMode === "register") query.set("mode", "register");
    if (redirectTo !== "/workspace") query.set("redirect", redirectTo);
    router.replace(`/account${query.size ? `?${query.toString()}` : ""}`, { scroll: false });
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      const response = await fetch(isRegister ? "/api/auth/register" : "/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isRegister ? { ...values, role } : { email: values.email, password: values.password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not access your account.");
      router.replace(isRegister && role !== USER_ROLES.tourist ? "/workspace" : redirectTo);
      router.refresh();
    } catch (requestError) {
      setError(requestError.message || "Could not reach the account service.");
    } finally {
      setBusy(false);
    }
  }

  function updateValue(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  return (
    <main className="account-access page-width">
      <section className="account-access-card">
        <Link aria-label="Tour Salone home" className="account-access-brand" href="/">
          <span className="account-access-brand-icon"><Compass size={22} /></span>
          <span><strong>tour salone</strong><small>DISCOVER SIERRA LEONE</small></span>
        </Link>

        <span className="account-access-kicker"><ShieldCheck size={15} /> YOUR TOUR SALONE ACCOUNT</span>
        <h1>{isRegister ? "Start your Sierra Leone journey." : "Welcome back."}</h1>
        <p className="account-access-intro">
          {isRegister
            ? "Create a traveller account, or apply to share your tourism service with visitors."
            : "Sign in to manage your trips, applications and account details."}
        </p>

        <form className="account-access-form" onSubmit={submit}>
          {isRegister && (
            <>
              <label>
                I am joining as
                <select onChange={(event) => setRole(event.target.value)} value={role}>
                  <option value={USER_ROLES.tourist}>Tourist / traveller</option>
                  {providerRoles.map((providerRole) => (
                    <option key={providerRole} value={providerRole}>{ROLE_LABELS[providerRole]}</option>
                  ))}
                </select>
              </label>
              {isProvider && (
                <div className="account-application-note">
                  Provider accounts are reviewed by the tourism authority before they can manage services.
                </div>
              )}
              <label>
                Full name
                <input autoComplete="name" maxLength={80} onChange={(event) => updateValue("name", event.target.value)} required value={values.name} />
              </label>
            </>
          )}

          <label>
            Email address
            <input autoComplete="email" maxLength={254} onChange={(event) => updateValue("email", event.target.value)} required type="email" value={values.email} />
          </label>

          {isRegister && isProvider && (
            <>
              {!isGuide && (
                <label>
                  Business or service name
                  <input maxLength={120} onChange={(event) => updateValue("organizationName", event.target.value)} required value={values.organizationName} />
                </label>
              )}
              <label>
                Phone number <span className="account-field-optional">optional</span>
                <input autoComplete="tel" maxLength={40} onChange={(event) => updateValue("phone", event.target.value)} type="tel" value={values.phone} />
              </label>
              <label>
                {isGuide ? "Experience and qualifications" : "Tell us about your service"}
                <textarea maxLength={2000} minLength={20} onChange={(event) => updateValue("applicationNote", event.target.value)} placeholder="Share relevant experience, services, locations, and any details that will help us review your application." required rows={4} value={values.applicationNote} />
                <small>Please include at least 20 characters.</small>
              </label>
            </>
          )}

          <label>
            Password
            <input autoComplete={isRegister ? "new-password" : "current-password"} minLength={isRegister ? 12 : undefined} onChange={(event) => updateValue("password", event.target.value)} required type="password" value={values.password} />
            {isRegister && <small>Use at least 12 characters.</small>}
          </label>

          {error && <p className="account-form-error" role="alert">{error}</p>}
          <button className="account-access-submit" disabled={busy} type="submit">
            {busy ? <LoaderCircle className="account-spinner" size={17} /> : null}
            {busy ? "Please wait…" : isRegister ? (isProvider ? "Submit application" : "Create traveller account") : "Sign in"}
            {!busy && <ArrowRight size={16} />}
          </button>
        </form>

        <p className="account-access-switch">
          {isRegister ? "Already have an account?" : "New to Tour Salone?"}{" "}
          <button onClick={() => changeMode(isRegister ? "login" : "register")} type="button">
            {isRegister ? "Sign in" : "Create an account"}
          </button>
        </p>
        <Link className="account-access-back" href="/hotels"><ArrowLeft size={14} /> Explore places to stay</Link>
      </section>

      <aside className="account-access-aside">
        <span className="account-access-flag"><i /><i /><i /></span>
        <span>DISCOVER SIERRA LEONE</span>
        <h2>Find your own<br /><em>way to Salone.</em></h2>
        <p>From Freetown’s lively streets to quiet island shores, start planning a trip that feels like yours.</p>
        <span className="account-access-aside-rule" />
      </aside>
    </main>
  );
}
