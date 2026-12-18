import AccountAccess from "../../components/account-access";

export const metadata = {
  title: "Your account | Tour Salone",
  description: "Sign in, create a traveller account, or apply to offer tourism services in Sierra Leone.",
};

export default async function AccountPage({ searchParams }) {
  const query = await searchParams;
  const redirect = typeof query?.redirect === "string" ? query.redirect : "";
  const redirectTo = redirect.startsWith("/")
    && !redirect.startsWith("//")
    && !redirect.startsWith("/\\")
    && !redirect.includes("\\")
    ? redirect
    : "/workspace";
  return <AccountAccess initialMode={query?.mode === "register" ? "register" : "login"} redirectTo={redirectTo} />;
}
