import * as SecureStore from "expo-secure-store";

export interface MobileProfile {
  email: string;
  full_name: string;
  role: string;
  email_verified: boolean;
}

interface SessionResponse {
  access: string;
  refresh: string;
  user?: MobileProfile;
}

const apiBase = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");
const refreshKey = "agrinest.refresh-token";
let accessToken: string | null = null;
let csrfToken: string | null = null;
let csrfPromise: Promise<string> | null = null;
let refreshPromise: Promise<boolean> | null = null;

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
  if (init.body) headers.set("Content-Type", "application/json");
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
    const body = first.data as { detail?: string } | null;
    throw new Error(body?.detail ?? "The request could not be completed.");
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
    const body = data as { detail?: string } | null;
    throw new Error(body?.detail ?? "Unable to sign in.");
  }
  await SecureStore.setItemAsync(refreshKey, data.refresh);
  accessToken = data.access;
  return data.user;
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
