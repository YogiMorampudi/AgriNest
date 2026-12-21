import { AuthGuard } from "@/components/auth/auth-ui";
import DashboardShell from "@/components/dashboard/dashboard-shell";

export default function WorkerDashboardPage() {
  return <AuthGuard allowedRoles={["farm_worker"]}><DashboardShell /></AuthGuard>;
}
