"use client";

import { AnimatePresence, motion } from "motion/react";
import { Globe, Languages } from "lucide-react";
import type { ServiceLanguageMode } from "@/data/clinic-contracts";
import { useI18n } from "@/i18n/locale-provider";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/features/admin/admin-ui";
import type { ServiceDraft } from "@/features/admin/service-form-helpers";

/**
 * Language mode selector and localized title/description panels for the service form.
 */
export function ServiceLanguageCopySection({
  draft,
  onSelectMode,
  onPatchDraft,
}: {
  draft: ServiceDraft;
  onSelectMode: (mode: ServiceLanguageMode) => void;
  onPatchDraft: (patch: Partial<ServiceDraft>) => void;
}) {
  const { t } = useI18n();
  const isTwoColCopy = draft.mode === "bilingual";

  const languageModes: {
    value: ServiceLanguageMode;
    label: string;
    desc: string;
    Icon: typeof Languages;
  }[] = [
    {
      value: "bilingual",
      label: t.admin.services.modeBilingual,
      desc: t.admin.services.modeBilingualDesc,
      Icon: Languages,
    },
    {
      value: "en",
      label: t.admin.services.modeEnOnly,
      desc: t.admin.services.modeEnOnlyDesc,
      Icon: Globe,
    },
    {
      value: "ar",
      label: t.admin.services.modeArOnly,
      desc: t.admin.services.modeArOnlyDesc,
      Icon: Globe,
    },
  ];

  const visibleLocaleCards = [
    ...(draft.mode === "bilingual" || draft.mode === "en"
      ? [
          {
            key: "en" as const,
            dir: "ltr" as const,
            badge: t.admin.services.englishBadge,
            titleId: "service-title-en",
            descId: "service-desc-en",
            titleLabel: isTwoColCopy
              ? t.admin.services.serviceNameEn
              : t.admin.services.serviceName,
            descLabel: isTwoColCopy
              ? t.admin.services.descriptionEn
              : t.admin.services.descriptionLabel,
            titleValue: draft.titleEn,
            descValue: draft.descriptionEn,
            titlePlaceholder: t.admin.services.serviceNamePlaceholderEn,
            descPlaceholder: t.admin.services.descriptionPlaceholderEn,
            onTitleChange: (value: string) => onPatchDraft({ titleEn: value }),
            onDescChange: (value: string) => onPatchDraft({ descriptionEn: value }),
          },
        ]
      : []),
    ...(draft.mode === "bilingual" || draft.mode === "ar"
      ? [
          {
            key: "ar" as const,
            dir: "rtl" as const,
            badge: t.admin.services.arabicBadge,
            titleId: "service-title-ar",
            descId: "service-desc-ar",
            titleLabel: isTwoColCopy
              ? t.admin.services.serviceNameAr
              : t.admin.services.serviceName,
            descLabel: isTwoColCopy
              ? t.admin.services.descriptionAr
              : t.admin.services.descriptionLabel,
            titleValue: draft.titleAr,
            descValue: draft.descriptionAr,
            titlePlaceholder: t.admin.services.serviceNamePlaceholderAr,
            descPlaceholder: t.admin.services.descriptionPlaceholderAr,
            onTitleChange: (value: string) => onPatchDraft({ titleAr: value }),
            onDescChange: (value: string) => onPatchDraft({ descriptionAr: value }),
          },
        ]
      : []),
  ];

  return (
    <Panel>
      <div className="mb-5">
        <h2 className="text-base font-semibold tracking-tight">
          {t.admin.services.languageSectionTitle}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t.admin.services.languageSectionBody}
        </p>
      </div>

      <RadioGroup
        value={draft.mode}
        onValueChange={(val) => onSelectMode(val as ServiceLanguageMode)}
        aria-label={t.admin.services.languageSectionTitle}
        className="grid gap-3 sm:grid-cols-3"
      >
        {languageModes.map((opt) => {
          const Icon = opt.Icon;
          const selected = draft.mode === opt.value;
          const radioId = `service-lang-${opt.value}`;
          return (
            <Label
              key={opt.value}
              htmlFor={radioId}
              className={`flex min-h-16 cursor-pointer flex-col items-start rounded-xl border p-4 text-start font-normal transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring ${
                selected
                  ? "border-primary bg-primary/5 shadow-xs"
                  : "border-border hover:bg-muted/50"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className={`grid size-7 place-items-center rounded-md ${
                    selected
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                <RadioGroupItem value={opt.value} id={radioId} />
              </div>
              <span className="mt-2.5 text-sm font-semibold text-foreground">
                {opt.label}
              </span>
              <span className="mt-1 text-xs leading-5 text-muted-foreground">
                {opt.desc}
              </span>
            </Label>
          );
        })}
      </RadioGroup>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={draft.mode}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className={`mt-6 grid gap-5 ${
            isTwoColCopy ? "lg:grid-cols-2" : "grid-cols-1"
          }`}
        >
          {visibleLocaleCards.map((card) => (
            <div
              key={card.key}
              dir={card.dir}
              className="space-y-4 rounded-xl border border-border bg-background/60 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <Badge variant="info" className="rounded-full font-semibold">
                  {card.badge}
                </Badge>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {card.titleValue.length}/80
                </span>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor={card.titleId}>{card.titleLabel}</Label>
                <Input
                  id={card.titleId}
                  required
                  maxLength={80}
                  value={card.titleValue}
                  onChange={(e) => card.onTitleChange(e.target.value)}
                  placeholder={card.titlePlaceholder}
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor={card.descId} className="flex items-center justify-between gap-2">
                  <span>{card.descLabel}</span>
                  <span className="text-xs font-normal text-muted-foreground tabular-nums">
                    {card.descValue.length}/300
                  </span>
                </Label>
                <Textarea
                  id={card.descId}
                  className="min-h-28"
                  required
                  maxLength={300}
                  value={card.descValue}
                  onChange={(e) => card.onDescChange(e.target.value)}
                  placeholder={card.descPlaceholder}
                />
              </div>
            </div>
          ))}
        </motion.div>
      </AnimatePresence>
    </Panel>
  );
}
