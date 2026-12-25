"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { usePathname } from "next/navigation";

interface UserProfile {
  id: string;
  username: string;
  role: "STUDENT" | "MODERATOR" | "ADMIN";
  createdAt: string;
  // Privacy flags from /api/auth/me (lib/privacy.ts)
  minor?: boolean;
  avatar?: string | null;   // lib/avatar.ts; null = the default for the username
  photo?: string | null;    // uploaded profile photo URL (lib/photo.ts), shown instead of the avatar
  needsConsent?: boolean;
  guardianPending?: boolean;
  aiAllowed?: boolean;
  // Google/GitHub sign-in (lib/oauth.ts)
  usernamePending?: boolean;   // chooses a username at the consent prompt
  oauth?: string[];            // connected providers
  hasPassword?: boolean;       // false for accounts made by Google/GitHub sign-in
  totalXp?: number;            // for the header's level chip (lib/levels.ts)
}

/** Extra sign-up fields: month/year of birth and acceptance of the privacy notice. */
export interface ConsentFields { birthYear?: number; birthMonth?: number; consent?: boolean }

/** Sign-in/sign-up result. The caller decides where to go next (by user.role). */
export interface AuthResult { error?: string; user?: UserProfile }

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<AuthResult>;
  register: (username: string, password: string, role: "STUDENT" | "ADMIN", secretPassword?: string,
             botFields?: { formToken: string; website: string }, consent?: ConsentFields) => Promise<AuthResult>;
  logout: () => Promise<void>;
  checkSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const pathname = usePathname();

  const checkSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      const data = await res.json();
      if (data.user) {
        setUser(data.user);
      } else {
        setUser(null);
      }
    } catch (err) {
      console.error("Failed to check auth session:", err);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const login = async (username: string, password: string): Promise<AuthResult> => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        setUser(data.user);
        void checkSession();   // picks up the privacy flags
        return { user: data.user };
      } else {
        return { error: data.error || "Login failed" };
      }
    } catch (err) {
      return { error: "An unexpected network error occurred." };
    }
  };

  const register = async (
    username: string,
    password: string,
    role: "STUDENT" | "ADMIN",
    secretPassword?: string,
    botFields?: { formToken: string; website: string },
    consent?: ConsentFields
  ): Promise<AuthResult> => {
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, role, secretPassword, ...botFields, ...consent }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        setUser(data.user);
        void checkSession();   // picks up the privacy flags
        return { user: data.user };
      } else {
        return { error: data.error || "Registration failed" };
      }
    } catch (err) {
      return { error: "An unexpected network error occurred." };
    }
  };

  const logout = async () => {
    try {
      // This device's notifications belong to this account: switch them off before the session goes.
      const sub = await navigator.serviceWorker?.getRegistration().then((r) => r?.pushManager.getSubscription()).catch(() => null);
      if (sub) {
        await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
      await fetch("/api/auth/logout", { method: "POST" });
      setUser(null);
      window.location.assign("/login");   // a full load, so nothing this person saw stays in memory
    } catch (err) {
      console.error("Failed to logout:", err);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, checkSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
