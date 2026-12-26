import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type { MobileProfile } from "./types";

export type { MobileProfile };

export type AccountType = "farmer" | "farm_manager" | "agricultural_business";

interface SessionResponse {
  access: string;
  refresh: string;
  user?: MobileProfile;
}

export class AuthApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly fields: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "AuthApiError";
  }
}

export const apiBase = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");
const refreshKey = "agrinest.refresh-token";
let accessToken: string | null = null;
let csrfToken: string | null = null;
let csrfPromise: Promise<string> | null = null;
let refreshPromise: Promise<boolean> | null = null;
let sessionExpiredHandler: (() => void) | null = null;

export function setSessionExpiredHandler(handler: (() => void) | null) {
  sessionExpiredHandler = handler;
}

export function normalizeMobileNumber(raw: string): string {
  return raw.replace(/[\s\-()]/g, "").trim();
}

export function isValidMobileNumber(raw: string): boolean {
  return /^\+?[1-9]\d{7,14}$/.test(normalizeMobileNumber(raw));
}

export interface PasswordChecks {
  minLength: boolean;
  lowercase: boolean;
  uppercase: boolean;
  number: boolean;
  symbol: boolean;
  valid: boolean;
}

export function checkPasswordStrength(password: string): PasswordChecks {
  const minLength = password.length >= 12;
  const lowercase = /[a-z]/.test(password);
  const uppercase = /[A-Z]/.test(password);
  const number = /\d/.test(password);
  const symbol = /[^A-Za-z0-9]/.test(password);
  return {
    minLength,
    lowercase,
    uppercase,
    number,
    symbol,
    valid: minLength && lowercase && uppercase && number && symbol,
  };
}

function parseErrors(
  data: unknown,
  fallback: string,
): { message: string; fields: Record<string, string[]> } {
  if (!data || typeof data !== "object") {
    return { message: fallback, fields: {} };
  }
  const obj = data as Record<string, unknown>;
  const fields: Record<string, string[]> = {};
  let firstFieldMessage = "";

  for (const [key, value] of Object.entries(obj)) {
    if (key === "detail") continue;
    if (Array.isArray(value)) {
      const msgs = value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
      if (msgs.length) {
        fields[key] = msgs;
        if (!firstFieldMessage) firstFieldMessage = msgs[0];
      }
    } else if (typeof value === "string" && value.trim()) {
      fields[key] = [value.trim()];
      if (!firstFieldMessage) firstFieldMessage = value.trim();
    }
  }

  const detail = typeof obj.detail === "string" && obj.detail.trim() ? obj.detail.trim() : "";
  return {
    message: detail || firstFieldMessage || fallback,
    fields,
  };
}

async function csrfHeader(forceRefresh = false): Promise<string> {
  if (csrfToken && !forceRefresh) return csrfToken;
  if (forceRefresh) csrfToken = null;
  if (!csrfPromise) {
    csrfPromise = (async () => {
      let response: Response;
      try {
        response = await fetch(`${apiBase}/api/v1/auth/csrf/`, { credentials: "include" });
      } catch {
        throw new AuthApiError("Unable to reach the AgriNest server. Check your connection.", 0);
      }
      if (!response.ok) {
        throw new AuthApiError("Unable to start a secure session.", response.status);
      }
      const payload = (await response.json()) as { csrfToken: string };
      csrfToken = payload.csrfToken;
      return csrfToken;
    })().finally(() => {
      csrfPromise = null;
    });
  }
  return csrfPromise;
}

function isSecurityTokenRejection(detail: string): boolean {
  const lower = detail.toLowerCase();
  return lower.includes("csrf") || lower.includes("security token");
}

function attachNativeMobileOriginHeaders(headers: Headers) {
  if (Platform.OS !== "web" && !headers.has("Referer")) {
    headers.set("Referer", `${apiBase}/`);
  }
}

