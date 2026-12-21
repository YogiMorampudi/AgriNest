import { AuthGuard } from "@/components/auth/auth-ui";
import DashboardShell from "@/components/dashboard/dashboard-shell";

export default function AdminDashboardPage() {
  return <AuthGuard allowedRoles={["super_admin"]}><DashboardShell /></AuthGuard>;
}
