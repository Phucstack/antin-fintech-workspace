"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { AuthUser } from "@/lib/types";

type ThemeMode = "light" | "dark";

interface AppShellContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  guideOpen: boolean;
  setGuideOpen: (open: boolean) => void;
  user: AuthUser | null;
  authLoading: boolean;
  setUser: (user: AuthUser | null) => void;
  refreshUser: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
}

const AppShellContext = createContext<AppShellContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [guideOpen, setGuideOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("antin_theme");
      const prefersDark =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches;
      const resolved: ThemeMode =
        stored === "dark" || (!stored && prefersDark) ? "dark" : "light";
      setTheme(resolved);
      document.documentElement.classList.toggle("dark", resolved === "dark");
    } catch {
      setTheme("light");
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      try {
        localStorage.setItem("antin_theme", next);
      } catch {
        // Ignore storage restrictions
      }
      document.documentElement.classList.toggle("dark", next === "dark");
      return next;
    });
  }, []);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    setAuthLoading(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!res.ok) {
        setUser(null);
        return null;
      }
      const data = (await res.json()) as { user?: AuthUser | null } & Partial<AuthUser>;
      const resolvedUser =
        data && "user" in data
          ? data.user ?? null
          : data && data.id && data.email
            ? (data as AuthUser)
            : null;
      setUser(resolvedUser);
      return resolvedUser;
    } catch {
      setUser(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  return (
    <AppShellContext.Provider
      value={{
        theme,
        toggleTheme,
        guideOpen,
        setGuideOpen,
        user,
        authLoading,
        setUser,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AppShellContext.Provider>
  );
}

export function useAppShell(): AppShellContextValue {
  const ctx = useContext(AppShellContext);
  if (!ctx) {
    throw new Error("useAppShell must be used inside ThemeProvider");
  }
  return ctx;
}
