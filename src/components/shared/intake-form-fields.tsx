"use client";

import { CheckCircle2, FileText, Pill, ShieldAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  ALLERGIES_LIST,
  MEDICAL_CONDITIONS,
  NONE_REPORTED,
  NO_KNOWN_ALLERGIES,
} from "@/lib/intake-constants";
import { cn } from "@/lib/utils";

export interface IntakeMedicalState {
  noChangesVerified: boolean;
  conditions: string[];
  allergies: string[];
  medications: string;
}

/**
 * Pure state transition helper for the "no changes since last visit" shortcut.
 */
export function toggleNoChangesVerified(
  checked: boolean,
  current: Pick<IntakeMedicalState, "conditions" | "allergies" | "medications">
): IntakeMedicalState {
  if (checked) {
    return {
      noChangesVerified: true,
      conditions: current.conditions.length > 0 ? [...current.conditions] : [NONE_REPORTED],
      allergies: current.allergies.length > 0 ? [...current.allergies] : [NO_KNOWN_ALLERGIES],
      medications: current.medications.trim() ? current.medications : NONE_REPORTED,
    };
  }
  return {
    noChangesVerified: false,
    conditions: current.conditions.filter((c) => c !== NONE_REPORTED),
    allergies: current.allergies.filter((a) => a !== NO_KNOWN_ALLERGIES),
    medications: current.medications === NONE_REPORTED ? "" : current.medications,
  };
}

export interface IntakeInsuranceLabels {
  hasInsuranceLabel: string;
  hasInsuranceHint: string;
  providerLabel: string;
  providerPlaceholder: string;
  memberIdLabel: string;
  memberIdPlaceholder: string;
  notProvidedLabel?: string;
}

export interface IntakeInsuranceFieldsProps {
  idPrefix?: string;
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  provider: string;
  onProviderChange: (value: string) => void;
  memberId: string;
  onMemberIdChange: (value: string) => void;
  labels: IntakeInsuranceLabels;
  disabled?: boolean;
  readOnly?: boolean;
  alwaysShowInputs?: boolean;
}

