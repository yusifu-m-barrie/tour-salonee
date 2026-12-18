import AdminAccessForm from "../../../components/admin-access-form";

export const metadata = { title: "Admin sign in" };

export default function AdminLoginPage() {
  return <AdminAccessForm mode="login" />;
}
