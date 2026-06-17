"use client";

import { useTheme } from "next-themes";

export function ThemePreferences() {
  const { theme, setTheme } = useTheme();
  return (
    <section className="card mt-16">
      <h3 className="m-0 text-xl">Appearance</h3>
      <p className="muted mt-2">Choose Light, Dark, or System theme. Preference is persisted on this device.</p>
      <div className="actions-row mt-3">
        <button type="button" className={`btn ${theme === "light" ? "btn-primary" : "btn-secondary"}`} onClick={() => setTheme("light")}>
          Light
        </button>
        <button type="button" className={`btn ${theme === "dark" ? "btn-primary" : "btn-secondary"}`} onClick={() => setTheme("dark")}>
          Dark
        </button>
        <button type="button" className={`btn ${theme === "system" ? "btn-primary" : "btn-secondary"}`} onClick={() => setTheme("system")}>
          System
        </button>
      </div>
    </section>
  );
}
