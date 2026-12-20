import { redirect } from "next/navigation";
import { safeRedirectPath } from "../../lib/redirects";

/** Keeps older /account links working now that sign-in lives at /login and /register. */
export default async function AccountPage({ searchParams }) {
  const query = await searchParams;
  const next = safeRedirectPath(query?.redirect);
  const path = query?.mode === "register" ? "/register" : "/login";
  redirect(next ? `${path}?redirect=${encodeURIComponent(next)}` : path);
}
