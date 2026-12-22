import type { Metadata } from "next";
import { AuthGuard } from "@/components/auth/auth-ui";
import AuthenticatedHome from "@/components/marketplace/authenticated-home";

export const metadata: Metadata = {
  title: "Marketplace | AgriNest",
  description: "Authenticated AgriNest location-based produce marketplace.",
};

export default function Home() {
  return (
    <AuthGuard>
      <AuthenticatedHome />
    </AuthGuard>
  );
}
