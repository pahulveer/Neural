"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type ThemeMode = "light" | "dark";
export type WorkspaceRole = "Lead" | "Researcher" | "Reviewer";

interface AppPreferencesContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  calmMode: boolean;
  setCalmMode: (calm: boolean) => void;
  toggleCalmMode: () => void;
  prefersReducedMotion: boolean;
  /** True when either Calm Mode is enabled or OS prefers-reduced-motion is active */
  isReducedEffects: boolean;
  role: WorkspaceRole;
  setRole: (role: WorkspaceRole) => void;
  mounted: boolean;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(
  null
);

const STORAGE_KEYS = {
  theme: "neural-theme",
  calmMode: "neural-calm-mode",
  role: "neural-role",
} as const;

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [calmMode, setCalmModeState] = useState<boolean>(false);
  const [prefersReducedMotion, setPrefersReducedMotion] =
    useState<boolean>(false);
  const [role, setRoleState] = useState<WorkspaceRole>("Lead");
  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
    const resolvedTheme: ThemeMode =
      savedTheme === "dark" || savedTheme === "light" ? savedTheme : "light";
    document.documentElement.setAttribute("data-theme", resolvedTheme);

    const savedCalm = localStorage.getItem(STORAGE_KEYS.calmMode);
    const savedRole = localStorage.getItem(STORAGE_KEYS.role);
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    queueMicrotask(() => {
      if (savedTheme === "dark" || savedTheme === "light") {
        setThemeState(savedTheme);
      }
      if (savedCalm === "true") {
        setCalmModeState(true);
      }
      if (
        savedRole === "Lead" ||
        savedRole === "Researcher" ||
        savedRole === "Reviewer"
      ) {
        setRoleState(savedRole);
      }
      setPrefersReducedMotion(mediaQuery.matches);
      setMounted(true);
    });

    const handleMotionChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };
    mediaQuery.addEventListener("change", handleMotionChange);

    return () => {
      mediaQuery.removeEventListener("change", handleMotionChange);
    };
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(STORAGE_KEYS.theme, next);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "light" ? "dark" : "light");
  }, [theme, setTheme]);

  const setCalmMode = useCallback((next: boolean) => {
    setCalmModeState(next);
    localStorage.setItem(STORAGE_KEYS.calmMode, String(next));
  }, []);

  const toggleCalmMode = useCallback(() => {
    setCalmMode(!calmMode);
  }, [calmMode, setCalmMode]);

  const setRole = useCallback((next: WorkspaceRole) => {
    setRoleState(next);
    localStorage.setItem(STORAGE_KEYS.role, next);
  }, []);

  const value = useMemo<AppPreferencesContextValue>(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      calmMode,
      setCalmMode,
      toggleCalmMode,
      prefersReducedMotion,
      isReducedEffects: calmMode || prefersReducedMotion,
      role,
      setRole,
      mounted,
    }),
    [
      theme,
      setTheme,
      toggleTheme,
      calmMode,
      setCalmMode,
      toggleCalmMode,
      prefersReducedMotion,
      role,
      setRole,
      mounted,
    ]
  );

  return (
    <AppPreferencesContext.Provider value={value}>
      {children}
    </AppPreferencesContext.Provider>
  );
}

export function useAppPreferences() {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    throw new Error("useAppPreferences must be used within an AppProvider");
  }
  return ctx;
}
