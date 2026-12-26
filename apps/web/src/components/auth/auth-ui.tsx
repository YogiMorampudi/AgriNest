"use client";

import { useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Leaf, LoaderCircle, Sprout } from "lucide-react";
import { ApiError, authRequest, clearClientSession, type AccountProfile } from "@/lib/auth-client";
import { consumeSignedOutRedirect, roleDashboard, safeNextPath, useAuth } from "./auth-provider";

export function AuthFrame({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const { user } = useAuth();
  const homeHref = user ? "/" : "/login";
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const updateTheme = () => setDark(window.localStorage.getItem("agrinest-theme") === "dark");
    updateTheme();
    window.addEventListener("storage", updateTheme);
    window.addEventListener("agrinest-theme-change", updateTheme);
    return () => {
      window.removeEventListener("storage", updateTheme);
      window.removeEventListener("agrinest-theme-change", updateTheme);
    };
  }, []);

  return (
    <main className={`auth-page ${dark ? "auth-theme-dark" : ""}`}>
      <div className="auth-ambient auth-ambient-one" aria-hidden="true" />
      <div className="auth-ambient auth-ambient-two" aria-hidden="true" />
      <Link href={homeHref} className="auth-brand" aria-label="AgriNest home">
        <span className="auth-brand-mark"><Sprout size={19} /></span>
        <span>agri<span>nest</span></span>
      </Link>
      <div className="auth-layout">
        <section className="auth-promo">
          <span className="auth-promo-icon"><Leaf size={19} /></span>
          <p className="auth-eyebrow">A CLEARER WAY TO GROW</p>
          <h1>Rooted in good work. Ready for what&apos;s next.</h1>
          <p className="auth-promo-copy">
            Bring the people, plans, and progress of your farm together in one thoughtful workspace.
          </p>
          <div className="auth-promo-note">
            <span className="auth-promo-dot" />
            <span>Built for every season and every grower</span>
          </div>
          <div className="auth-promo-art" aria-hidden="true">
            <div className="auth-orbit auth-orbit-one" />
            <div className="auth-orbit auth-orbit-two" />
            <Sprout className="auth-art-sprout" size={88} strokeWidth={0.9} />
          </div>
        </section>
        <section className="auth-card" aria-labelledby="auth-title">
          <div className="auth-card-heading">
            <p className="auth-eyebrow">{eyebrow}</p>
            <h2 id="auth-title">{title}</h2>
            <p>{description}</p>
          </div>
          {children}
          <p className="auth-legal">
            By continuing, you agree to AgriNest&apos;s <Link href="/terms">Terms</Link> and{" "}
            <Link href="/privacy">Privacy Policy</Link>.
          </p>
        </section>
      </div>
      <Link href={homeHref} className="auth-back-home"><ArrowLeft size={15} /> {user ? "Back to AgriNest" : "Back to sign in"}</Link>
    </main>
  );
}

export function AuthInput({
  label,
  type = "text",
  name,
  autoComplete,
  required = true,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
}) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";
  return (
    <label className="auth-field">
      <span>{label}</span>
      <span className="auth-input-wrap">
        <input
          {...props}
          name={name}
          type={isPassword && visible ? "text" : type}
          autoComplete={autoComplete}
          required={required}
        />
        {isPassword && (
          <button
            type="button"
            className="auth-password-toggle"
            onClick={() => setVisible((current) => !current)}
            aria-label={visible ? "Hide password" : "Show password"}
          >
            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        )}
      </span>
    </label>
  );
}

export function AuthSubmit({
  children,
  loading,
}: {
  children: ReactNode;
  loading: boolean;
}) {
  return (
    <button className="auth-submit" type="submit" disabled={loading}>
      {loading ? <LoaderCircle className="auth-spinner" size={17} /> : children}
      {!loading && <ArrowRight size={16} />}
    </button>
  );
}

