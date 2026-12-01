"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { MotionConfig } from "motion/react";
import { ArrowLeft, CheckCircle2, ExternalLink } from "lucide-react";
import {
  type Doctor,
  type Service,
  type ServiceLanguageMode,
} from "@/data/clinic-contracts";
import { localizedService } from "@/data/mock/localized-copy";
import { errorKeyFrom } from "@/i18n/errors";
import { interpolate } from "@/i18n/format";
import type { ErrorKey } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { useI18n } from "@/i18n/locale-provider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { PageTitle, Panel } from "@/features/admin/admin-ui";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import {
  buildPreviewService,
  countFilledSections,
  createEmptyServiceDraft,
  getActiveClinicalFilledCount,
  resolveInitialDraft,
  validateAndBuildServicePayload,
  type ExtendedDraft,
  type ServiceDraft,
  type ServiceFormPayload,
} from "@/features/admin/service-form-helpers";
import { ServiceLanguageCopySection } from "@/features/admin/service-language-copy-section";
import {
  ServiceClinicalSection,
  ServiceMetadataSection,
} from "@/features/admin/service-details-sections";
import { ServicePreviewAside } from "@/features/admin/service-preview-aside";

/**
 * Create/edit service catalog form with localized copy, metadata, clinical guide, and live preview.
 */
