import AccountAccess from "../../components/account-access";
import { safeRedirectPath } from "../../lib/redirects";

export const metadata = {
  title: "Create an account",
  description: "Create a traveller account to book stays and visits in Sierra Leone.",
};

export default async function RegisterPage({ searchParams }) {
  const query = await searchParams;
  return <AccountAccess mode="register" redirectTo={safeRedirectPath(query?.redirect)} />;
}
