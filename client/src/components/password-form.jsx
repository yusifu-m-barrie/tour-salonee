"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { homePathForRole } from "../lib/redirects";

export default function PasswordForm() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result = await response.json();
      if (response.status === 401) {
        router.replace("/login?redirect=/account/password");
        return;
      }
      if (!response.ok) throw new Error(result.error || "Could not change your password.");
      router.replace(homePathForRole(result.role));
      router.refresh();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="account-access account-access-single page-width">
      <section className="account-access-card">
        <h1>Change your password</h1>
        <p className="account-access-intro">If an administrator added your account, replace the temporary password you were given.</p>
        <form className="account-access-form" onSubmit={submit}>
          <label>
            Current password
            <input autoComplete="current-password" onChange={(event) => setCurrentPassword(event.target.value)} required type="password" value={currentPassword} />
          </label>
          <label>
            New password
            <input autoComplete="new-password" minLength={12} onChange={(event) => setNewPassword(event.target.value)} required type="password" value={newPassword} />
            <small>Use at least 12 characters.</small>
          </label>
          {error && <p className="account-form-error" role="alert">{error}</p>}
          <button className="account-access-submit" disabled={busy} type="submit">{busy ? "Saving…" : "Change password"}</button>
        </form>
      </section>
    </div>
  );
}
