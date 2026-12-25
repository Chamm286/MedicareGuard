"use client";

export type Theme = "dark" | "light";

export const THEME_KEY = "mg_theme";
export const THEME_EVENT = "mg-theme-changed";

export const getTheme = (): Theme => {
  if (typeof window === "undefined") return "dark";
  try {
    return window.localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
};

export const applyTheme = (theme: Theme, persist = true) => {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const light = theme === "light";
  root.classList.toggle("dark", !light);
  root.classList.toggle("theme-light", light);
  root.style.colorScheme = light ? "light" : "dark";
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", light ? "#f8fafc" : "#020617");
  if (persist) {
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // localStorage may be blocked in private mode; theme still applies for this session.
    }
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: theme }));
  }
};

export const toggleTheme = (): Theme => {
  const next: Theme = getTheme() === "light" ? "dark" : "light";
  applyTheme(next, true);
  return next;
};
