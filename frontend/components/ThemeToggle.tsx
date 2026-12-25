"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { applyTheme, getTheme, THEME_EVENT, toggleTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function ThemeToggle({ compact = false, className }: { compact?: boolean; className?: string }) {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    const sync = () => setTheme(getTheme());
    const initial = getTheme();
    setTheme(initial);
    applyTheme(initial, false);
    const onTheme = (event: Event) => {
      const detail = (event as CustomEvent<Theme>).detail;
      setTheme(detail || getTheme());
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === "mg_theme") {
        const next = event.newValue === "light" ? "light" : "dark";
        applyTheme(next, false);
        setTheme(next);
      }
    };
    window.addEventListener(THEME_EVENT, onTheme);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(THEME_EVENT, onTheme);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const light = theme === "light";
  return (
    <button
      type="button"
      onClick={() => {
        const next = toggleTheme();
        setTheme(next);
      }}
      className={cn(
        "group inline-flex h-9 items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 text-[10px] font-medium text-slate-300 transition hover:border-brand-400/35 hover:text-brand-200",
        className,
      )}
      aria-label={light ? "Chuyển sang giao diện tối" : "Chuyển sang giao diện sáng"}
      title={light ? "Chế độ tối" : "Chế độ sáng"}
      data-theme-toggle
    >
      <span className="relative flex h-5 w-5 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500/25 to-cyan-500/15 text-brand-200">
        {light ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
      </span>
      {!compact && <span>{light ? "Sáng" : "Tối"}</span>}
    </button>
  );
}
