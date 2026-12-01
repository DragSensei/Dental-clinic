"use client";
/* eslint-disable @next/next/no-img-element */

import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, FileText } from "lucide-react";
import {
  SERVICE_CATEGORIES,
  SERVICE_IMAGE_PRESETS,
  type ServiceLanguageMode,
} from "@/data/clinic-contracts";
import { getServiceCategoryLabel } from "@/data/mock/localized-copy";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { ImageUploadCropper } from "@/components/shared/image-upload-cropper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppCombobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/features/admin/admin-ui";
import {
  DURATION_PRESETS,
  MAX_SERVICE_DURATION,
  MIN_SERVICE_DURATION,
  type ExtendedDraft,
  type ServiceDraft,
} from "@/features/admin/service-form-helpers";

/**
 * Category, appointment duration presets, and cover image controls for a service.
 */
export function ServiceMetadataSection({
  category,
  duration,
  image,
  previewTitle,
  previewDescription,
  onPatchDraft,
}: {
  category: string;
  duration: string;
  image: string;
  previewTitle?: string;
  previewDescription?: string;
  onPatchDraft: (patch: Partial<ServiceDraft>) => void;
}) {
  const { locale, t } = useI18n();
  const categoryOptions = SERVICE_CATEGORIES.map((cat) => ({
    value: cat.value,
    label: locale === "ar" ? cat.ar : cat.en,
  }));
  const parsedDuration = Number(duration);
  const resolvedDuration =
    Number.isInteger(parsedDuration) &&
    parsedDuration >= MIN_SERVICE_DURATION &&
    parsedDuration <= MAX_SERVICE_DURATION
      ? parsedDuration
      : 45;

  return (
    <Panel>
      <div className="mb-5">
        <h2 className="text-base font-semibold tracking-tight">
          {t.admin.services.detailsSectionTitle}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t.admin.services.detailsSectionBody}
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <AppCombobox
          label={t.admin.services.categoryLabel}
          options={categoryOptions}
          value={category}
          onValueChange={(next) => onPatchDraft({ category: next })}
          placeholder={t.admin.services.categoryLabel}
        />

        <div className="grid gap-2">
          <Label htmlFor="service-duration-input">
            {t.admin.services.duration}
          </Label>
          <div className="flex flex-wrap items-center gap-2">
            {DURATION_PRESETS.map((preset) => {
              const active = Number(duration) === preset;
              return (
                <Button
                  key={preset}
                  type="button"
                  variant={active ? "accent" : "secondary"}
                  size="sm"
                  aria-pressed={active}
                  onClick={() => onPatchDraft({ duration: String(preset) })}
                  className="min-h-11 rounded-full px-3.5 text-xs font-semibold tabular-nums"
                >
                  {interpolate(t.admin.services.minutes, { count: preset })}
                </Button>
              );
            })}
            <Input
              id="service-duration-input"
              className="w-24 tabular-nums"
              type="number"
              min={MIN_SERVICE_DURATION}
              max={MAX_SERVICE_DURATION}
              step={1}
              required
              value={duration}
              onChange={(e) => onPatchDraft({ duration: e.target.value })}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {t.admin.services.durationHint}
          </p>
        </div>
      </div>

      <div className="mt-6 space-y-4 border-t border-border pt-6">
        <ImageUploadCropper
          value={image}
          onChange={(nextUrl) => onPatchDraft({ image: nextUrl })}
          folder="services"
          aspect={16 / 10}
          maxDimension={960}
          maxBytes={250 * 1024}
          label={t.admin.services.coverImageLabel}
          hint={t.admin.services.coverUploadHint}
          emptyLabel={t.admin.services.noPhotoSelected}
          previewVariant="service"
          previewName={previewTitle}
          previewSpecialty={getServiceCategoryLabel(category, locale)}
          previewBio={previewDescription}
          previewBadge={interpolate(t.admin.services.minutes, { count: resolvedDuration })}
        />

        <div>
          <p className="mb-2.5 text-xs font-medium text-muted-foreground">
            {t.admin.services.imagePresetsLabel}
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {SERVICE_IMAGE_PRESETS.map((preset) => {
              const selected = image.trim() === preset.url;
              return (
                <Button
                  key={preset.url}
                  type="button"
                  variant="ghost"
                  aria-pressed={selected}
                  onClick={() => onPatchDraft({ image: preset.url })}
                  className={`group relative block min-h-11 overflow-hidden rounded-xl border p-0 text-start whitespace-normal transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    selected
                      ? "border-primary ring-2 ring-ring"
                      : "border-border hover:border-brand-primary/50"
                  }`}
                >
                  <div className="aspect-16/10 w-full overflow-hidden bg-muted">
                    <img
                      src={preset.url}
                      alt={locale === "ar" ? preset.labelAr : preset.labelEn}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  </div>
                  <span className="block truncate px-2 py-1.5 text-xs font-medium text-foreground">
                    {locale === "ar" ? preset.labelAr : preset.labelEn}
                  </span>
                  {selected && (
                    <span className="absolute top-1.5 end-1.5 grid size-5 place-items-center rounded-full bg-action text-action-foreground shadow-xs">
                      <Check aria-hidden="true" className="size-3" />
                    </span>
                  )}
                </Button>
              );
            })}
          </div>
        </div>
      </div>
    </Panel>
  );
}

