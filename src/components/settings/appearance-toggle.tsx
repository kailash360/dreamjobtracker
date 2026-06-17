"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

export function AppearanceToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const activeTheme = theme === "system" ? resolvedTheme : theme;
  const isDark = activeTheme === "dark";

  return (
    <label className="alerts-toggle" aria-label="Switch between dark and light theme">
      <span className="alerts-toggle-label">Theme</span>
      <span className="alerts-toggle-control">
        <Moon className="alerts-theme-icon" size={16} aria-hidden="true" />
        <input
          className="alerts-toggle-input"
          type="checkbox"
          role="switch"
          checked={!isDark}
          onChange={() => setTheme(isDark ? "light" : "dark")}
          aria-label="Theme toggle"
        />
        <span className="alerts-toggle-track" aria-hidden="true">
          <span className="alerts-toggle-thumb" />
        </span>
        <Sun className="alerts-theme-icon" size={16} aria-hidden="true" />
      </span>
    </label>
  );
}