async function send<T>(
  path: string,
  init: RequestInit = {},
  authenticated = true,
  csrfRetry = true,
): Promise<{ response: Response; data: T | null }> {
  const headers = new Headers(init.headers);
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (authenticated && accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  const method = (init.method ?? "GET").toUpperCase();
  const needsCsrf = !["GET", "HEAD", "OPTIONS"].includes(method);
  if (needsCsrf) {
    headers.set("X-CSRFToken", await csrfHeader());
    attachNativeMobileOriginHeaders(headers);
  }

  let response: Response;
  try {
    response = await fetch(`${apiBase}${path}`, {
      ...init,
      method,
      headers,
      credentials: "include",
    });
  } catch {
    throw new AuthApiError("Network request failed. Check your connection and server URL.", 0);
  }

  const data = response.status === 204 ? null : await response.json().catch(() => null);

  if (response.status === 403 && needsCsrf && csrfRetry) {
    const detail = (data as { detail?: string } | null)?.detail ?? "";
    if (isSecurityTokenRejection(detail)) {
      await csrfHeader(true);
      return send<T>(path, init, authenticated, false);
    }
  }

  return { response, data };
}

async function refreshAccess(): Promise<boolean> {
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
  if (first.response.status === 401 && retry) {
    if (await refreshAccess()) {
      return mobileRequest<T>(path, init, false);
    }
    sessionExpiredHandler?.();
    throw new AuthApiError("Your session expired. Please sign in again.", 401);
  }
  if (!first.response.ok) {
    const parsed = parseErrors(first.data, "The request could not be completed.");
    throw new AuthApiError(parsed.message, first.response.status, parsed.fields);
  }
  return first.data as T;
}

export async function mobileRequestText(path: string, retry = true): Promise<string> {
  const headers = new Headers();
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  let response: Response;
  try {
    response = await fetch(`${apiBase}${path}`, {
      method: "GET",
      headers,
      credentials: "include",
    });
  } catch {
    throw new AuthApiError("Network request failed. Check your connection and server URL.", 0);
  }
  if (response.status === 401 && retry) {
    if (await refreshAccess()) {
      return mobileRequestText(path, false);
    }
    sessionExpiredHandler?.();
    throw new AuthApiError("Your session expired. Please sign in again.", 401);
  }
  if (!response.ok) {
    throw new AuthApiError("Could not download file.", response.status);
  }
  return response.text();
}

export async function mobileUploadWithProgress<T>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
  method: "POST" | "PATCH" = "POST",
  retry = true,
  csrfRetry = true,
): Promise<T> {
  const csrf = await csrfHeader();
  const result = await new Promise<{ status: number; data: unknown }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, `${apiBase}${path}`);
    xhr.timeout = 45_000;
    xhr.withCredentials = true;
    if (accessToken) {
      xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    }
    xhr.setRequestHeader("X-CSRFToken", csrf);
    if (Platform.OS !== "web") {
      xhr.setRequestHeader("Referer", `${apiBase}/`);
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onload = () => {
      let parsed: unknown = null;
      try {
        parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        parsed = null;
      }
      resolve({ status: xhr.status, data: parsed });
    };
    xhr.ontimeout = () => {
      reject(new AuthApiError("Upload timed out. Check your connection and try again.", 0));
    };
    xhr.onerror = () => {
      reject(new AuthApiError("Network upload failed. Check your connection.", 0));
    };
    xhr.send(formData);
  });

  if (result.status === 403 && csrfRetry) {
    const detail = (result.data as { detail?: string } | null)?.detail ?? "";
    if (isSecurityTokenRejection(detail)) {
      await csrfHeader(true);
      return mobileUploadWithProgress<T>(path, formData, onProgress, method, retry, false);
    }
  }
  if (result.status === 401 && retry) {
    if (await refreshAccess()) {
      return mobileUploadWithProgress<T>(path, formData, onProgress, method, false, csrfRetry);
    }
    sessionExpiredHandler?.();
    throw new AuthApiError("Your session expired. Please sign in again.", 401);
  }
  if (result.status < 200 || result.status >= 300) {
    const parsed = parseErrors(result.data, "Upload could not be completed.");
    throw new AuthApiError(parsed.message, result.status, parsed.fields);
  }
  return result.data as T;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export async function signInMobile(email: string, password: string): Promise<MobileProfile> {
  accessToken = null;
  csrfToken = null;
  await SecureStore.deleteItemAsync(refreshKey);
  const { response, data } = await send<SessionResponse>(
    "/api/v1/auth/login/",
    {
      method: "POST",
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        remember_me: true,
        client_type: "mobile",
      }),
    },
    false,
  );
  if (!response.ok || !data?.access || !data.refresh || !data.user) {
    const parsed = parseErrors(data, "Unable to sign in.");
    throw new AuthApiError(parsed.message, response.status, parsed.fields);
  }
  await SecureStore.setItemAsync(refreshKey, data.refresh);
  accessToken = data.access;
  return data.user;
}

