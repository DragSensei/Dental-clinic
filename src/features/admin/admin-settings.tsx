"use client";
import { useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Clock, LogOut, Shield } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
  const [savingInsurance, setSavingInsurance] = useState(false);
  const [insuranceSaved, setInsuranceSaved] = useState(false);
  const [insuranceError, setInsuranceError] = useState("");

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

  const handleToggleInsurance = async (next: boolean) => {
    setInsuranceError("");
    setInsuranceSaved(false);
    setSavingInsurance(true);
    try {
      await clinic.updateClinicSettings({ insuranceSectionEnabled: next });
      setInsuranceSaved(true);
    } catch {
      setInsuranceError(t.admin.settings.insuranceSectionError);
    } finally {
      setSavingInsurance(false);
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
              <motion.div
                key="window-error"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="mt-4"
              >
                <Alert variant="destructive" className="border-destructive/30 bg-destructive/10">
                  <AlertDescription className="text-sm font-medium text-destructive">
                    {windowError}
                  </AlertDescription>
                </Alert>
              </motion.div>
            )}
            {windowSaved && (
              <motion.div
                key="window-saved"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="mt-4"
              >
                <Alert role="status" aria-live="polite" className="border-brand-border bg-brand-subtle">
                  <AlertDescription className="text-sm font-medium text-foreground">
                    {t.admin.settings.attendanceWindowSaved}
                  </AlertDescription>
                </Alert>
              </motion.div>
            )}
          </AnimatePresence>
        </Panel>

        <Panel>
          <div className="flex items-center gap-2">
            <Shield aria-hidden="true" className="size-5 text-primary" />
            <h2 className="text-lg font-semibold">{t.admin.settings.insuranceSectionTitle}</h2>
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            {t.admin.settings.insuranceSectionDesc}
          </p>
          <div className="mt-5 flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/30 p-4">
            <div className="space-y-1">
              <Label
                htmlFor="clinic-insurance-section-enabled"
                className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium"
              >
                {t.admin.settings.insuranceSectionLabel}
              </Label>
              <p className="text-xs text-muted-foreground">
                {clinic.insuranceSectionEnabled
                  ? t.admin.settings.insuranceSectionEnabledHint
                  : t.admin.settings.insuranceSectionDisabledHint}
              </p>
            </div>
            <Switch
              id="clinic-insurance-section-enabled"
              checked={clinic.insuranceSectionEnabled}
              disabled={savingInsurance}
              onCheckedChange={(checked) => void handleToggleInsurance(checked)}
              aria-label={t.admin.settings.insuranceSectionLabel}
            />
          </div>
          <AnimatePresence initial={false}>
            {insuranceError && (
              <motion.div
                key="insurance-error"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="mt-4"
              >
                <Alert variant="destructive" className="border-destructive/30 bg-destructive/10">
                  <AlertDescription className="text-sm font-medium text-destructive">
                    {insuranceError}
                  </AlertDescription>
                </Alert>
              </motion.div>
            )}
            {insuranceSaved && (
              <motion.div
                key="insurance-saved"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="mt-4"
              >
                <Alert role="status" aria-live="polite" className="border-brand-border bg-brand-subtle">
                  <AlertDescription className="text-sm font-medium text-foreground">
                    {t.admin.settings.insuranceSectionSaved}
                  </AlertDescription>
                </Alert>
              </motion.div>
            )}
          </AnimatePresence>
        </Panel>

        <Panel>
        <h2 className="text-lg font-semibold">{t.admin.settings.resetTitle}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{t.admin.settings.resetBody}</p>
        <p className="mt-3 text-sm text-muted-foreground">{t.admin.settings.styling}</p>
        <AnimatePresence initial={false}>
          {resetDone && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="mt-4"
            >
              <Alert role="status" aria-live="polite" className="border-brand-border bg-brand-subtle">
                <AlertDescription className="text-sm font-medium text-foreground">
                  {t.admin.settings.resetDone}
                </AlertDescription>
              </Alert>
            </motion.div>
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
              className="group/logout min-h-11 gap-2 font-semibold transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-destructive/30 hover:bg-destructive/15 hover:text-destructive active:translate-y-0 active:scale-[0.98] dark:hover:border-destructive/40 dark:hover:bg-destructive/25 dark:hover:text-destructive"
              variant="outline"
              onClick={sidebar.onSignOut}
            >
              <LogOut
                aria-hidden="true"
                className="size-4 transition-transform duration-200 ease-out group-hover/logout:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover/logout:-translate-x-0.5"
              />
              {t.admin.layout.signOut}
            </Button>
          )}
        </div>
      </Panel>
      </div>
    </MotionConfig>
  );
}
