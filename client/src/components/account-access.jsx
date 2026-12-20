"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { homePathForRole } from "../lib/redirects";

export default function AccountAccess({ mode = "login", redirectTo = "" }) {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [values, setValues] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const isRegister = mode === "register";

  const otherPage = `${isRegister ? "/login" : "/register"}${redirectTo ? `?redirect=${encodeURIComponent(redirectTo)}` : ""}`;

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      const response = await fetch(isRegister ? "/api/auth/register" : "/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isRegister ? values : { email: values.email, password: values.password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not access your account.");
      router.replace(result.user?.profile?.mustChangePassword ? "/account/password" : redirectTo || homePathForRole(result.user?.role));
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
    <div className="account-access page-width">
      <section className="account-access-card">
        <h1>{isRegister ? "Create your account" : "Sign in"}</h1>
        <p className="account-access-intro">
          {isRegister
            ? "Save places, book stays and plan your visits."
            : "One sign-in for travellers, tourism businesses and staff."}
        </p>

        <form className="account-access-form" onSubmit={submit}>
          {isRegister && (
            <label>
              Full name
              <input autoComplete="name" maxLength={80} onChange={(event) => updateValue("name", event.target.value)} required value={values.name} />
            </label>
          )}

          <label>
            Email address
            <input autoComplete="email" maxLength={254} onChange={(event) => updateValue("email", event.target.value)} required type="email" value={values.email} />
          </label>

          <label>
            Password
            <span className="account-password">
              <input autoComplete={isRegister ? "new-password" : "current-password"} minLength={isRegister ? 12 : undefined} onChange={(event) => updateValue("password", event.target.value)} required type={showPassword ? "text" : "password"} value={values.password} />
              <button aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((shown) => !shown)} type="button">
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </span>
            {isRegister && <small>Use at least 12 characters.</small>}
          </label>

          {error && <p className="account-form-error" role="alert">{error}</p>}
          <button className="account-access-submit" disabled={busy} type="submit">
            {busy ? <LoaderCircle className="account-spinner" size={17} /> : null}
            {busy ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
            {!busy && <ArrowRight size={16} />}
          </button>
        </form>

        <p className="account-access-switch">
          {isRegister ? "Already have an account?" : "New to Tour Salone?"}{" "}
          <Link href={otherPage}>{isRegister ? "Sign in" : "Create an account"}</Link>
        </p>
        {isRegister && <p className="account-access-note">Tourism business, guide or staff member? The Tour Salone administrator adds your account.</p>}
        <Link className="account-access-back" href="/hotels"><ArrowLeft size={14} /> Explore places to stay</Link>
      </section>

      <aside className="account-access-aside">
        <h2>Find your own<br />way to Salone.</h2>
        <p>From Freetown’s lively streets to quiet island shores, start planning a trip that feels like yours.</p>
      </aside>
    </div>
  );
}
