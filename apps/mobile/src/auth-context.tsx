import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { restoreMobileSession, setSessionExpiredHandler, signOutMobile } from "./auth";
import { unregisterCurrentPushToken } from "./notifications";
import type { MobileProfile } from "./types";

interface AuthContextValue {
  profile: MobileProfile | null;
  loading: boolean;
  setProfile: (profile: MobileProfile | null) => void;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<MobileProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    try {
      const session = await restoreMobileSession();
      setProfile(session);
    } catch {
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setProfile(null);
    });
    return () => {
      setSessionExpiredHandler(null);
    };
  }, []);

  useEffect(() => {
    let active = true;
    void restoreMobileSession()
      .then((session) => {
        if (active) setProfile(session);
      })
      .catch(() => {
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const signOut = useCallback(async () => {
    try {
      await unregisterCurrentPushToken();
      await signOutMobile();
    } finally {
      setProfile(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ profile, loading, setProfile, refreshProfile, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