function ApiErrorMessage({ message }: { message: string }) {
  if (!message) return null;
  return <p className="auth-error" role="alert">{message}</p>;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const { user, loading: authLoading, login } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [verificationRequired, setVerificationRequired] = useState(false);

  useEffect(() => {
    if (user) router.replace(safeNextPath(nextParam, user.role));
  }, [nextParam, router, user]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setVerificationRequired(false);
    const form = new FormData(event.currentTarget);
    try {
      const profile = await login({
        email: String(form.get("email")),
        password: String(form.get("password")),
        remember_me: form.get("remember_me") === "on",
      });
      router.replace(safeNextPath(nextParam, profile.role));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to sign in.");
      setVerificationRequired(reason instanceof ApiError && reason.status === 403);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame
      eyebrow="WELCOME BACK"
      title="Sign in to your farm"
      description={nextParam ? "Sign in to access AgriNest and continue to your requested page." : "Pick up where your work left off."}
    >
      <form className="auth-form" onSubmit={submit}>
        <AuthInput label="Email address" name="email" type="email" autoComplete="email" placeholder="you@yourfarm.com" />
        <AuthInput label="Password" name="password" type="password" autoComplete="current-password" placeholder="Enter your password" />
        <div className="auth-options">
          <label className="auth-checkbox"><input type="checkbox" name="remember_me" /><span>Keep me signed in</span></label>
          <Link href="/forgot-password">Forgot password?</Link>
        </div>
        <ApiErrorMessage message={error} />
        {verificationRequired && <Link className="auth-resend-link" href="/resend-verification">Send a new verification email</Link>}
        <AuthSubmit loading={busy || authLoading}>Sign in</AuthSubmit>
      </form>
      <p className="auth-switch">New to AgriNest? <Link href="/register">Create an account</Link></p>
    </AuthFrame>
  );
}

export function RegisterForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    try {
      await authRequest("/api/v1/auth/register/", {
        method: "POST",
        body: JSON.stringify({
          ...payload,
          terms_accepted: form.get("terms_accepted") === "on",
        }),
      }, false);
      setSuccess(true);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Unable to create the account.");
    } finally {
      setBusy(false);
    }
  }

  if (success) {
    return (
      <AuthFrame eyebrow="ONE LAST STEP" title="Check your inbox" description="We sent you a secure link to verify your email address.">
        <div className="auth-success-panel">
          <span><Leaf size={20} /></span>
          <p>Your account is ready. Verify your email before signing in.</p>
          <Link className="auth-submit auth-submit-link" href="/login">Go to sign in <ArrowRight size={16} /></Link>
        </div>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame eyebrow="START GROWING" title="Create your account" description="Set up your farm workspace in just a few steps.">
      <form className="auth-form auth-register-form" onSubmit={submit}>
        <AuthInput label="Full name" name="full_name" autoComplete="name" placeholder="Your full name" />
        <div className="auth-field-row">
          <AuthInput label="Email address" name="email" type="email" autoComplete="email" placeholder="you@yourfarm.com" />
          <AuthInput label="Mobile number" name="mobile_number" type="tel" autoComplete="tel" placeholder="+1 415 555 0123" />
        </div>
        <div className="auth-field-row">
          <AuthInput label="Password" name="password" type="password" autoComplete="new-password" minLength={12} placeholder="At least 12 characters" />
          <AuthInput label="Confirm password" name="password_confirmation" type="password" autoComplete="new-password" minLength={12} placeholder="Enter it again" />
        </div>
        <div className="auth-field-row">
          <AuthInput label="Country" name="country" autoComplete="country-name" placeholder="Country" />
          <AuthInput label="State / region" name="state" autoComplete="address-level1" placeholder="State or region" />
        </div>
        <label className="auth-field">
          <span>Account type</span>
          <select name="account_type" defaultValue="farmer" required>
            <option value="farmer">Farmer</option>
            <option value="farm_manager">Farm Manager</option>
            <option value="agricultural_business">Agricultural Business</option>
          </select>
        </label>
        <label className="auth-checkbox auth-terms">
          <input type="checkbox" name="terms_accepted" required />
          <span>I agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.</span>
        </label>
        <ApiErrorMessage message={error} />
        <AuthSubmit loading={busy}>Create account</AuthSubmit>
      </form>
      <p className="auth-switch">Already have an account? <Link href="/login">Sign in</Link></p>
    </AuthFrame>
  );
}

export function ForgotPasswordForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await authRequest("/api/v1/auth/forgot-password/", {
        method: "POST",
        body: JSON.stringify({ email: form.get("email") }),
      }, false);
      setSent(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to request a reset link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame
      eyebrow="ACCOUNT RECOVERY"
      title={sent ? "Check your inbox" : "Reset your password"}
      description={sent ? "If an account exists for that email, reset instructions are on their way." : "Enter your email and we’ll send a secure password reset link."}
    >
      {!sent && (
        <form className="auth-form" onSubmit={submit}>
          <AuthInput label="Email address" name="email" type="email" autoComplete="email" placeholder="you@yourfarm.com" />
          <ApiErrorMessage message={error} />
          <AuthSubmit loading={busy}>Send reset link</AuthSubmit>
        </form>
      )}
      <p className="auth-switch"><Link href="/login"><ArrowLeft size={14} /> Return to sign in</Link></p>
    </AuthFrame>
  );
}

