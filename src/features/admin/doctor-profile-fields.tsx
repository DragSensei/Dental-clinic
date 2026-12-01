"use client";
/* eslint-disable @next/next/no-img-element */

import { DOCTOR_IMAGE_PRESETS } from "@/data/clinic-contracts";
import { ImageUploadCropper } from "@/components/shared/image-upload-cropper";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n/locale-provider";

export interface DoctorProfileFieldsValue {
  image: string;
  credentials: string;
  experienceBadge: string;
  experienceSummary: string;
  languages: string;
  comfortFocus: string;
}

export const EMPTY_DOCTOR_PROFILE_FIELDS: DoctorProfileFieldsValue = {
  image: "",
  credentials: "",
  experienceBadge: "",
  experienceSummary: "",
  languages: "",
  comfortFocus: "",
};

/**
 * Shared clinician card inputs for editing or creating dynamic landing card profiles.
 */
export function DoctorProfileFields({
  value,
  onChange,
  compact = false,
  previewName,
  previewSpecialty,
  previewBio,
}: {
  value: DoctorProfileFieldsValue;
  onChange: (next: DoctorProfileFieldsValue) => void;
  compact?: boolean;
  previewName?: string;
  previewSpecialty?: string;
  previewBio?: string;
}) {
  const { locale, t } = useI18n();
  const labels = t.admin.doctors;

  function patch<K extends keyof DoctorProfileFieldsValue>(key: K, nextVal: DoctorProfileFieldsValue[K]) {
    onChange({ ...value, [key]: nextVal });
  }

  return (
    <div className="space-y-4 border-t border-border/70 pt-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">{labels.profileFieldsHeading}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">{labels.profileFieldsHint}</p>
      </div>

      <ImageUploadCropper
        value={value.image}
        onChange={(nextUrl) => patch("image", nextUrl)}
        folder="doctors"
        aspect={1}
        maxDimension={800}
        maxBytes={250 * 1024}
        label={labels.portraitUrl}
        hint={labels.portraitUploadHint}
        previewName={previewName}
        previewSpecialty={previewSpecialty}
        previewBio={previewBio}
        previewBadge={value.experienceBadge}
      />

      <div className="space-y-2">
        <span className="block text-xs font-medium text-muted-foreground">
          {labels.portraitPresetsLabel}
        </span>
        <div className="flex flex-wrap gap-2">
          {DOCTOR_IMAGE_PRESETS.map((preset) => {
            const active = value.image.trim() === preset.url;
            const presetLabel = locale === "ar" ? preset.labelAr : preset.labelEn;
            return (
              <Button
                key={preset.url}
                type="button"
                variant={active ? "secondary" : "outline"}
                aria-pressed={active}
                onClick={() => patch("image", preset.url)}
                className={`min-h-11 max-w-full min-w-0 gap-2 rounded-xl px-3 py-1.5 text-sm font-medium ${
                  active ? "border-brand-primary bg-brand-subtle text-brand-primary" : ""
                }`}
              >
                <img
                  src={preset.url}
                  alt={presetLabel}
                  className="size-7 shrink-0 rounded-lg object-cover object-top"
                />
                <span className="truncate">{presetLabel}</span>
              </Button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="doctor-experience-badge">{labels.experienceBadge}</Label>
          <Input
            id="doctor-experience-badge"
            maxLength={60}
            value={value.experienceBadge}
            onChange={(e) => patch("experienceBadge", e.target.value)}
            placeholder="10 yrs exp"
          />
        </div>

        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="doctor-languages">{labels.languages}</Label>
          <Input
            id="doctor-languages"
            maxLength={200}
            value={value.languages}
            onChange={(e) => patch("languages", e.target.value)}
            placeholder="Arabic, English"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="doctor-credentials">{labels.credentials}</Label>
          <Input
            id="doctor-credentials"
            maxLength={300}
            value={value.credentials}
            onChange={(e) => patch("credentials", e.target.value)}
            placeholder="BDS, MSc Restorative Dentistry"
          />
        </div>

        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="doctor-experience-summary">{labels.experienceSummary}</Label>
          <Input
            id="doctor-experience-summary"
            maxLength={300}
            value={value.experienceSummary}
            onChange={(e) => patch("experienceSummary", e.target.value)}
            placeholder="10 years experience · Implant specialist"
          />
        </div>
      </div>

      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor="doctor-comfort-focus">{labels.comfortFocus}</Label>
        <Textarea
          id="doctor-comfort-focus"
          className={compact ? "min-h-20" : "min-h-24"}
          maxLength={1000}
          value={value.comfortFocus}
          onChange={(e) => patch("comfortFocus", e.target.value)}
          placeholder="Gentle explain-first consultations and anxiety-free diagnostics…"
        />
      </div>
    </div>
  );
}
