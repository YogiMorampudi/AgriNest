import { Suspense } from "react";
import { LoaderCircle } from "lucide-react";
import { LoginForm } from "@/components/auth/auth-ui";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="auth-loading" aria-live="polite">
          <LoaderCircle className="auth-spinner" size={24} />
          <span>Loading sign in…</span>
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