export function ResendVerificationForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await authRequest("/api/v1/auth/resend-verification/", {
        method: "POST",
        body: JSON.stringify({ email: form.get("email") }),
      }, false);
      setSent(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to request a verification email.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame
      eyebrow="EMAIL VERIFICATION"
      title={sent ? "Check your inbox" : "Resend verification"}
      description={sent ? "If your account needs verification, a new link has been sent." : "Enter your account email and we’ll send a new verification link if needed."}
    >
      {!sent && (
        <form className="auth-form" onSubmit={submit}>
          <AuthInput label="Email address" name="email" type="email" autoComplete="email" placeholder="you@yourfarm.com" />
          <ApiErrorMessage message={error} />
          <AuthSubmit loading={busy}>Send verification link</AuthSubmit>
        </form>
      )}
      <p className="auth-switch"><Link href="/login"><ArrowLeft size={14} /> Return to sign in</Link></p>
    </AuthFrame>
  );
}

export function ResetPasswordForm({ uid, token }: { uid: string; token: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await authRequest("/api/v1/auth/reset-password/", {
        method: "POST",
        body: JSON.stringify({
          uid,
          token,
          password: form.get("password"),
          password_confirmation: form.get("password_confirmation"),
        }),
      }, false);
      setComplete(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to reset the password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame
      eyebrow="SECURE YOUR ACCOUNT"
      title={complete ? "Password updated" : "Choose a new password"}
      description={complete ? "Your password was changed. You can now sign in." : "Use at least 12 characters and choose a password you haven’t used before."}
    >
      {complete ? (
        <Link className="auth-submit auth-submit-link" href="/login">Continue to sign in <ArrowRight size={16} /></Link>
      ) : uid && token ? (
        <form className="auth-form" onSubmit={submit}>
          <AuthInput label="New password" name="password" type="password" autoComplete="new-password" minLength={12} placeholder="At least 12 characters" />
          <AuthInput label="Confirm new password" name="password_confirmation" type="password" autoComplete="new-password" minLength={12} placeholder="Enter it again" />
          <ApiErrorMessage message={error} />
          <AuthSubmit loading={busy}>Save new password</AuthSubmit>
        </form>
      ) : (
        <div className="auth-error" role="alert">This reset link is incomplete. Request a new one to continue.</div>
      )}
    </AuthFrame>
  );
}

export function ResetPasswordRoute() {
  const searchParams = useSearchParams();
  return (
    <ResetPasswordForm
      uid={searchParams.get("uid") ?? ""}
      token={searchParams.get("token") ?? ""}
    />
  );
}

export function VerifyEmailView({ token }: { token: string }) {
  const router = useRouter();
  const [message, setMessage] = useState(
    token ? "Verifying your email address…" : "This verification link is incomplete. Request a new verification email.",
  );
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    if (!token) return () => { active = false; };
    void authRequest<{ detail: string }>("/api/v1/auth/verify-email/", {
      method: "POST",
      body: JSON.stringify({ token }),
    }, false).then((response) => {
      if (active) {
        setMessage(response.detail);
        setSuccess(true);
      }
    }).catch((reason: unknown) => {
      if (active) setMessage(reason instanceof Error ? reason.message : "This verification link is invalid or expired.");
    });
    return () => { active = false; };
  }, [token]);

  return (
    <AuthFrame eyebrow="EMAIL VERIFICATION" title={success ? "You’re verified" : "Confirming your email"} description={message}>
      <div className="auth-success-panel">
        {success ? <Leaf size={20} /> : <LoaderCircle className="auth-spinner" size={20} />}
        {success && <button className="auth-submit" type="button" onClick={() => router.push("/login")}>Continue to sign in <ArrowRight size={16} /></button>}
      </div>
    </AuthFrame>
  );
}

export function VerifyEmailRoute() {
  const searchParams = useSearchParams();
  return <VerifyEmailView token={searchParams.get("token") ?? ""} />;
}