export async function registerMobile(input: {
  full_name: string;
  email: string;
  mobile_number: string;
  password: string;
  password_confirmation: string;
  country: string;
  state: string;
  account_type: AccountType;
  terms_accepted: boolean;
}): Promise<{ detail: string }> {
  const { response, data } = await send<{ detail?: string }>(
    "/api/v1/auth/register/",
    {
      method: "POST",
      body: JSON.stringify({
        full_name: input.full_name.trim(),
        email: input.email.trim().toLowerCase(),
        mobile_number: normalizeMobileNumber(input.mobile_number),
        password: input.password,
        password_confirmation: input.password_confirmation,
        country: input.country.trim(),
        state: input.state.trim(),
        account_type: input.account_type,
        terms_accepted: input.terms_accepted,
      }),
    },
    false,
  );
  if (!response.ok) {
    const parsed = parseErrors(data, "Unable to create account.");
    throw new AuthApiError(parsed.message, response.status, parsed.fields);
  }
  return { detail: data?.detail ?? "Account created. Check your email for a verification link." };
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
    const parsed = parseErrors(data, "Unable to verify email.");
    throw new AuthApiError(parsed.message, response.status, parsed.fields);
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
    const parsed = parseErrors(data, "Unable to resend verification email.");
    throw new AuthApiError(parsed.message, response.status, parsed.fields);
  }
  return { detail: data?.detail ?? "If an account needs verification, a new link has been sent." };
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
    const parsed = parseErrors(data, "Unable to request password reset.");
    throw new AuthApiError(parsed.message, response.status, parsed.fields);
  }
  return {
    detail:
      data?.detail ??
      "If an account exists for that email, password reset instructions have been sent.",
  };
}

export async function resetPasswordMobile(input: {
  uid: string;
  token: string;
  password: string;
  password_confirmation: string;
}): Promise<{ detail: string }> {
  const { response, data } = await send<{ detail?: string }>(
    "/api/v1/auth/reset-password/",
    {
      method: "POST",
      body: JSON.stringify({
        uid: input.uid.trim(),
        token: input.token.trim(),
        password: input.password,
        password_confirmation: input.password_confirmation,
      }),
    },
    false,
  );
  if (!response.ok) {
    const parsed = parseErrors(data, "Unable to reset password.");
    throw new AuthApiError(parsed.message, response.status, parsed.fields);
  }
  return { detail: data?.detail ?? "Password reset complete. Sign in with your new password." };
}

export async function updateProfileMobile(input: {
  full_name?: string;
  mobile_number?: string;
  country?: string;
  state?: string;
  upi_id?: string;
}): Promise<MobileProfile> {
  return mobileRequest<MobileProfile>("/api/v1/auth/me/", {
    method: "PATCH",
    body: JSON.stringify({
      ...input,
      ...(input.mobile_number !== undefined
        ? { mobile_number: normalizeMobileNumber(input.mobile_number) }
        : {}),
      ...(input.upi_id !== undefined
        ? { upi_id: input.upi_id.trim().toLowerCase() }
        : {}),
    }),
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

export async function deleteAccountMobile(
  password: string,
  confirmation: string,
): Promise<{ detail: string }> {
  const data = await mobileRequest<{ detail: string }>("/api/v1/auth/delete-account/", {
    method: "POST",
    body: JSON.stringify({ password, confirmation }),
  });
  accessToken = null;
  csrfToken = null;
  await SecureStore.deleteItemAsync(refreshKey);
  return data;
}
