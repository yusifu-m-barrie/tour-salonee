import AdminAccessForm from "../../../components/admin-access-form";

export const metadata = { title: "Initial admin setup" };

export default function AdminSetupPage() {
  return <AdminAccessForm mode="setup" />;
}
