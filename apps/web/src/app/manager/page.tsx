import { AuthGuard } from "@/components/auth/auth-ui";
import DashboardShell from "@/components/dashboard/dashboard-shell";

export default function ManagerDashboardPage() {
  return <AuthGuard allowedRoles={["farm_manager"]}><DashboardShell /></AuthGuard>;
}
