"use client";

import { AnimatePresence, motion } from "motion/react";
import { CalendarCheck2, CalendarDays, Check, RefreshCw, UserCheck } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  visitReasonCategories,
  type Appointment,
  type Doctor,
  type VisitReasonCategory,
} from "@/data/clinic-contracts";
import { localizedDoctor } from "@/data/mock/localized-copy";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { cn } from "@/lib/utils";
import { getDoctorInitials } from "./patient-helpers";

type AvailableSlot = {
  time: string;
  doctorId: string;
  doctorName: string;
};

export function PatientBookingWizard({
  nextBookedApt,
  nextBookedDoctorName,
  nextBookedServiceTitle,
  onManageAppointments,
  onRescheduleNext,
  matchedReasonDurationMinutes,
  selectedReasonCategory,
  onCategoryChange,
  doctors,
  selectedServiceId,
  anyAvailableDoctor,
  onAnyAvailableChange,
  selectedDoctorId,
  onSelectDoctor,
  availableDates,
  selectedDate,
  onSelectDate,
  availableSlotsForDate,
  selectedTime,
  onSelectTime,
  symptomNote,
  onSymptomNoteChange,
  patientDisplayName,
  patientEmail,
  patientPhone,
  bookingPending,
  onBookAppointment,
}: {
  nextBookedApt: Appointment | null;
  nextBookedDoctorName: string;
  nextBookedServiceTitle: string;
  onManageAppointments: () => void;
  onRescheduleNext: (apt: Appointment) => void;
  matchedReasonDurationMinutes: number;
  selectedReasonCategory: VisitReasonCategory;
  onCategoryChange: (cat: VisitReasonCategory) => void;
  doctors: readonly Doctor[];
  selectedServiceId: string;
  anyAvailableDoctor: boolean;
  onAnyAvailableChange: (checked: boolean) => void;
  selectedDoctorId: string;
  onSelectDoctor: (doctorId: string) => void;
  availableDates: readonly string[];
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  availableSlotsForDate: readonly AvailableSlot[];
  selectedTime: string;
  onSelectTime: (timeStr: string) => void;
  symptomNote: string;
  onSymptomNoteChange: (note: string) => void;
  patientDisplayName: string;
  patientEmail: string;
  patientPhone: string;
  bookingPending: boolean;
  onBookAppointment: () => void;
}) {
  const { locale, formatDate, formatTime, t } = useI18n();

  return (
    <motion.div
      key="tab-book"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="space-y-6"
    >
      {nextBookedApt && (
        <Card className="rounded-3xl border border-primary/40 bg-brand-subtle p-5 sm:p-6 shadow-xs">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary/15 text-brand-link">
                <CalendarCheck2 aria-hidden="true" className="size-5" />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-bold text-foreground">
                  {t.patient.booking.alreadyBookedBannerTitle}
                </p>
                <p className="text-xs leading-relaxed text-foreground/85">
                  {interpolate(t.patient.booking.alreadyBookedBannerDesc, {
                    doctor: nextBookedDoctorName,
                    service: nextBookedServiceTitle,
                    date: formatDate(nextBookedApt.date, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    }),
                    time: formatTime(nextBookedApt.time),
                  })}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="accent"
                size="sm"
                onClick={onManageAppointments}
                className="min-h-11 rounded-xl px-4 text-xs font-semibold shadow-xs"
              >
                <CalendarCheck2 aria-hidden="true" className="size-4 me-1.5" />
                {t.patient.booking.viewMyAppointmentBtn}
              </Button>
              {nextBookedApt.status === "confirmed" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onRescheduleNext(nextBookedApt)}
                  className="min-h-11 rounded-xl px-3.5 text-xs font-semibold bg-background/80"
                >
                  <RefreshCw aria-hidden="true" className="size-3.5 me-1.5" />
                  {t.patient.booking.reschedule}
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      <Card className="rounded-3xl border border-border shadow-md overflow-hidden">
        <CardHeader className="border-b border-border/70 bg-muted/30 p-6 sm:p-8">
          <span className="eyebrow">{t.patient.booking.expressEyebrow}</span>
          <CardTitle className="text-2xl font-bold mt-1">
            {t.patient.booking.expressTitle}
          </CardTitle>
          <CardDescription className="text-xs">
            {t.patient.booking.expressDesc}
          </CardDescription>
        </CardHeader>

        <CardContent className="p-6 sm:p-8 space-y-8">
          {/* STEP 1: VISIT REASON CATEGORIES */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                {t.patient.booking.stepReason}
              </h3>
              <Badge variant="outline" className="text-xs">
                {interpolate(t.patient.booking.durationMins, { count: matchedReasonDurationMinutes })}
              </Badge>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {visitReasonCategories.map((cat) => {
                const isSelected = selectedReasonCategory === cat.id;
                const label = locale === "ar" ? cat.labelAr : cat.labelEn;
                const desc = locale === "ar" ? cat.descAr : cat.descEn;

                return (
                  <motion.button
                    key={cat.id}
                    type="button"
                    aria-pressed={isSelected}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => onCategoryChange(cat.id)}
                    className={`flex min-h-11 flex-col justify-between rounded-2xl border p-4 text-start transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                      isSelected
                        ? "border-primary bg-primary/5 ring-2 ring-primary/40 shadow-xs"
                        : "border-border hover:border-primary/40 hover:bg-muted/60"
                    }`}
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <span className="font-semibold text-sm text-foreground">{label}</span>
                      {isSelected && (
                        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                          <Check aria-hidden="true" className="size-3" />
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground leading-relaxed">{desc}</p>
                  </motion.button>
                );
              })}
            </div>
          </div>

          <Separator />

          {/* STEP 2: CLINICIAN & OPEN SLOTS */}
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                {t.patient.booking.stepClinician}
              </h3>

              {/* "Any Available Doctor" Switch */}
              <div className="flex items-center gap-2.5 rounded-2xl border border-border/80 bg-muted/40 px-3.5 py-2">
                <Switch
                  id="any-doctor-switch"
                  checked={anyAvailableDoctor}
                  onCheckedChange={onAnyAvailableChange}
                />
                <Label htmlFor="any-doctor-switch" className="cursor-pointer text-xs font-semibold text-foreground">
                  {t.patient.booking.anyAvailable}
                </Label>
              </div>
            </div>

            {/* Specific Doctor Selection if Switch is OFF */}
            <AnimatePresence initial={false}>
              {!anyAvailableDoctor && (
                <motion.div
                  key="doctor-select-grid"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="grid gap-3 sm:grid-cols-3"
                >
                  {doctors
                    .filter((doc) => doc.serviceIds.includes(selectedServiceId))
                    .map((doc) => {
                      const isSelected = selectedDoctorId === doc.id;
                      const dLoc = localizedDoctor(doc, locale);
                      return (
                        <motion.button
                          key={doc.id}
                          type="button"
                          aria-pressed={isSelected}
                          whileHover={{ y: -2 }}
                          whileTap={{ scale: 0.99 }}
                          onClick={() => onSelectDoctor(doc.id)}
                          className={`flex min-h-11 items-center gap-3 rounded-2xl border p-3 text-start transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                            isSelected
                              ? "border-primary bg-primary/5 ring-1 ring-primary"
                              : "border-border hover:border-primary/40 hover:bg-muted/50"
                          }`}
                        >
                          <Avatar className="size-10 border border-border">
                            {dLoc.image && (
                              <AvatarImage
                                key={dLoc.image}
                                src={dLoc.image}
                                alt={dLoc.name}
                                className="object-cover object-top"
                              />
                            )}
                            <AvatarFallback>{getDoctorInitials(dLoc.name)}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-foreground">{dLoc.name}</p>
                            <p className="truncate text-xs text-muted-foreground">{dLoc.specialty}</p>
                          </div>
                        </motion.button>
                      );
                    })}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Live Dates Picker */}
            <div className="space-y-3">
              <p className="text-xs font-semibold text-muted-foreground">
                {t.patient.booking.selectDateLabel}
              </p>
              {availableDates.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">{t.patient.booking.noDatesAvailable}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {availableDates.map((dateStr) => {
                    const isSelected = selectedDate === dateStr;
                    return (
                      <Button
                        key={dateStr}
                        type="button"
                        variant={isSelected ? "default" : "outline"}
                        size="sm"
                        onClick={() => onSelectDate(dateStr)}
                        className={`min-h-11 rounded-xl px-3.5 text-xs font-medium transition-transform active:scale-[0.98] ${
                          isSelected ? "shadow-sm" : ""
                        }`}
                      >
                        <CalendarDays className="size-3.5 me-1.5" />
                        {formatDate(dateStr, { weekday: "short", month: "short", day: "numeric" })}
                      </Button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live Time Slots Picker */}
            <AnimatePresence mode="wait" initial={false}>
              {selectedDate && (
                <motion.div
                  key={`slots-${selectedDate}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="space-y-3 pt-2"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-muted-foreground">
                      {t.patient.booking.selectTimeSlotLabel}
                    </p>
                    <span className="text-xs text-muted-foreground">
                      {interpolate(t.patient.booking.slotsOpenCount, { count: availableSlotsForDate.length })}
                    </span>
                  </div>

                  {availableSlotsForDate.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">
                      {t.patient.booking.noSlotsAvailable}
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                      {availableSlotsForDate.map((slot, index) => {
                        const isSelected = selectedTime === slot.time;
                        const docObj = doctors.find((d) => d.id === slot.doctorId);
                        const docDisplay = docObj ? localizedDoctor(docObj, locale).name : slot.doctorName;
                        return (
                          <motion.div
                            key={slot.time}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.15,
                              delay: Math.min(index * 0.02, 0.14),
                              ease: "easeOut",
                            }}
                          >
                            <Button
                              type="button"
                              variant={isSelected ? "default" : "outline"}
                              onClick={() => onSelectTime(slot.time)}
                              className={cn(
                                "min-h-14 h-auto w-full flex-col items-center justify-center rounded-xl py-2 px-2 text-xs font-semibold whitespace-normal text-center gap-1 transition-transform active:scale-[0.98]",
                                isSelected ? "shadow-sm" : ""
                              )}
                            >
                              <span className="tabular-nums font-bold leading-none">{formatTime(slot.time)}</span>
                              {anyAvailableDoctor && (
                                <span className="text-xs font-normal leading-tight opacity-90 text-center break-words max-w-full">
                                  {docDisplay}
                                </span>
                              )}
                            </Button>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <Separator />

          {/* STEP 3: OPTIONAL SYMPTOM NOTE & CONTACT AUTO-FILL */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
              {t.patient.booking.stepReview}
            </h3>

            <div className="space-y-2">
              <Label htmlFor="symptom-note" className="text-xs font-medium text-muted-foreground">
                {t.patient.booking.symptomLabel}
              </Label>
              <Textarea
                id="symptom-note"
                value={symptomNote}
                onChange={(e) => onSymptomNoteChange(e.target.value)}
                placeholder={t.patient.booking.symptomPlaceholder}
                className="rounded-2xl min-h-24 text-sm"
              />
            </div>

            {/* Signed-in patient auto-fill info */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-muted/40 p-4 text-xs">
              <div className="space-y-0.5">
                <p className="font-semibold text-foreground">
                  {interpolate(t.patient.booking.bookingForLabel, { name: patientDisplayName })}
                </p>
                <p className="text-muted-foreground">
                  {patientEmail} · {patientPhone}
                </p>
              </div>
              <Badge variant="outline" className="text-xs gap-1">
                <UserCheck className="size-3" />
                {t.patient.booking.autoPopulatedBadge}
              </Badge>
            </div>
          </div>

          {/* Book Button */}
          <div className="pt-2">
            <Button
              type="button"
              variant="accent"
              disabled={bookingPending || !selectedServiceId || !selectedDate || !selectedTime}
              onClick={onBookAppointment}
              className="min-h-12 w-full rounded-2xl text-sm font-bold shadow-md transition-transform active:scale-[0.99]"
            >
              {bookingPending ? (
                t.patient.booking.submittingBooking
              ) : (
                <>
                  <CalendarCheck2 className="size-4 me-2" />
                  {t.patient.booking.confirmBookCta}
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
