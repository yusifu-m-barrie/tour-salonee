import AdminAccessForm from "../../../components/admin-access-form";

export const metadata = { title: "Admin invitation signup" };

export default async function AdminSignupPage({ searchParams }) {
  const query = await searchParams;
  return <AdminAccessForm inviteToken={typeof query.token === "string" ? query.token : ""} mode="signup" />;
}
