export interface AccountProfile {
  email: string;
  full_name: string;
  mobile_number: string;
  country: string;
  state: string;
  account_type: "farmer" | "farm_manager" | "agricultural_business";
  role: "super_admin" | "farm_admin" | "farmer" | "farm_manager" | "farm_worker";
  email_verified: boolean;
}

interface ApiErrorBody {
  detail?: string;
  [key: string]: unknown;
}

interface RefreshResponse {
  access: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly fields: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const apiBase =
  typeof window !== "undefined" && process.env.NODE_ENV === "production"
    ? ""
    : (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");
let accessToken: string | null = null;
let csrfToken: string | null = null;
let csrfRequest: Promise<string> | null = null;
let refreshAvailable = false;
let refreshRequest: Promise<string | null> | null = null;
let sessionExpiredHandler: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function setRefreshCookieAvailable(available: boolean) {
  refreshAvailable = available;
}

export function setSessionExpiredHandler(handler: (() => void) | null) {
  sessionExpiredHandler = handler;
}

async function getCsrfToken() {
  if (csrfToken) return csrfToken;
  if (!csrfRequest) {
    csrfRequest = (async () => {
      const response = await fetch(`${apiBase}/api/v1/auth/csrf/`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) {
        throw new ApiError("Unable to start a secure session. Please try again.", response.status);
      }
      const payload = (await response.json()) as {
        csrfToken: string;
        refreshAvailable: boolean;
      };
      csrfToken = payload.csrfToken;
      refreshAvailable = payload.refreshAvailable;
      return csrfToken;
    })().finally(() => {
      csrfRequest = null;
    });
  }
  return csrfRequest;
}

export async function refreshWebSession() {
  if (!refreshRequest) {
    refreshRequest = (async () => {
      await getCsrfToken();
      if (!refreshAvailable) {
        setAccessToken(null);
        return null;
      }
      const { response, data } = await send<RefreshResponse>(
        "/api/v1/auth/refresh/",
        { method: "POST", body: JSON.stringify({ client_type: "web" }) },
        false,
      );
      if (!response.ok || !data || !("access" in data) || typeof data.access !== "string") {
        setAccessToken(null);
        refreshAvailable = false;
        return null;
      }
      setAccessToken(data.access);
      refreshAvailable = true;
      return data.access;
    })().finally(() => {
      refreshRequest = null;
    });
  }
  return refreshRequest;
}

async function send<T>(
  path: string,
  init: RequestInit,
  includeToken: boolean,
): Promise<{ response: Response; data: T | ApiErrorBody | null }> {
  const headers = new Headers(init.headers);
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (includeToken && accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  const method = (init.method ?? "GET").toUpperCase();
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    headers.set("X-CSRFToken", csrfToken ?? (await getCsrfToken()));
  }
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    method,
    headers,
    credentials: "include",
    cache: "no-store",
  });
  if (response.status === 204) {
    return { response, data: null };
  }
  const data = (await response.json().catch(() => null)) as T | ApiErrorBody | null;
  return { response, data };
}

export async function authRequest<T>(
  path: string,
  init: RequestInit = {},
  retryExpired = true,
): Promise<T> {
  const first = await send<T>(path, init, true);
  if (first.response.status === 401) {
    if (retryExpired && (accessToken || refreshAvailable)) {
      if (await refreshWebSession()) {
        return authRequest<T>(path, init, false);
      }
      sessionExpiredHandler?.();
    } else if (retryExpired || accessToken) {
      sessionExpiredHandler?.();
    }
  }
  if (first.response.status === 403 && retryExpired) {
    const body = first.data && typeof first.data === "object" ? first.data : {};
    const detail = "detail" in body && typeof body.detail === "string" ? body.detail : "";
    if (detail.toLowerCase().includes("csrf")) {
      csrfToken = null;
      await getCsrfToken();
      return authRequest<T>(path, init, false);
    }
  }
  if (!first.response.ok) {
    const body = first.data && typeof first.data === "object" ? first.data : {};
    const detail = "detail" in body && typeof body.detail === "string" ? body.detail : "";
    const fields = Object.fromEntries(
      Object.entries(body).filter(([, value]) => Array.isArray(value)) as [string, string[]][],
    );
    const message =
      detail ||
      Object.values(fields).flat()[0] ||
      `The request could not be completed (HTTP ${first.response.status}).`;
    throw new ApiError(message, first.response.status, fields);
  }
  return first.data as T;
}

export function clearClientSession() {
  accessToken = null;
  csrfToken = null;
  refreshAvailable = false;
}

export async function authFetchBlob(path: string, retryExpired = true): Promise<Blob> {
  const headers = new Headers();
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  const response = await fetch(`${apiBase}${path}`, {
    method: "GET",
    headers,
    credentials: "include",
    cache: "no-store",
  });
  if (response.status === 401) {
    if (retryExpired && (accessToken || refreshAvailable)) {
      if (await refreshWebSession()) {
        return authFetchBlob(path, false);
      }
      sessionExpiredHandler?.();
    } else if (retryExpired || accessToken) {
      sessionExpiredHandler?.();
    }
  }
  if (!response.ok) {
    throw new ApiError("Could not load file.", response.status);
  }
  return response.blob();
}
