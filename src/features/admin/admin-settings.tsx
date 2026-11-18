"use client";
import { useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Clock, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useClinic } from "@/data/use-clinic";
import { useI18n } from "@/i18n/locale-provider";
import { PageTitle, Panel } from "@/features/admin/admin-ui";
import { useAdminSidebar } from "./admin-sidebar-context";

export function AdminSettings({ clinic }: { clinic: ReturnType<typeof useClinic> }) {
  const { t } = useI18n();
  const sidebar = useAdminSidebar();
  const [resetDone, setResetDone] = useState(false);
  const [windowHoursInput, setWindowHoursInput] = useState<string | null>(null);
  const [savingWindow, setSavingWindow] = useState(false);
  const [windowSaved, setWindowSaved] = useState(false);
  const [windowError, setWindowError] = useState("");

  const displayedWindowHours = windowHoursInput ?? String(clinic.attendanceConfirmWindowHours);

  const handleSaveWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    setWindowError("");
    setWindowSaved(false);
    const parsed = Number(displayedWindowHours);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 168) {
      setWindowError(t.admin.settings.attendanceWindowError);
      return;
    }
    setSavingWindow(true);
    try {
      await clinic.updateClinicSettings({ attendanceConfirmWindowHours: parsed });
      setWindowHoursInput(null);
      setWindowSaved(true);
    } catch {
      setWindowError(t.admin.settings.attendanceWindowError);
    } finally {
      setSavingWindow(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <PageTitle title={t.admin.settings.title} description={t.admin.settings.description} />
      <div className="space-y-6">
        <Panel>
          <div className="flex items-center gap-2">
            <Clock aria-hidden="true" className="size-5 text-primary" />
            <h2 className="text-lg font-semibold">{t.admin.settings.attendanceWindowTitle}</h2>
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            {t.admin.settings.attendanceWindowDesc}
          </p>
          <form onSubmit={handleSaveWindow} className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="space-y-2 sm:w-64">
              <Label htmlFor="attendance-window-hours">{t.admin.settings.attendanceWindowLabel}</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="attendance-window-hours"
                  type="number"
                  min={0}
                  max={168}
                  step={1}
                  value={displayedWindowHours}
                  onChange={(e) => {
                    setWindowHoursInput(e.target.value);
                    setWindowSaved(false);
                    setWindowError("");
                  }}
                  className="min-h-11 tabular-nums"
                />
                <span className="shrink-0 text-sm text-muted-foreground">
                  {t.admin.settings.attendanceWindowHoursUnit}
                </span>
              </div>
            </div>
            <Button
              type="submit"
              variant="accent"
              disabled={savingWindow}
              className="min-h-11 font-semibold shadow-xs transition-transform active:scale-[0.98]"
            >
              {t.admin.settings.attendanceWindowSave}
            </Button>
          </form>
          <AnimatePresence initial={false}>
            {windowError && (
              <motion.p
                key="window-error"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm font-medium text-destructive"
                role="alert"
              >
                {windowError}
              </motion.p>
            )}
            {windowSaved && (
              <motion.p
                key="window-saved"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="mt-4 rounded-lg border border-brand-border bg-brand-subtle p-3 text-sm font-medium"
                aria-live="polite"
              >
                {t.admin.settings.attendanceWindowSaved}
              </motion.p>
            )}
          </AnimatePresence>
        </Panel>

        <Panel>
        <h2 className="text-lg font-semibold">{t.admin.settings.resetTitle}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{t.admin.settings.resetBody}</p>
        <p className="mt-3 text-sm text-muted-foreground">{t.admin.settings.styling}</p>
        <AnimatePresence initial={false}>
          {resetDone && (
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="mt-4 rounded-lg border border-brand-border bg-brand-subtle p-3 text-sm font-medium"
              aria-live="polite"
            >
              {t.admin.settings.resetDone}
            </motion.p>
          )}
        </AnimatePresence>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            className="min-h-11 font-semibold shadow-xs transition-transform active:scale-[0.98]"
            variant="accent"
            onClick={() => {
              clinic.resetDemo();
              setResetDone(true);
            }}
          >
            {t.admin.settings.reset}
          </Button>
          {sidebar?.onSignOut && (
            <Button
              type="button"
              className="min-h-11 gap-2 font-semibold transition-transform active:scale-[0.98]"
              variant="outline"
              onClick={sidebar.onSignOut}
            >
              <LogOut aria-hidden="true" className="size-4 rtl:-scale-x-100" />
              {t.admin.layout.signOut}
            </Button>
          )}
        </div>
      </Panel>
      </div>
    </MotionConfig>
  );
}