/**
 * Collapsible clinical overview, procedure, benefits, and aftercare editor.
 */
export function ServiceClinicalSection({
  mode,
  extendedEn,
  extendedAr,
  filledCount,
  open,
  onToggleOpen,
  onUpdateExtended,
}: {
  mode: ServiceLanguageMode;
  extendedEn: ExtendedDraft;
  extendedAr: ExtendedDraft;
  filledCount: number;
  open: boolean;
  onToggleOpen: () => void;
  onUpdateExtended: (target: "en" | "ar", key: keyof ExtendedDraft, value: string) => void;
}) {
  const { t } = useI18n();
  const isTwoColCopy = mode === "bilingual";
  const showEn = mode === "bilingual" || mode === "en";
  const showAr = mode === "bilingual" || mode === "ar";

  const clinicalFields: {
    key: keyof ExtendedDraft;
    label: string;
    placeholderEn: string;
    placeholderAr: string;
  }[] = [
    {
      key: "overview",
      label: t.admin.services.overviewLabel,
      placeholderEn: "What this care area addresses and who it helps…",
      placeholderAr: "نظرة عامة حول ما يعالجه هذا القسم ولمن يناسب…",
    },
    {
      key: "procedure",
      label: t.admin.services.procedureLabel,
      placeholderEn: "Step-by-step description of the patient experience…",
      placeholderAr: "وصف مبسط لخطوات الإجراء وما يتوقعه المريض…",
    },
    {
      key: "benefits",
      label: t.admin.services.benefitsLabel,
      placeholderEn: "Key clinical outcomes and patient comfort advantages…",
      placeholderAr: "أبرز الفوائد العلاجية والراحة طويلة الأمد للمريض…",
    },
    {
      key: "aftercare",
      label: t.admin.services.aftercareLabel,
      placeholderEn: "Recovery guidance and everyday maintenance habits…",
      placeholderAr: "إرشادات العناية المنزلية والمتابعة بعد الزيارة…",
    },
  ];

  const activeLocales = [
    ...(showEn
      ? [
          {
            key: "en" as const,
            dir: "ltr" as const,
            badge: t.admin.services.englishBadge,
            values: extendedEn,
          },
        ]
      : []),
    ...(showAr
      ? [
          {
            key: "ar" as const,
            dir: "rtl" as const,
            badge: t.admin.services.arabicBadge,
            values: extendedAr,
          },
        ]
      : []),
  ];

  return (
    <Panel>
      <Button
        type="button"
        variant="ghost"
        aria-expanded={open}
        aria-controls="service-clinical-details"
        onClick={onToggleOpen}
        className="flex h-auto min-h-11 w-full items-center justify-between gap-4 rounded-lg px-0 py-1 text-start font-normal whitespace-normal hover:bg-transparent aria-expanded:bg-transparent"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-brand-subtle text-brand-primary">
            <FileText aria-hidden="true" className="size-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              {t.admin.services.clinicalSectionTitle}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {t.admin.services.clinicalSectionBody}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <Badge variant="secondary" className="rounded-full px-3 py-1 tabular-nums">
            {interpolate(t.admin.services.clinicalFilledCount, { count: filledCount })}
          </Badge>
          <ChevronDown
            aria-hidden="true"
            className={`size-4 text-muted-foreground transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </div>
      </Button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id="service-clinical-details"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="mt-6 space-y-5 border-t border-border pt-6">
              {clinicalFields.map((item) => (
                <div key={item.key} className="space-y-2">
                  <p className="text-sm font-semibold text-foreground">{item.label}</p>
                  <div
                    className={`grid gap-4 ${
                      isTwoColCopy ? "lg:grid-cols-2" : "grid-cols-1"
                    }`}
                  >
                    {activeLocales.map((loc) => {
                      const fieldId = `service-clinical-${item.key}-${loc.key}`;
                      return (
                        <div key={loc.key} dir={loc.dir} className="space-y-1.5">
                          {isTwoColCopy && (
                            <Label htmlFor={fieldId} className="text-xs text-muted-foreground">
                              {loc.badge}
                            </Label>
                          )}
                          <Textarea
                            id={fieldId}
                            aria-label={isTwoColCopy ? `${item.label} (${loc.badge})` : item.label}
                            className="min-h-24"
                            maxLength={2000}
                            value={loc.values[item.key]}
                            onChange={(e) => onUpdateExtended(loc.key, item.key, e.target.value)}
                            placeholder={
                              loc.key === "en" ? item.placeholderEn : item.placeholderAr
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  );
}