export function AuthGuard({
  children,
  allowedRoles,
}: {
  children: ReactNode;
  allowedRoles?: AccountProfile["role"][];
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !user) {
      if (consumeSignedOutRedirect()) {
        router.replace("/login");
        return;
      }
      const intended = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      router.replace(
        intended && intended !== "/" && intended !== "/login"
          ? `/login?next=${encodeURIComponent(intended)}`
          : "/login",
      );
    } else if (!loading && user && allowedRoles && !allowedRoles.includes(user.role)) {
      router.replace(roleDashboard(user.role));
    }
  }, [allowedRoles, loading, router, user]);
  if (loading || !user || (allowedRoles && !allowedRoles.includes(user.role))) {
    return <main className="auth-loading" aria-live="polite"><LoaderCircle className="auth-spinner" size={24} /><span>Checking your secure session…</span></main>;
  }
  return children;
}

export function DeleteAccountRoute() {
  const searchParams = useSearchParams();
  return <DeleteAccountView initialToken={searchParams.get("token") ?? ""} />;
}

function extractDeletionToken(raw: string): string {
  const trimmed = raw.trim();
  const idx = trimmed.indexOf("token=");
  if (idx === -1) return trimmed;
  return decodeURIComponent(trimmed.slice(idx + 6).split("&")[0]);
}

