"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

type ThemeToggleProps = {
  className?: string;
  showLabel?: boolean;
};

export function ThemeToggle({ className, showLabel = true }: ThemeToggleProps) {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const active = theme === "system" ? resolvedTheme : theme;

  return (
    <button
      type="button"
      className={cn("btn btn-secondary", className)}
      onClick={() => setTheme(active === "dark" ? "light" : "dark")}
      aria-label="Toggle dark mode"
    >
      {active === "dark" ? <Sun size={16} /> : <Moon size={16} />}
      {showLabel ? (active === "dark" ? "Light" : "Dark") : null}
    </button>
  );
}
