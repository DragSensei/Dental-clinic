"use client";

import Link from "next/link";
import { CalendarCheck, Sparkles, Stethoscope } from "lucide-react";
import type { Doctor, Service, ServiceLanguageMode } from "@/data/clinic-contracts";
import { getServiceCategoryLabel, localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { dictionaries } from "@/i18n/dictionaries";
import { interpolate } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import { useI18n } from "@/i18n/locale-provider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ExpandableCard } from "@/components/shared/expandable-card";
import { Panel } from "@/features/admin/admin-ui";

/**
 * Sticky patient card live preview and assigned clinicians panel beside the service form.
 */
export function ServicePreviewAside({
  mode,
  languageMode,
  titleAr,
  descriptionAr,
  previewService,
  previewLocale,
  onChangePreviewLocale,
  assignedDoctors,
}: {
  mode: "create" | "edit";
  languageMode: ServiceLanguageMode;
  titleAr: string;
  descriptionAr: string;
  previewService: Service;
  previewLocale: Locale;
  onChangePreviewLocale: (locale: Locale) => void;
  assignedDoctors: readonly Doctor[];
}) {
  const { locale, t } = useI18n();
  const previewCopy = localizedService(previewService, previewLocale);
  const previewDict = dictionaries[previewLocale];

  return (
    <aside className="space-y-4 xl:sticky xl:top-20">
      <Panel>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-brand-primary">
              <Sparkles aria-hidden="true" className="size-3.5" />
              <span>{t.admin.services.previewTitle}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {t.admin.services.previewSubtitle}
            </p>
          </div>

          <ToggleGroup
            multiple={false}
            spacing={1}
            value={[previewLocale]}
            onValueChange={(vals) => {
              const next = vals[0];
              if (next === "en" || next === "ar") {
                onChangePreviewLocale(next);
              }
            }}
            aria-label={t.admin.services.previewLanguageLabel}
            className="rounded-full border border-border bg-muted p-1"
          >
            {(["en", "ar"] as const).map((lang) => (
              <ToggleGroupItem
                key={lang}
                value={lang}
                className="min-h-11 min-w-11 rounded-full px-3 text-sm font-semibold text-muted-foreground hover:text-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:shadow-xs aria-pressed:hover:bg-primary data-[pressed]:bg-primary data-[pressed]:text-primary-foreground data-[pressed]:shadow-xs data-[pressed]:hover:bg-primary"
              >
                {lang === "en" ? "EN" : "العربية"}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div dir={previewLocale === "ar" ? "rtl" : "ltr"} className="mt-4">
          <ExpandableCard
            key={`preview-${previewService.id}-${previewLocale}`}
            title={previewCopy.title}
            src={previewService.image}
            description={previewCopy.description}
            category={getServiceCategoryLabel(previewService.category, previewLocale)}
            duration={previewService.durationMinutes}
            dir={previewLocale === "ar" ? "rtl" : "ltr"}
            className="w-full"
            classNameExpanded="[&_h4]:text-foreground [&_h4]:font-semibold [&_h4]:text-base [&_h4]:mt-3.5 [&_h4:first-child]:mt-0 [&_h4]:mb-1 [&_p]:text-muted-foreground [&_p]:text-sm [&_p]:leading-relaxed"
          >
            <h4>{previewDict.services.card.overviewHeading}</h4>
            <p>{previewCopy.extendedDetails?.overview || previewCopy.description}</p>

            <h4>{previewDict.services.card.procedureHeading}</h4>
            <p>
              {previewCopy.extendedDetails?.procedure ||
                (previewLocale === "ar"
                  ? "يستخدم فريقنا الطبي أحدث تقنيات التصوير التشخيصي والبروتوكولات اللطيفة لضمان راحتك الكاملة طوال الزيارة."
                  : "Our experienced clinical team utilizes modern diagnostic imaging, gentle dental protocols, and sterile instrumentation to ensure complete comfort throughout your visit.")}
            </p>

            <h4>{previewDict.services.card.benefitsHeading}</h4>
            <p>
              {previewCopy.extendedDetails?.benefits ||
                (previewLocale === "ar"
                  ? "يحافظ على صحة الفم، ويستعيد الوظيفة الطبيعية والمظهر المتناسق، ويدعم صحة الأسنان على المدى الطويل."
                  : "Preserves your oral health, restores full biting function, enhances smile aesthetics, and supports lasting dental wellness.")}
            </p>

            <h4>{previewDict.services.card.aftercareHeading}</h4>
            <p>
              {previewCopy.extendedDetails?.aftercare ||
                (previewLocale === "ar"
                  ? "حافظ على التفريش والخيط يوميًا، واتبع إرشادات العناية المنزلية الموصى بها، والتزم بالمتابعة الدورية."
                  : "Maintain everyday brushing and flossing, follow personalized home-care recommendations, and attend routine examinations.")}
            </p>

            <div className="mt-4 flex w-full flex-wrap items-center justify-between gap-4 border-t border-brand-border pt-3.5">
              <span className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-action px-5 text-sm font-semibold text-action-foreground shadow-sm">
                <CalendarCheck aria-hidden="true" className="size-4" />
                {previewDict.services.card.bookNow}
              </span>
              <span className="text-xs text-muted-foreground">
                {interpolate(previewDict.services.card.consultationDuration, {
                  count: previewService.durationMinutes,
                })}
              </span>
            </div>
          </ExpandableCard>
        </div>
        <p className="mt-2.5 text-center text-xs text-muted-foreground">
          {t.admin.services.previewClickHint}
        </p>

        <p className="mt-3 rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          {languageMode === "en"
            ? t.admin.services.previewDefaultingToEn
            : languageMode === "ar"
            ? t.admin.services.previewDefaultingToAr
            : titleAr.trim() && descriptionAr.trim()
            ? t.admin.services.previewBilingualReady
            : t.admin.services.previewNeedsAr}
        </p>
      </Panel>

      {mode === "edit" && (
        <Panel>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Stethoscope aria-hidden="true" className="size-4 text-brand-primary" />
            <span>{t.admin.services.assignedClinicians}</span>
          </div>
          {assignedDoctors.length > 0 ? (
            <ul className="mt-3 flex flex-wrap gap-2">
              {assignedDoctors.map((doc) => (
                <li key={doc.id}>
                  <Link
                    href={`/admin/doctors/${doc.id}`}
                    className="inline-flex min-h-11 items-center rounded-full border border-border bg-background px-3.5 text-xs font-medium hover:bg-brand-subtle"
                  >
                    {localizedDoctor(doc, locale).name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {t.admin.services.noAssignedClinicians}
            </p>
          )}
        </Panel>
      )}
    </aside>
  );
}