export function DeleteAccountView({ initialToken }: { initialToken: string }) {
  const { user, refreshProfile } = useAuth();
  const [token, setToken] = useState(initialToken);
  const [reason, setReason] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [requested, setRequested] = useState(false);
  const [deletedMessage, setDeletedMessage] = useState("");

  async function requestDeletion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await authRequest<{ detail: string }>(
        "/api/v1/auth/request-account-deletion/",
        {
          method: "POST",
          body: JSON.stringify({
            email: form.get("email"),
            reason: reason.trim(),
          }),
        },
        false,
      );
      setRequested(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit deletion request.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeletion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedToken = extractDeletionToken(token);
    if (!cleanedToken) {
      setError("Paste the deletion confirmation token or link from your email.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await authRequest<{ detail: string }>(
        "/api/v1/auth/confirm-account-deletion/",
        {
          method: "POST",
          body: JSON.stringify({
            token: cleanedToken,
            confirmation: confirmation.trim().toUpperCase(),
          }),
        },
        false,
      );
      clearClientSession();
      if (user) {
        await refreshProfile().catch(() => undefined);
      }
      setDeletedMessage(res.detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to confirm account deletion.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame
      eyebrow="DATA & ACCOUNT DELETION"
      title={
        deletedMessage
          ? "Account deleted"
          : token
            ? "Confirm account deletion"
            : "Request account deletion"
      }
      description={
        deletedMessage
          ? "Your account has been permanently deactivated and personal details anonymized."
          : token
            ? "Confirm below to permanently remove personal profile details, credentials, push tokens, saved items, and solo listings."
            : "Enter the email registered to your AgriNest account. We will send a single-use confirmation link without exposing account details."
      }
    >
      {deletedMessage ? (
        <div className="auth-success-panel">
          <p>{deletedMessage}</p>
          <Link className="auth-submit auth-submit-link" href="/register">
            Create a new account <ArrowRight size={16} />
          </Link>
        </div>
      ) : token ? (
        <form className="auth-form" onSubmit={confirmDeletion}>
          <div className="profile-role" style={{ gridTemplateColumns: "1fr", gap: 6 }}>
            <span style={{ lineHeight: 1.5 }}>
              Deletes profile PII (name, email, phone, location), push tokens, notifications, bookmarks,
              enquiries, and un-ordered listings/solo farms. Counterparty historical order amounts remain
              anonymized for accounting continuity.
            </span>
          </div>
          <AuthInput
            label="Deletion link or token"
            name="token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste token from email"
          />
          <AuthInput
            label='Type "DELETE" to confirm'
            name="confirmation"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder="DELETE"
          />
          <ApiErrorMessage message={error} />
          <AuthSubmit loading={busy}>Permanently delete account</AuthSubmit>
        </form>
      ) : requested ? (
        <div className="auth-success-panel">
          <p>
            If an active AgriNest account matches that email, a confirmation link valid for 1 hour
            has been sent.
          </p>
          <button
            type="button"
            className="auth-secondary-button"
            onClick={() => setToken(" ")}
          >
            I already have a confirmation token
          </button>
        </div>
      ) : (
        <form className="auth-form" onSubmit={requestDeletion}>
          <div className="profile-role" style={{ gridTemplateColumns: "1fr", gap: 6 }}>
            <span style={{ lineHeight: 1.5 }}>
              Signed-in users can also delete immediately inside Profile Settings or in the Android app
              (Settings → Delete Account).
            </span>
          </div>
          <AuthInput
            label="Registered email address"
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={user?.email ?? ""}
            placeholder="you@yourfarm.com"
          />
          <label className="auth-field">
            <span>Reason (optional)</span>
            <input
              name="reason"
              type="text"
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="No longer using the service"
            />
          </label>
          <ApiErrorMessage message={error} />
          <AuthSubmit loading={busy}>Email deletion confirmation link</AuthSubmit>
        </form>
      )}
      <p className="auth-switch">
        <Link href="/privacy">Privacy notice</Link>
        {" • "}
        <Link href="/login">Sign in</Link>
      </p>
    </AuthFrame>
  );
}

export function ProfilePage() {
  const router = useRouter();
  const { user, refreshProfile, logout } = useAuth();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);

  if (!user) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await authRequest<AccountProfile>("/api/v1/auth/me/", {
        method: "PATCH",
        body: JSON.stringify({
          full_name: form.get("full_name"),
          mobile_number: form.get("mobile_number"),
          country: form.get("country"),
          state: form.get("state"),
        }),
      });
      await refreshProfile();
      setMessage("Your profile has been updated.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update your profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDeleteBusy(true);
    setDeleteError("");
    try {
      await authRequest<{ detail: string }>("/api/v1/auth/delete-account/", {
        method: "POST",
        body: JSON.stringify({
          password: deletePassword,
          confirmation: deleteConfirm.trim().toUpperCase(),
        }),
      });
      clearClientSession();
      router.replace("/login");
    } catch (reason) {
      setDeleteError(reason instanceof Error ? reason.message : "Unable to delete account.");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <AuthFrame eyebrow="YOUR ACCOUNT" title="Profile settings" description="Manage the contact details associated with your account.">
      <form className="auth-form" onSubmit={submit}>
        <AuthInput label="Full name" name="full_name" autoComplete="name" defaultValue={user.full_name} />
        <AuthInput label="Email address" name="email" type="email" autoComplete="email" defaultValue={user.email} disabled />
        <AuthInput label="Mobile number" name="mobile_number" type="tel" autoComplete="tel" defaultValue={user.mobile_number} />
        <div className="auth-field-row">
          <AuthInput label="Country" name="country" defaultValue={user.country} />
          <AuthInput label="State / region" name="state" defaultValue={user.state} />
        </div>
        <div className="profile-role">
          <span>Account role</span><strong>{user.role.replaceAll("_", " ")}</strong>
          <span>Email status</span><strong>{user.email_verified ? "Verified" : "Not verified"}</strong>
        </div>
        {message && <p className="auth-success" role="status">{message}</p>}
        <ApiErrorMessage message={error} />
        <AuthSubmit loading={busy}>Save profile</AuthSubmit>
      </form>
      <button className="auth-secondary-button" type="button" onClick={() => void logout()}>Sign out</button>

      <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid rgba(40,84,55,.12)" }}>
        {!deleteOpen ? (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              className="auth-secondary-button"
              style={{ margin: 0, color: "#9c3e37" }}
              onClick={() => setDeleteOpen(true)}
            >
              Delete account
            </button>
            <Link href="/delete-account" style={{ fontSize: 11, color: "#718174" }}>
              Deletion policy page
            </Link>
          </div>
        ) : (
          <form className="auth-form" onSubmit={handleDeleteAccount}>
            <p className="auth-error" style={{ marginBottom: 0 }}>
              Permanent action: removes profile details, login credentials, push tokens, saved items,
              and solo listings. Counterparty order history remains anonymized.
            </p>
            <AuthInput
              label="Current password"
              name="delete_password"
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Enter current password"
            />
            <AuthInput
              label='Type "DELETE" to confirm'
              name="delete_confirmation"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder="DELETE"
            />
            <ApiErrorMessage message={deleteError} />
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button
                type="submit"
                className="auth-submit"
                disabled={deleteBusy || deleteConfirm.trim().toUpperCase() !== "DELETE" || !deletePassword}
                style={{ flex: 1, background: "#9c3e37", borderColor: "#9c3e37" }}
              >
                {deleteBusy ? <LoaderCircle className="auth-spinner" size={16} /> : "Confirm delete account"}
              </button>
              <button
                type="button"
                className="auth-secondary-button"
                style={{ margin: 0 }}
                onClick={() => setDeleteOpen(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </AuthFrame>
  );
}