export function ServiceForm({
  mode,
  service,
  doctors = [],
  onSave,
}: {
  mode: "create" | "edit";
  service?: Service;
  doctors?: readonly Doctor[];
  onSave: (payload: ServiceFormPayload) => Promise<unknown>;
}) {
  const { locale, t } = useI18n();

  const [draft, setDraft] = useState<ServiceDraft>(() => resolveInitialDraft(service));
  const [clinicalOpen, setClinicalOpen] = useState(
    () =>
      countFilledSections(draft.extendedEn) > 0 ||
      countFilledSections(draft.extendedAr) > 0
  );
  const [previewLocale, setPreviewLocale] = useState<Locale>(locale);
  const [errorKey, setErrorKey] = useState<ErrorKey | "">("");
  const [customError, setCustomError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  const assignedDoctors = service
    ? doctors.filter((doc) => doc.serviceIds.includes(service.id))
    : [];

  const previewService = buildPreviewService(draft, locale, service?.id);
  const previewCopy = localizedService(previewService, previewLocale);
  const filledCount = getActiveClinicalFilledCount(draft);

  function patchDraft(patch: Partial<ServiceDraft>) {
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  function handleSelectMode(nextMode: ServiceLanguageMode) {
    setDraft((prev) => ({ ...prev, mode: nextMode }));
    setCustomError("");
    setErrorKey("");
  }

  function handleUpdateExtended(
    target: "en" | "ar",
    key: keyof ExtendedDraft,
    value: string
  ) {
    setDraft((prev) =>
      target === "en"
        ? { ...prev, extendedEn: { ...prev.extendedEn, [key]: value } }
        : { ...prev, extendedAr: { ...prev.extendedAr, [key]: value } }
    );
  }

  function resetForCreateAnother() {
    setDraft(createEmptyServiceDraft());
    setClinicalOpen(false);
    setErrorKey("");
    setCustomError("");
    setSaved(false);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorKey("");
    setCustomError("");
    setSaved(false);

    const validation = validateAndBuildServicePayload({
      draft,
      serviceId: service?.id,
      missingBilingualError: t.admin.services.missingBilingualError,
    });

    if (!validation.ok) {
      if (validation.customError) setCustomError(validation.customError);
      if (validation.errorKey) setErrorKey(validation.errorKey);
      return;
    }

    setPending(true);
    try {
      await onSave(validation.payload);
      setSaved(true);
    } catch (cause) {
      setErrorKey(errorKeyFrom(cause, "save_service_failed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <PageTitle
        title={mode === "create" ? t.admin.services.createTitle : t.admin.services.editTitle}
        description={
          mode === "create" ? t.admin.services.createBody : t.admin.services.editBody
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {mode === "edit" && service && (
              <Link
                className={buttonVariants({
                  variant: "outline",
                  className: "min-h-11 inline-flex items-center gap-2",
                })}
                href={`/services/${service.id}`}
              >
                <ExternalLink aria-hidden="true" className="size-4" />
                {t.admin.services.viewPublicPage}
              </Link>
            )}
            <Link
              className={buttonVariants({
                variant: "outline",
                className: "min-h-11 inline-flex items-center gap-2",
              })}
              href="/admin/services"
            >
              <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
              {t.admin.services.backToServices}
            </Link>
          </div>
        }
      />

      {mode === "create" && saved ? (
        <Panel>
          <div className="py-8 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-brand-subtle text-brand-primary">
              <CheckCircle2 aria-hidden="true" className="size-7" />
            </span>
            <h2 className="mt-4 text-xl font-semibold tracking-tight">
              {t.admin.services.created}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {previewCopy.title} ·{" "}
              {interpolate(t.admin.services.minutes, {
                count: previewService.durationMinutes,
              })}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                className={buttonVariants({
                  variant: "accent",
                  className: "min-h-11 font-semibold",
                })}
                href="/admin/services"
              >
                {t.admin.services.backToServices}
              </Link>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={resetForCreateAnother}
              >
                {t.admin.services.createAnother}
              </Button>
            </div>
          </div>
        </Panel>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
          <form className="space-y-6" onSubmit={handleSubmit}>
            <ServiceLanguageCopySection
              draft={draft}
              onSelectMode={handleSelectMode}
              onPatchDraft={patchDraft}
            />

            <ServiceMetadataSection
              category={draft.category}
              duration={draft.duration}
              image={draft.image}
              previewTitle={previewCopy.title}
              previewDescription={previewCopy.description}
              onPatchDraft={patchDraft}
            />

            <ServiceClinicalSection
              mode={draft.mode}
              extendedEn={draft.extendedEn}
              extendedAr={draft.extendedAr}
              filledCount={filledCount}
              open={clinicalOpen}
              onToggleOpen={() => setClinicalOpen((open) => !open)}
              onUpdateExtended={handleUpdateExtended}
            />

            {(errorKey || customError) && (
              <AlertErrorWithEverything
                description={customError || (errorKey ? t.errors[errorKey] : "")}
                onDismiss={() => {
                  setErrorKey("");
                  setCustomError("");
                }}
                dismissLabel={locale === "ar" ? "إغلاق" : "Dismiss"}
              />
            )}

            {saved && mode === "edit" && (
              <Alert
                role="status"
                aria-live="polite"
                className="border-brand-border bg-brand-subtle text-brand-primary"
              >
                <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                <AlertDescription className="text-sm font-medium text-brand-primary">
                  {t.admin.services.saved}
                </AlertDescription>
              </Alert>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 sm:px-6">
              <Link
                href="/admin/services"
                className={buttonVariants({ variant: "outline", className: "min-h-11" })}
              >
                {t.admin.services.backToServices}
              </Link>
              <Button
                type="submit"
                variant="accent"
                className="min-h-11 min-w-44 font-semibold shadow-xs"
                disabled={pending}
              >
                {pending
                  ? t.admin.services.saving
                  : mode === "create"
                  ? t.admin.services.createSubmit
                  : t.admin.services.save}
              </Button>
            </div>
          </form>

          <ServicePreviewAside
            mode={mode}
            languageMode={draft.mode}
            titleAr={draft.titleAr}
            descriptionAr={draft.descriptionAr}
            previewService={previewService}
            previewLocale={previewLocale}
            onChangePreviewLocale={setPreviewLocale}
            assignedDoctors={assignedDoctors}
          />
        </div>
      )}
    </MotionConfig>
  );
}
