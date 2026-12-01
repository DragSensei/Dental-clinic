"use client";

import { Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Doctor, VisitCareSummary } from "@/data/clinic-contracts";
import { localizedDoctor } from "@/data/mock/localized-copy";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { formatVisitSummaryShortId } from "./patient-helpers";

export function PrescriptionPrintDialog({
  visit,
  doctor,
  patientDisplayName,
  patientEmail,
  visitDateLabel,
  onClose,
  onPrint,
}: {
  visit: VisitCareSummary | null;
  doctor?: Doctor;
  patientDisplayName: string;
  patientEmail: string;
  visitDateLabel: string;
  onClose: () => void;
  onPrint: () => void;
}) {
  const { locale, t } = useI18n();

  return (
    <Dialog open={Boolean(visit)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        style={{ maxHeight: "90vh" }}
        className="sm:max-w-xl overflow-y-auto overflow-x-hidden min-w-0 w-full"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Printer className="size-5 text-brand-primary" />
            {t.patient.care.rxModalTitle}
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            {t.patient.care.rxModalDesc}
          </DialogDescription>
        </DialogHeader>

        {visit && (
          <div className="space-y-5 py-2 min-w-0">
            {/* Clinic Letterhead */}
            <div className="border-b border-border pb-4 flex flex-col sm:flex-row justify-between items-start gap-2 min-w-0">
              <div>
                <h3 className="font-bold text-base text-foreground tracking-tight">
                  {t.brand.name}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t.patient.care.rxClinicTagline}
                </p>
                <p className="text-xs text-muted-foreground break-words">
                  {t.patient.care.rxClinicAddress}
                </p>
              </div>
              <Badge variant="outline" className="text-xs font-mono shrink-0">
                RX-{formatVisitSummaryShortId(visit.id)}
              </Badge>
            </div>

            {/* Patient & Doctor metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-muted/30 p-3 rounded-lg">
              <div>
                <span className="text-muted-foreground block">{t.patient.care.patientNameLabel}</span>
                <span className="font-semibold text-foreground">{patientDisplayName}</span>
                <span className="text-xs text-muted-foreground block">{patientEmail}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">{t.patient.care.attendingDoctorLabel}</span>
                <span className="font-semibold text-foreground">
                  {doctor ? localizedDoctor(doctor, locale).name : t.admin.unknownDoctor}
                </span>
                <span className="text-xs text-muted-foreground block">
                  {interpolate(t.patient.care.issueDateLabel, { date: visitDateLabel })}
                </span>
              </div>
            </div>

            {/* Rx Items Table */}
            <div className="space-y-2 min-w-0">
              <span className="font-bold text-sm text-foreground flex items-center gap-1.5">
                <span className="text-brand-primary font-serif italic text-base">℞</span>
                {t.patient.care.rxFormulationsHeading}
              </span>
              <Table className="w-full">
                <TableHeader>
                  <TableRow>
                    <TableHead className="whitespace-normal">{t.patient.care.colMedication}</TableHead>
                    <TableHead className="whitespace-normal">{t.patient.care.colDosage}</TableHead>
                    <TableHead className="whitespace-normal">{t.patient.care.colFrequency}</TableHead>
                    <TableHead className="whitespace-nowrap">{t.patient.care.colDuration}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visit.prescriptions.map((rx) => (
                    <TableRow key={rx.id}>
                      <TableCell className="font-medium text-foreground whitespace-normal break-words align-top min-w-32">
                        <div>
                          <span className="font-semibold">{rx.medication}</span>
                          <span className="block text-xs text-muted-foreground italic break-words">
                            {rx.instructions}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-normal break-words align-top">{rx.dosage}</TableCell>
                      <TableCell className="whitespace-normal break-words align-top">{rx.frequency}</TableCell>
                      <TableCell className="whitespace-nowrap align-top">
                        {interpolate(t.patient.care.daysValue, { days: rx.durationDays })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Digital Signature & Seal */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pt-2 border-t border-border text-xs min-w-0">
              <div className="text-muted-foreground space-y-0.5 break-words">
                <span className="font-semibold text-foreground block">{t.patient.care.clinicianVerification}</span>
                <span className="break-words">{t.patient.care.licensedBy}</span>
                <span className="block text-xs font-mono break-all">{t.patient.care.verificationHash}</span>
              </div>
              <div className="shrink-0 sm:text-end">
                <Badge variant="success" className="text-xs">
                  {t.patient.care.digitalSealValid}
                </Badge>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t.patient.care.closeBtn}
          </Button>
          <Button type="button" variant="accent" onClick={onPrint} className="font-semibold">
            <Printer className="size-4 me-1.5" />
            {t.patient.care.printModalBtn}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
