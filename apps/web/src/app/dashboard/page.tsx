import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/auth-ui";
import DashboardShell from "@/components/dashboard/dashboard-shell";

export const metadata: Metadata = {
  title: "Dashboard | AgriNest",
  description: "Your secure AgriNest farm workspace.",
};

export default function DashboardPage() {
  return <AuthGuard><DashboardShell /></AuthGuard>;
}
