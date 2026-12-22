"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  authRequest,
  clearClientSession,
  refreshWebSession,
  setAccessToken,
  setRefreshCookieAvailable,
  setSessionExpiredHandler,
  type AccountProfile,
} from "@/lib/auth-client";

interface Credentials {
  email: string;
  password: string;
  remember_me: boolean;
}

interface AuthContextValue {
  user: AccountProfile | null;
  loading: boolean;
  login: (credentials: Credentials) => Promise<AccountProfile>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<AccountProfile>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function roleDashboard(role: AccountProfile["role"]) {
  if (role === "super_admin") return "/admin";
  if (role === "farm_manager") return "/manager";
  if (role === "farm_worker") return "/worker";
  return "/dashboard";
}

const AUTH_PATHS = new Set([
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/resend-verification",
]);

function safeNextPath(raw: string | null, role: AccountProfile["role"]): string {
  const fallback = roleDashboard(role);
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return fallback;
  }
  if (/[\x00-\x1f\x7f]/.test(raw)) {
    return fallback;
  }
  let parsed: URL;
  try {
    parsed = new URL(raw, "https://agrinest.local");
  } catch {
    return fallback;
  }
  if (parsed.origin !== "https://agrinest.local") {
    return fallback;
  }
  const pathname = parsed.pathname;
  if (AUTH_PATHS.has(pathname)) {
    return fallback;
  }
  if ((pathname === "/admin" || pathname.startsWith("/admin/")) && role !== "super_admin") {
    return fallback;
  }
  if ((pathname === "/manager" || pathname.startsWith("/manager/")) && role !== "farm_manager") {
    return fallback;
  }
  if ((pathname === "/worker" || pathname.startsWith("/worker/")) && role !== "farm_worker") {
    return fallback;
  }
  return `${pathname}${parsed.search}${parsed.hash}`;
}

let redirectingFromLogout = false;

function consumeSignedOutRedirect() {
  const flag = redirectingFromLogout;
  redirectingFromLogout = false;
  return flag;
}

export { consumeSignedOutRedirect, roleDashboard, safeNextPath };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AccountProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    clearClientSession();
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await authRequest<AccountProfile>("/api/v1/auth/me/");
    setUser(profile);
    return profile;
  }, []);

  const login = useCallback(async (credentials: Credentials) => {
    redirectingFromLogout = false;
    clearClientSession();
    const response = await authRequest<{ access: string; user: AccountProfile }>(
      "/api/v1/auth/login/",
      { method: "POST", body: JSON.stringify({ ...credentials, client_type: "web" }) },
      false,
    );
    setAccessToken(response.access);
    setRefreshCookieAvailable(true);
    setUser(response.user);
    return response.user;
  }, []);

  const logout = useCallback(async () => {
    redirectingFromLogout = true;
    try {
      await authRequest<null>(
        "/api/v1/auth/logout/",
        { method: "POST", body: JSON.stringify({ client_type: "web" }) },
        false,
      );
    } finally {
      try {
        window.localStorage.setItem("agrinest-logout", String(Date.now()));
      } catch {
        // Ignore storage errors in restricted browsing modes.
      }
      clearSession();
    }
  }, [clearSession]);

  useEffect(() => {
    setSessionExpiredHandler(clearSession);
    const onStorage = (event: StorageEvent) => {
      if (event.key === "agrinest-logout") {
        redirectingFromLogout = true;
        clearSession();
      }
    };
    window.addEventListener("storage", onStorage);
    let active = true;
    void (async () => {
      try {
        const access = await refreshWebSession();
        if (!access) return;
        const profile = await authRequest<AccountProfile>("/api/v1/auth/me/");
        if (active) setUser(profile);
      } catch {
        clearClientSession();
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
      setSessionExpiredHandler(null);
    };
  }, [clearSession]);

  const value = useMemo(
    () => ({ user, loading, login, logout, refreshProfile }),
    [user, loading, login, logout, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used within AuthProvider.");
  }
  return value;
}
