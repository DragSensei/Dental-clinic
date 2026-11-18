"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/locale-provider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const { t } = useI18n();
  const dark = theme === "dark";
  const label = dark ? t.theme.toLight : t.theme.toDark;

  return (
    <Button
      aria-label={label}
      aria-pressed={dark}
      variant="outline"
      size="icon"
      className="group size-11 shrink-0 rounded-lg border-brand-border bg-background text-brand-primary"
      onClick={toggleTheme}
      title={label}
      type="button"
    >
      <span className="transition-transform duration-200 group-hover:rotate-12 motion-reduce:transform-none motion-reduce:transition-none">
        {dark ? <Sun aria-hidden="true" className="size-5" /> : <Moon aria-hidden="true" className="size-5" />}
      </span>
    </Button>
  );
}
