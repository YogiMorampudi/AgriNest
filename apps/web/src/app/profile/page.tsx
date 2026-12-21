"use client";

import { AuthGuard, ProfilePage } from "@/components/auth/auth-ui";

export default function AccountProfilePage() {
  return <AuthGuard><ProfilePage /></AuthGuard>;
}
