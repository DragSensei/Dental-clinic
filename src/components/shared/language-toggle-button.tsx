"use client";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/locale-provider";
import { cn } from "@/lib/utils";

/**
 * Pill language toggle button shared across the public site navbar and dashboard top bar.
 */
export function LanguageToggleButton({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();

  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => setLocale(locale === "en" ? "ar" : "en")}
      className={cn(
        "min-h-11 min-w-11 px-3.5 py-1.5 text-sm font-semibold rounded-full bg-background/80 hover:bg-secondary",
        className
      )}
    >
      <span>{locale === "en" ? "EN" : "العربية"}</span>
      <span className="sr-only">
        {" — "}
        {t.language.switchTo.replace(
          "{language}",
          locale === "en" ? t.language.names.ar : t.language.names.en
        )}
      </span>
    </Button>
  );
}
