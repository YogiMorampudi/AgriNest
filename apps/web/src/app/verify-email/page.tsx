import { Suspense } from "react";
import { VerifyEmailRoute } from "@/components/auth/auth-ui";

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<main className="auth-loading">Loading email verification…</main>}>
      <VerifyEmailRoute />
    </Suspense>
  );
}
