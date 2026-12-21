import { Suspense } from "react";
import { ResetPasswordRoute } from "@/components/auth/auth-ui";

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<main className="auth-loading">Loading secure password reset…</main>}>
      <ResetPasswordRoute />
    </Suspense>
  );
}
