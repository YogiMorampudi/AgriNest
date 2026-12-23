import * as SecureStore from "expo-secure-store";
import type { MobileProfile } from "./types";

export type { MobileProfile };

interface SessionResponse {
  access: string;
  refresh: string;
  user?: MobileProfile;
}

export const apiBase = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");
const refreshKey = "agrinest.refresh-token";
let accessToken: string | null = null;
let csrfToken: string | null = null;
let csrfPromise: Promise<string> | null = null;
let refreshPromise: Promise<boolean> | null = null;

function extractErrorMessage(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") return fallback;
  const obj = data as Record<string, unknown>;
  if (typeof obj.detail === "string" && obj.detail.trim()) return obj.detail;
  for (const [, value] of Object.entries(obj)) {
    if (Array.isArray(value) && typeof value[0] === "string") return value[0];
    if (typeof value === "string" && value.trim()) return value;
  }
  return fallback;
}

async function csrfHeader() {
  if (csrfToken) return csrfToken;
  if (!csrfPromise) {
    csrfPromise = (async () => {
      const response = await fetch(`${apiBase}/api/v1/auth/csrf/`, { credentials: "include" });
      if (!response.ok) throw new Error("Unable to start a secure session.");
      const payload = (await response.json()) as { csrfToken: string };
      csrfToken = payload.csrfToken;
      return csrfToken;
    })().finally(() => {
      csrfPromise = null;
    });
  }
  return csrfPromise;
}

async function send<T>(
  path: string,
  init: RequestInit = {},
  authenticated = true,
): Promise<{ response: Response; data: T | null }> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (authenticated && accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  const method = (init.method ?? "GET").toUpperCase();
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    headers.set("X-CSRFToken", await csrfHeader());
  }
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    method,
    headers,
    credentials: "include",
  });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  return { response, data };
}

async function refreshAccess() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refresh = await SecureStore.getItemAsync(refreshKey);
      if (!refresh) {
        accessToken = null;
        return false;
      }
      const { response, data } = await send<SessionResponse>(
        "/api/v1/auth/refresh/",
        { method: "POST", body: JSON.stringify({ client_type: "mobile", refresh }) },
        false,
      );
      if (!response.ok || !data?.access || !data.refresh) {
        accessToken = null;
        await SecureStore.deleteItemAsync(refreshKey);
        return false;
      }
      try {
        await SecureStore.setItemAsync(refreshKey, data.refresh);
      } catch (error) {
        accessToken = null;
        await SecureStore.deleteItemAsync(refreshKey);
        throw error;
      }
      accessToken = data.access;
      return true;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function mobileRequest<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const first = await send<T>(path, init);
  if (first.response.status === 401 && retry && accessToken) {
    if (await refreshAccess()) return mobileRequest<T>(path, init, false);
    throw new Error("Your session expired. Please sign in again.");
  }
  if (!first.response.ok) {
    throw new Error(extractErrorMessage(first.data, "The request could not be completed."));
  }
  return first.data as T;
}

export async function signInMobile(email: string, password: string): Promise<MobileProfile> {
  accessToken = null;
  await SecureStore.deleteItemAsync(refreshKey);
  const { response, data } = await send<SessionResponse>(
    "/api/v1/auth/login/",
    {
      method: "POST",
      body: JSON.stringify({ email, password, remember_me: true, client_type: "mobile" }),
    },
    false,
  );
  if (!response.ok || !data?.access || !data.refresh || !data.user) {
    throw new Error(extractErrorMessage(data, "Unable to sign in."));
  }
  await SecureStore.setItemAsync(refreshKey, data.refresh);
  accessToken = data.access;
  return data.user;
}

export async function registerMobile(input: {
  full_name: string;
  email: string;
  password: string;
  password_confirm?: string;
}): Promise<{ detail: string }> {
  const { response, data } = await send<{ detail?: string }>(
    "/api/v1/auth/register/",
    {
      method: "POST",
      body: JSON.stringify({
        full_name: input.full_name.trim(),
        email: input.email.trim().toLowerCase(),
        password: input.password,
        password_confirm: input.password_confirm ?? input.password,
      }),
    },
    false,
  );
  if (!response.ok) {
    throw new Error(extractErrorMessage(data, "Unable to create account."));
  }
  return { detail: data?.detail ?? "Account created. Please check your email to verify." };
}

export async function verifyEmailMobile(token: string): Promise<{ detail: string }> {
  const { response, data } = await send<{ detail?: string }>(
    "/api/v1/auth/verify-email/",
    {
      method: "POST",
      body: JSON.stringify({ token: token.trim() }),
    },
    false,
  );
  if (!response.ok) {
    throw new Error(extractErrorMessage(data, "Unable to verify email."));
  }
  return { detail: data?.detail ?? "Email verified. You can now sign in." };
}

export async function resendVerificationMobile(email: string): Promise<{ detail: string }> {
  const { response, data } = await send<{ detail?: string }>(
    "/api/v1/auth/resend-verification/",
    {
      method: "POST",
      body: JSON.stringify({ email: email.trim().toLowerCase() }),
    },
    false,
  );
  if (!response.ok) {
    throw new Error(extractErrorMessage(data, "Unable to resend verification email."));
  }
  return { detail: data?.detail ?? "If eligible, a verification link has been sent." };
}

export async function forgotPasswordMobile(email: string): Promise<{ detail: string }> {
  const { response, data } = await send<{ detail?: string }>(
    "/api/v1/auth/forgot-password/",
    {
      method: "POST",
      body: JSON.stringify({ email: email.trim().toLowerCase() }),
    },
    false,
  );
  if (!response.ok) {
    throw new Error(extractErrorMessage(data, "Unable to request password reset."));
  }
  return { detail: data?.detail ?? "If an account exists, a reset link has been sent." };
}

export async function resetPasswordMobile(input: {
  token: string;
  password: string;
  password_confirm?: string;
}): Promise<{ detail: string }> {
  const { response, data } = await send<{ detail?: string }>(
    "/api/v1/auth/reset-password/",
    {
      method: "POST",
      body: JSON.stringify({
        token: input.token.trim(),
        password: input.password,
        password_confirm: input.password_confirm ?? input.password,
      }),
    },
    false,
  );
  if (!response.ok) {
    throw new Error(extractErrorMessage(data, "Unable to reset password."));
  }
  return { detail: data?.detail ?? "Password updated. You can now sign in." };
}

export async function updateProfileMobile(input: {
  full_name?: string;
  mobile_number?: string;
  country?: string;
}): Promise<MobileProfile> {
  return mobileRequest<MobileProfile>("/api/v1/auth/me/", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function restoreMobileSession(): Promise<MobileProfile | null> {
  if (!(await refreshAccess())) return null;
  return mobileRequest<MobileProfile>("/api/v1/auth/me/");
}

export async function signOutMobile() {
  const refresh = await SecureStore.getItemAsync(refreshKey);
  try {
    if (refresh) {
      await send(
        "/api/v1/auth/logout/",
        { method: "POST", body: JSON.stringify({ client_type: "mobile", refresh }) },
        false,
      );
    }
  } finally {
    accessToken = null;
    csrfToken = null;
    await SecureStore.deleteItemAsync(refreshKey);
  }
}
