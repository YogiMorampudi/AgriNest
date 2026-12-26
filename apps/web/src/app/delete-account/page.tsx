import { Suspense } from "react";
import { DeleteAccountRoute } from "@/components/auth/auth-ui";

export default function DeleteAccountPage() {
  return (
    <Suspense fallback={<main className="auth-loading">Loading account deletion page…</main>}>
      <DeleteAccountRoute />
    </Suspense>
  );
}