export function IntakeInsuranceFields({
  idPrefix = "intake",
  enabled,
  onEnabledChange,
  provider,
  onProviderChange,
  memberId,
  onMemberIdChange,
  labels,
  disabled = false,
  readOnly = false,
  alwaysShowInputs = false,
}: IntakeInsuranceFieldsProps) {
  if (readOnly) {
    return (
      <div className="rounded-xl bg-muted/35 p-4 text-xs sm:text-sm">
        {enabled && (provider || memberId) ? (
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{labels.providerLabel}</dt>
              <dd className="mt-1 font-semibold text-foreground">{provider || "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{labels.memberIdLabel}</dt>
              <dd className="mt-1 font-semibold tabular-nums text-foreground">
                {memberId || "—"}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-muted-foreground">{labels.notProvidedLabel || "—"}</p>
        )}
      </div>
    );
  }

  const toggleId = `${idPrefix}-has-insurance-toggle`;
  const providerId = `${idPrefix}-insurance-provider`;
  const memberIdInputId = `${idPrefix}-insurance-member-id`;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4 rounded-xl bg-muted/40 p-3 sm:p-4">
        <div className="space-y-1">
          <Label
            htmlFor={toggleId}
            className="inline-flex min-h-11 cursor-pointer items-center text-xs font-medium leading-none sm:text-sm"
          >
            {labels.hasInsuranceLabel}
          </Label>
          <p className="text-xs text-muted-foreground">{labels.hasInsuranceHint}</p>
        </div>
        <Switch
          id={toggleId}
          checked={enabled}
          disabled={disabled}
          onCheckedChange={onEnabledChange}
          aria-label={labels.hasInsuranceLabel}
        />
      </div>

      {(enabled || alwaysShowInputs) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={providerId} className="text-xs text-muted-foreground">
              {labels.providerLabel}
            </Label>
            <Input
              id={providerId}
              value={provider}
              disabled={disabled || !enabled}
              onChange={(e) => onProviderChange(e.target.value)}
              placeholder={labels.providerPlaceholder}
              className="min-h-11 bg-background text-xs sm:text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={memberIdInputId} className="text-xs text-muted-foreground">
              {labels.memberIdLabel}
            </Label>
            <Input
              id={memberIdInputId}
              value={memberId}
              disabled={disabled || !enabled}
              onChange={(e) => onMemberIdChange(e.target.value)}
              placeholder={labels.memberIdPlaceholder}
              className="min-h-11 bg-background text-xs sm:text-sm"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export interface IntakeMedicalLabels {
  noChanges: string;
  noChangesHint: string;
  currentSummaryTitle?: string;
  editBtn?: string;
  medicalAlertTitle: string;
  medicalAlertPrefix: string;
  medicalConditions: string;
  allergies: string;
  allergiesAlertNote?: string;
  highPriorityBadge: string;
  medications: string;
  medicationsPlaceholder: string;
  noneReportedLabel: string;
  noKnownAllergiesLabel?: string;
  notesLabel?: string;
  notesPlaceholder?: string;
  notesHint?: string;
}

export interface IntakeMedicalFieldsProps {
  idPrefix?: string;
  noChangesVerified: boolean;
  onNoChangesChange: (checked: boolean) => void;
  conditions: readonly string[];
  onToggleCondition: (condition: string) => void;
  allergies: readonly string[];
  onToggleAllergy: (allergy: string) => void;
  medications: string;
  onMedicationsChange: (value: string) => void;
  notes?: string;
  onNotesChange?: (value: string) => void;
  labels: IntakeMedicalLabels;
  translateCondition?: (condition: string) => string;
  translateAllergy?: (allergy: string) => string;
  disabled?: boolean;
  readOnly?: boolean;
  collapseWhenVerified?: boolean;
  showAlertBanner?: boolean;
}

function renderBadgeList(
  items: readonly string[],
  translate: (value: string) => string,
  emptyLabel: string,
  destructive = false
) {
  if (items.length === 0) {
    return <span className="text-muted-foreground">{emptyLabel}</span>;
  }
  return items.map((item) => {
    const isNegative = item === NONE_REPORTED || item === NO_KNOWN_ALLERGIES;
    return (
      <Badge
        key={item}
        variant={isNegative ? "outline" : destructive ? "destructive" : "secondary"}
        className="text-xs"
      >
        {translate(item)}
      </Badge>
    );
  });
}

export function IntakeMedicalFields({
  idPrefix = "intake",
  noChangesVerified,
  onNoChangesChange,
  conditions,
  onToggleCondition,
  allergies,
  onToggleAllergy,
  medications,
  onMedicationsChange,
  notes,
  onNotesChange,
  labels,
  translateCondition = (v) => v,
  translateAllergy = (v) => v,
  disabled = false,
  readOnly = false,
  collapseWhenVerified = false,
  showAlertBanner = true,
}: IntakeMedicalFieldsProps) {
  const activeAllergies = allergies.filter((a) => a !== NO_KNOWN_ALLERGIES);
  const activeConditions = conditions.filter((c) => c !== NONE_REPORTED);
  const hasMedicalAlert = activeAllergies.length > 0 || activeConditions.length > 0;

  const noChangesId = `${idPrefix}-no-changes-toggle`;
  const conditionsLabelId = `${idPrefix}-conditions-label`;
  const allergiesLabelId = `${idPrefix}-allergies-label`;
  const medicationsId = `${idPrefix}-medications-input`;
  const notesId = `${idPrefix}-notes-input`;

  const summaryBlock = (
    <div className="space-y-4 rounded-xl bg-muted/40 p-4">
      {!readOnly && labels.currentSummaryTitle && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold text-foreground sm:text-sm">
            {labels.currentSummaryTitle}
          </p>
          {labels.editBtn && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => onNoChangesChange(false)}
              className="min-h-11 font-medium"
            >
              {labels.editBtn}
            </Button>
          )}
        </div>
      )}
      <dl className="grid gap-4 text-xs sm:text-sm">
        <div className="space-y-1.5">
          <dt className="font-medium text-muted-foreground">{labels.medicalConditions}</dt>
          <dd className="flex flex-wrap gap-1.5 text-foreground">
            {renderBadgeList(conditions, translateCondition, labels.noneReportedLabel)}
          </dd>
        </div>
        <div className="space-y-1.5">
          <dt className="font-medium text-muted-foreground">{labels.allergies}</dt>
          <dd className="flex flex-wrap gap-1.5 text-foreground">
            {renderBadgeList(
              allergies,
              translateAllergy,
              labels.noKnownAllergiesLabel ?? labels.noneReportedLabel,
              true
            )}
          </dd>
        </div>
        <div className="space-y-1.5">
          <dt className="font-medium text-muted-foreground">{labels.medications}</dt>
          <dd className="text-foreground">
            {medications === NONE_REPORTED
              ? labels.noneReportedLabel
              : medications.trim() || "—"}
          </dd>
        </div>
        {typeof notes === "string" && notes.trim() && labels.notesLabel ? (
          <div className="space-y-1.5">
            <dt className="font-medium text-muted-foreground">{labels.notesLabel}</dt>
            <dd className="whitespace-pre-wrap text-foreground">{notes}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );

  return (
    <div className="space-y-6">
      {showAlertBanner && hasMedicalAlert && (
        <Alert className="border-border bg-destructive/10 text-foreground shadow-xs">
          <ShieldAlert aria-hidden="true" className="size-5 text-destructive" />
          <AlertTitle className="font-semibold text-destructive">
            {labels.medicalAlertTitle}
          </AlertTitle>
          <AlertDescription className="text-xs text-muted-foreground sm:text-sm">
            {labels.medicalAlertPrefix}{" "}
            <strong className="text-foreground">
              {[
                ...activeAllergies.map(translateAllergy),
                ...activeConditions.map(translateCondition),
              ].join(", ")}
            </strong>
            .
          </AlertDescription>
        </Alert>
      )}

      {readOnly ? (
        summaryBlock
      ) : (
        <>
          <div className="flex items-start justify-between gap-4 rounded-xl bg-muted/40 p-3.5 sm:p-4">
            <div className="space-y-1">
              <Label
                htmlFor={noChangesId}
                className="inline-flex min-h-11 cursor-pointer items-center text-xs font-medium leading-none sm:text-sm"
              >
                {labels.noChanges}
              </Label>
              <p className="text-xs text-muted-foreground">{labels.noChangesHint}</p>
            </div>
            <Switch
              id={noChangesId}
              checked={noChangesVerified}
              disabled={disabled}
              onCheckedChange={onNoChangesChange}
              aria-label={labels.noChanges}
            />
          </div>

          {collapseWhenVerified && noChangesVerified ? (
            summaryBlock
          ) : (
            <>
              <div className="space-y-3">
                <span
                  id={conditionsLabelId}
                  className="block text-xs font-medium text-foreground sm:text-sm"
                >
                  {labels.medicalConditions}
                </span>
                <div
                  role="group"
                  aria-labelledby={conditionsLabelId}
                  className="flex flex-wrap gap-2"
                >
                  {MEDICAL_CONDITIONS.map((cond) => {
                    const isSelected = conditions.includes(cond);
                    return (
                      <Button
                        key={cond}
                        type="button"
                        variant={isSelected ? "default" : "outline"}
                        disabled={disabled}
                        onClick={() => onToggleCondition(cond)}
                        aria-pressed={isSelected}
                        className="min-h-11 min-w-11 gap-1.5 rounded-lg px-3 py-2 text-xs font-medium sm:text-sm"
                      >
                        {isSelected ? (
                          <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                        ) : (
                          <div className="size-4 shrink-0 rounded-full border border-current opacity-40" />
                        )}
                        <span>{translateCondition(cond)}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              <Separator />

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    id={allergiesLabelId}
                    className="block text-xs font-medium text-foreground sm:text-sm"
                  >
                    {labels.allergies} {labels.allergiesAlertNote ?? ""}
                  </span>
                  <Badge variant="outline" className="text-xs text-destructive">
                    {labels.highPriorityBadge}
                  </Badge>
                </div>
                <div
                  role="group"
                  aria-labelledby={allergiesLabelId}
                  className="flex flex-wrap gap-2"
                >
                  {ALLERGIES_LIST.map((allergy) => {
                    const isSelected = allergies.includes(allergy);
                    return (
                      <Button
                        key={allergy}
                        type="button"
                        variant={isSelected ? "default" : "outline"}
                        disabled={disabled}
                        onClick={() => onToggleAllergy(allergy)}
                        aria-pressed={isSelected}
                        className={cn(
                          "min-h-11 min-w-11 gap-1.5 rounded-lg px-3 py-2 text-xs font-medium sm:text-sm",
                          isSelected &&
                            "border-destructive bg-destructive/15 text-destructive hover:bg-destructive/25"
                        )}
                      >
                        {isSelected ? (
                          <ShieldAlert aria-hidden="true" className="size-4 shrink-0" />
                        ) : (
                          <div className="size-4 shrink-0 rounded-full border border-current opacity-40" />
                        )}
                        <span>{translateAllergy(allergy)}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              <Separator />

              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <Pill aria-hidden="true" className="size-4 text-brand-primary" />
                  <Label htmlFor={medicationsId} className="text-xs font-medium sm:text-sm">
                    {labels.medications}
                  </Label>
                </div>
                <Textarea
                  id={medicationsId}
                  value={medications}
                  disabled={disabled}
                  onChange={(e) => onMedicationsChange(e.target.value)}
                  placeholder={labels.medicationsPlaceholder}
                  rows={3}
                  className="resize-none bg-background text-xs sm:text-sm"
                />
              </div>

              {onNotesChange && labels.notesLabel && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <FileText aria-hidden="true" className="size-4 text-brand-primary" />
                    <Label htmlFor={notesId} className="text-xs font-medium sm:text-sm">
                      {labels.notesLabel}
                    </Label>
                  </div>
                  <Textarea
                    id={notesId}
                    value={notes ?? ""}
                    disabled={disabled}
                    onChange={(e) => onNotesChange(e.target.value)}
                    placeholder={labels.notesPlaceholder}
                    rows={3}
                    className="resize-none bg-background text-xs sm:text-sm"
                  />
                  {labels.notesHint ? (
                    <p className="text-xs text-muted-foreground">{labels.notesHint}</p>
                  ) : null}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
