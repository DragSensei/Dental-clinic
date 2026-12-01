"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Banknote,
  Check,
  CreditCard,
  Plus,
  Receipt,
  Trash2,
  Wallet,
} from "lucide-react";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppCombobox } from "@/components/ui/combobox";
import { HoldButton } from "@/components/ui/hold-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  DESK_PAYMENT_METHODS,
  type Appointment,
  type DeskPaymentMethod,
  type PatientInvoice,
  type TreatmentPhase,
  type TreatmentPlan,
} from "@/data/clinic-contracts";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { errorKeyFrom } from "@/i18n/errors";
import { formatEgp, interpolate, intlLocale } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { cn, formatInvoiceShortId } from "@/lib/utils";
import {
  createReceptionistInvoice,
  fetchPatientTreatmentPlanOptional,
  patchReceptionistInvoice,
  type ReceptionistPatientRecord,
} from "./receptionist-shared";

type DraftLineItem = {
  key: string;
  treatmentPhaseId?: string;
  procedure: string;
  tooth: string;
  feeEgp: number;
};

export function CreateInvoiceDialog({
  open,
  onOpenChange,
  patients,
  appointments,
  initialPatientEmail,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patients: readonly ReceptionistPatientRecord[];
  appointments: readonly Appointment[];
  initialPatientEmail?: string;
  onCreated: (invoice: PatientInvoice) => void;
}) {
  const { locale, formatDate, formatTime, t } = useI18n();
  const copy = t.receptionist;
  const clinic = useClinic();

  const registeredPatients = useMemo(
    () => patients.filter((p) => p.hasAccount),
    [patients]
  );

  const [selectedEmail, setSelectedEmail] = useState("");
  const [appointmentId, setAppointmentId] = useState("");
  const [nextInstallmentDate, setNextInstallmentDate] = useState("");
  const [plan, setPlan] = useState<TreatmentPlan | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);

  const [draftItems, setDraftItems] = useState<DraftLineItem[]>([]);
  const [customProcedure, setCustomProcedure] = useState("");
  const [customTooth, setCustomTooth] = useState("");
  const [customFee, setCustomFee] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      setErrorMsg("");
      const cleaned = initialPatientEmail?.trim().toLowerCase() ?? "";
      const matched = cleaned
        ? registeredPatients.find((p) => p.email.toLowerCase() === cleaned)
        : undefined;
      setSelectedEmail(matched?.email ?? registeredPatients[0]?.email ?? "");
      setAppointmentId("");
      setNextInstallmentDate("");
      setDraftItems([]);
      setCustomProcedure("");
      setCustomTooth("");
      setCustomFee("");
    });
    return () => cancelAnimationFrame(frame);
  }, [open, initialPatientEmail, registeredPatients]);

  useEffect(() => {
    if (!open || !selectedEmail) {
      return;
    }
    let active = true;
    const frame = requestAnimationFrame(() => {
      setLoadingPlan(true);
      fetchPatientTreatmentPlanOptional(selectedEmail)
        .then((loaded) => {
          if (active) setPlan(loaded);
        })
        .catch(() => {
          if (active) setPlan(null);
        })
        .finally(() => {
          if (active) setLoadingPlan(false);
        });
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, [open, selectedEmail]);

  const patientOptions = useMemo(
    () =>
      registeredPatients.map((p) => ({
        value: p.email,
        label: `${p.name} (${p.email})`,
      })),
    [registeredPatients]
  );

  const patientAppointments = useMemo(() => {
    if (!selectedEmail) return [];
    const target = selectedEmail.toLowerCase();
    return appointments
      .filter((a) => a.email.toLowerCase() === target && a.status !== "cancelled")
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  }, [appointments, selectedEmail]);

  const appointmentOptions = useMemo(() => {
    const serviceMap = new Map(clinic.services.map((s) => [s.id, s]));
    const doctorMap = new Map(clinic.doctors.map((d) => [d.id, d]));
    return [
      { value: "", label: copy.noAppointmentOption },
      ...patientAppointments.map((a) => {
        const srv = serviceMap.get(a.serviceId);
        const doc = doctorMap.get(a.doctorId);
        const srvTitle = srv ? localizedService(srv, locale).title : a.serviceId;
        const docName = doc ? localizedDoctor(doc, locale).name : a.doctorId;
        return {
          value: a.id,
          label: `${formatDate(a.date, { month: "short", day: "numeric" })} ${formatTime(a.time)} · ${srvTitle} (${docName})`,
        };
      }),
    ];
  }, [
    patientAppointments,
    clinic.services,
    clinic.doctors,
    locale,
    formatDate,
    formatTime,
    copy.noAppointmentOption,
  ]);

  const addedPhaseIds = useMemo(
    () => new Set(draftItems.map((it) => it.treatmentPhaseId).filter(Boolean)),
    [draftItems]
  );

  const handleAddPhase = (phase: TreatmentPhase) => {
    if (addedPhaseIds.has(phase.id)) return;
    const fee = phase.outOfPocketEgp > 0 ? phase.outOfPocketEgp : phase.totalFeeEgp;
    setDraftItems((prev) => [
      ...prev,
      {
        key: `phase-${phase.id}-${Date.now()}`,
        treatmentPhaseId: phase.id,
        procedure: phase.title,
        tooth: phase.toothNumber ? `#${phase.toothNumber}` : "",
        feeEgp: Math.max(0, Math.round(fee)),
      },
    ]);
  };

  const handleAddCustomItem = () => {
    const proc = customProcedure.trim();
    const fee = Math.round(Number(customFee));
    if (!proc || !Number.isFinite(fee) || fee < 0) return;
    setDraftItems((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        procedure: proc,
        tooth: customTooth.trim(),
        feeEgp: fee,
      },
    ]);
    setCustomProcedure("");
    setCustomTooth("");
    setCustomFee("");
  };

  const draftTotal = useMemo(
    () => draftItems.reduce((sum, item) => sum + item.feeEgp, 0),
    [draftItems]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!selectedEmail || draftItems.length === 0 || draftTotal <= 0) {
      setErrorMsg(copy.invoiceItemsRequiredError);
      return;
    }

    setSubmitting(true);
    try {
      const created = await createReceptionistInvoice({
        patientEmail: selectedEmail,
        ...(appointmentId ? { appointmentId } : {}),
        ...(nextInstallmentDate ? { nextInstallmentDate } : {}),
        items: draftItems.map((it) => ({
          ...(it.treatmentPhaseId ? { treatmentPhaseId: it.treatmentPhaseId } : {}),
          procedure: it.procedure,
          ...(it.tooth.trim() ? { tooth: it.tooth.trim() } : {}),
          feeEgp: it.feeEgp,
        })),
      });
      onCreated(created);
      onOpenChange(false);
    } catch (err) {
      const key = errorKeyFrom(err, "submit_failed");
      setErrorMsg(t.errors[key] || copy.createInvoiceFailed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <Receipt aria-hidden="true" className="size-5 text-brand-primary" />
            {copy.createInvoiceTitle}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            {copy.createInvoiceDesc}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
            {copy.registeredOnlyNote}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <AppCombobox
              label={copy.selectPatientLabel}
              options={patientOptions}
              value={selectedEmail}
              onValueChange={(email) => {
                setSelectedEmail(email);
                setAppointmentId("");
                setDraftItems([]);
              }}
              emptyMessage={copy.noRegisteredPatients}
              disabled={patientOptions.length === 0}
            />

            <AppCombobox
              label={copy.linkAppointmentLabel}
              options={appointmentOptions}
              value={appointmentId}
              onValueChange={setAppointmentId}
              disabled={!selectedEmail}
              readOnly
            />
          </div>

          {/* Treatment Plan Phases from DB */}
          {selectedEmail && (
            <div className="space-y-2 rounded-xl border border-border bg-background/60 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {copy.treatmentPlanPhasesTitle}
                </p>
                {loadingPlan && (
                  <span className="text-xs text-muted-foreground">{copy.loadingPatientPlan}</span>
                )}
              </div>

              {!loadingPlan && (!plan || plan.phases.length === 0) ? (
                <p className="text-xs text-muted-foreground">{copy.noPlanPhasesNote}</p>
              ) : (
                <div className="space-y-2">
                  {plan?.phases.map((phase) => {
                    const added = addedPhaseIds.has(phase.id);
                    const fee =
                      phase.outOfPocketEgp > 0 ? phase.outOfPocketEgp : phase.totalFeeEgp;
                    return (
                      <div
                        key={phase.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-card px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-foreground">{phase.title}</p>
                          <p className="text-muted-foreground tabular-nums">
                            {phase.toothNumber ? `#${phase.toothNumber} · ` : ""}
                            {formatEgp(fee, locale, copy.currencyEgp)}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={added ? "secondary" : "outline"}
                          disabled={added}
                          onClick={() => handleAddPhase(phase)}
                          className="min-h-11 rounded-lg px-3 text-xs font-semibold"
                        >
                          {added ? (
                            <>
                              <Check aria-hidden="true" className="me-1 size-3.5" />
                              {copy.phaseAddedBadge}
                            </>
                          ) : (
                            <>
                              <Plus aria-hidden="true" className="me-1 size-3.5" />
                              {copy.addPhaseItemBtn}
                            </>
                          )}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Custom Line Item Builder */}
          <div className="space-y-3 rounded-xl border border-border bg-muted/25 p-3.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {copy.customItemTitle}
            </p>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1.5fr)_110px_120px]">
              <div className="grid gap-1">
                <Label htmlFor="custom-proc" className="text-xs">
                  {copy.procedureLabel}
                </Label>
                <Input
                  id="custom-proc"
                  value={customProcedure}
                  onChange={(e) => setCustomProcedure(e.target.value)}
                  placeholder={copy.procedurePlaceholder}
                  maxLength={200}
                  className="min-h-11"
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="custom-tooth" className="text-xs">
                  {copy.toothOptionalLabel}
                </Label>
                <Input
                  id="custom-tooth"
                  value={customTooth}
                  onChange={(e) => setCustomTooth(e.target.value)}
                  placeholder={copy.toothPlaceholder}
                  maxLength={50}
                  className="min-h-11"
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="custom-fee" className="text-xs">
                  {copy.feeEgpLabel}
                </Label>
                <Input
                  id="custom-fee"
                  type="number"
                  min={0}
                  max={1000000}
                  value={customFee}
                  onChange={(e) => setCustomFee(e.target.value)}
                  placeholder="650"
                  className="min-h-11"
                />
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!customProcedure.trim() || customFee === "" || Number(customFee) < 0}
              onClick={handleAddCustomItem}
              className="min-h-11 rounded-xl px-3.5 text-xs font-semibold"
            >
              <Plus aria-hidden="true" className="me-1.5 size-4" />
              {copy.addCustomItemBtn}
            </Button>
          </div>

          {/* Draft Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="uppercase tracking-wide text-muted-foreground">
                {copy.draftItemsTitle}
              </span>
              <span className="text-foreground tabular-nums">
                {copy.draftTotalLabel}: {formatEgp(draftTotal, locale, copy.currencyEgp)}
              </span>
            </div>

            {draftItems.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                {copy.emptyDraftItems}
              </p>
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border bg-card">
                {draftItems.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-foreground">{item.procedure}</p>
                      <p className="text-muted-foreground">
                        {item.tooth || copy.generalToothLabel}
                        {item.treatmentPhaseId && (
                          <Badge variant="outline" className="ms-2 text-[10px]">
                            Phase
                          </Badge>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold tabular-nums text-foreground">
                        {formatEgp(item.feeEgp, locale, copy.currencyEgp)}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={copy.removeItemAria}
                        onClick={() =>
                          setDraftItems((prev) => prev.filter((d) => d.key !== item.key))
                        }
                        className="min-h-11 min-w-11 rounded-lg text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-1.5 sm:max-w-xs">
            <Label htmlFor="next-installment-date" className="text-xs">
              {copy.nextInstallmentOptional}
            </Label>
            <Input
              id="next-installment-date"
              type="date"
              value={nextInstallmentDate}
              onChange={(e) => setNextInstallmentDate(e.target.value)}
              className="min-h-11"
            />
          </div>

          {errorMsg && (
            <AlertErrorWithEverything
              description={errorMsg}
              onDismiss={() => setErrorMsg("")}
              dismissLabel={copy.dismiss}
            />
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
              className="min-h-11 rounded-xl text-xs"
            >
              {copy.cancelKeepBtn}
            </Button>
            <Button
              type="submit"
              variant="accent"
              disabled={submitting || !selectedEmail || draftItems.length === 0 || draftTotal <= 0}
              className="min-h-11 rounded-xl text-xs font-semibold"
            >
              {submitting ? copy.creatingInvoice : copy.submitInvoiceBtn}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeskRecordPaymentDialog({
  invoice,
  onOpenChange,
  onPaid,
}: {
  invoice: PatientInvoice | null;
  onOpenChange: (open: boolean) => void;
  onPaid: (updated: PatientInvoice) => void;
}) {
  const { locale, t } = useI18n();
  const copy = t.receptionist;
  const [method, setMethod] = useState<DeskPaymentMethod>("cash");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const methodLabels: Record<DeskPaymentMethod, string> = {
    cash: copy.paymentMethodCash,
    card: copy.paymentMethodCard,
    other: copy.paymentMethodOther,
  };

  const methodIcons: Record<DeskPaymentMethod, typeof Banknote> = {
    cash: Banknote,
    card: CreditCard,
    other: Wallet,
  };

  const handleConfirm = async () => {
    if (!invoice) return;
    setErrorMsg("");
    setSubmitting(true);
    try {
      const updated = await patchReceptionistInvoice(invoice.id, {
        action: "record_payment",
        paymentMethod: method,
      });
      onPaid(updated);
      onOpenChange(false);
    } catch (err) {
      const key = errorKeyFrom(err, "invalid_transition");
      setErrorMsg(t.errors[key] || copy.paymentFailed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={Boolean(invoice)} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <Banknote aria-hidden="true" className="size-5 text-brand-primary" />
            {copy.recordPaymentTitle}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            {invoice
              ? interpolate(copy.recordPaymentDesc, {
                  id: formatInvoiceShortId(invoice.id, 6),
                  amount: new Intl.NumberFormat(intlLocale[locale]).format(invoice.balanceEgp),
                })
              : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <span id="desk-payment-method-label" className="block text-xs font-semibold text-foreground">
              {copy.paymentMethodLabel}
            </span>
            <RadioGroup
              aria-labelledby="desk-payment-method-label"
              value={method}
              onValueChange={(v) => setMethod(v as DeskPaymentMethod)}
              className="grid gap-2"
            >
              {DESK_PAYMENT_METHODS.map((opt) => {
                const Icon = methodIcons[opt];
                const selected = method === opt;
                return (
                  <Label
                    key={opt}
                    htmlFor={`desk-pay-${opt}`}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2 text-sm transition-colors",
                      selected
                        ? "border-primary bg-primary/5 font-semibold text-foreground"
                        : "border-border text-muted-foreground hover:bg-muted/50"
                    )}
                  >
                    <RadioGroupItem value={opt} id={`desk-pay-${opt}`} />
                    <Icon aria-hidden="true" className="size-4 text-brand-primary" />
                    <span>{methodLabels[opt]}</span>
                  </Label>
                );
              })}
            </RadioGroup>
          </div>

          {errorMsg && (
            <AlertErrorWithEverything
              description={errorMsg}
              onDismiss={() => setErrorMsg("")}
              dismissLabel={copy.dismiss}
            />
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
            className="min-h-11 rounded-xl text-xs"
          >
            {copy.cancelKeepBtn}
          </Button>
          <Button
            type="button"
            variant="accent"
            disabled={submitting}
            onClick={handleConfirm}
            className="min-h-11 rounded-xl text-xs font-semibold"
          >
            {submitting ? copy.recordingPayment : copy.confirmPaymentBtn}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DeskVoidInvoiceDialog({
  invoice,
  onOpenChange,
  onVoided,
}: {
  invoice: PatientInvoice | null;
  onOpenChange: (open: boolean) => void;
  onVoided: (updated: PatientInvoice) => void;
}) {
  const { locale, t } = useI18n();
  const copy = t.receptionist;
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleConfirm = async () => {
    if (!invoice) return;
    setErrorMsg("");
    setSubmitting(true);
    try {
      const updated = await patchReceptionistInvoice(invoice.id, { action: "void" });
      onVoided(updated);
      onOpenChange(false);
    } catch (err) {
      const key = errorKeyFrom(err, "invalid_transition");
      setErrorMsg(t.errors[key] || copy.voidFailed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={Boolean(invoice)} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold text-destructive">
            <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
            {copy.voidInvoiceTitle}
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed sm:text-sm">
            {invoice
              ? interpolate(copy.voidInvoiceDesc, {
                  id: formatInvoiceShortId(invoice.id, 6),
                  amount: new Intl.NumberFormat(intlLocale[locale]).format(invoice.balanceEgp),
                })
              : ""}
          </DialogDescription>
        </DialogHeader>

        {errorMsg && (
          <AlertErrorWithEverything
            description={errorMsg}
            onDismiss={() => setErrorMsg("")}
            dismissLabel={copy.dismiss}
          />
        )}

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
            className="min-h-11 rounded-xl text-xs"
          >
            {copy.cancelKeepBtn}
          </Button>
          <HoldButton
            variant="destructive"
            holdDuration={1500}
            disabled={submitting}
            holdingLabel={copy.voidingInvoice}
            completeLabel={copy.confirmVoidBtn}
            onHoldComplete={handleConfirm}
            className="min-h-11 rounded-xl text-xs font-semibold"
          >
            {submitting ? copy.voidingInvoice : copy.confirmVoidBtn}
          </HoldButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
