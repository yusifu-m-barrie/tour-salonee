import AccountAccess from "../../components/account-access";
import { safeRedirectPath } from "../../lib/redirects";

export const metadata = {
  title: "Sign in",
  description: "Sign in to your Tour Salone account.",
};

export default async function LoginPage({ searchParams }) {
  const query = await searchParams;
  return <AccountAccess mode="login" redirectTo={safeRedirectPath(query?.redirect)} />;
}
