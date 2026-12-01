import type { Event as RbcEvent, View } from "react-big-calendar";
import type { Appointment, Doctor, Service } from "@/data/clinic-contracts";
import type { Locale } from "@/i18n/locales";

export const HOUR_COL_WIDTH_PX = 210;
export const LANE_HEIGHT_PX = 94;
export const CALENDAR_VIEWS_ORDER: readonly View[] = ["week", "day", "month", "agenda"];

export type ClinicAlertSummary = {
  hasIntake?: boolean;
  consentSigned?: boolean;
  hasMedicalAlert: boolean;
  conditions?: readonly string[];
  allergies?: readonly string[];
  medications?: string;
  receptionConfirmed?: boolean;
  receptionConfirmedAt?: string;
  receptionConfirmedByName?: string;
  updatedAt?: string;
  lastUpdatedByRole?: string;
  lastUpdatedByName?: string;
  receptionistNotes?: string;
};

export type CalendarGoogleStatus = "loading" | "connected" | "disconnected" | "error";

export type ClinicBigCalendarProps = {
  appointments: readonly Appointment[];
  services: readonly Service[];
  doctors: readonly Doctor[];
  alertsByEmail?: Readonly<Record<string, ClinicAlertSummary>>;
  selectedAppointmentId?: string | null;
  onSelectAppointment?: (appointment: Appointment) => void;
  onAppointmentSynced?: (appointmentId: string, eventId?: string | null) => void;
  showDoctor?: boolean;
  showPhone?: boolean;
  primaryLabel?: "patient" | "service";
  showMiniCalendar?: boolean;
  showFilters?: boolean;
  showAccountPhoneFilters?: boolean;
  showGoogleSyncBar?: boolean;
  initialView?: View;
  initialDate?: string;
  workingHoursStartHour?: number;
  workingHoursEndHour?: number;
  callbackURL?: string;
  title?: string;
  subtitle?: string;
  className?: string;
};

export type ClinicCalendarEventMeta = {
  appointment: Appointment;
  primaryTitle: string;
  primaryLabel: "patient" | "service";
  serviceTitle: string;
  doctorName: string;
  durationMinutes: number;
  isCheckup: boolean;
  checkupLabel: string;
  alert?: ClinicAlertSummary;
  showDoctor: boolean;
  showPhone: boolean;
  isSelected: boolean;
  statusLabel: string;
  formattedTime: string;
  medicalAlertLabel: string;
  confirmedLabel: string;
  syncedLabel: string;
};

export interface ClinicCalendarEvent extends RbcEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  resource: ClinicCalendarEventMeta;
}

export type TransposedConfigValue = {
  locale: Locale;
  dir: "ltr" | "rtl";
  startHour: number;
  endHour: number;
  todayIso: string;
  mounted: boolean;
  nowMinutesOfDay: number | null;
  selectedAppointmentId: string | null;
  viewLabels: Record<View, string>;
  dayColumnHeader: string;
  noVisitsDay: string;
  medicalAlertLabel: string;
  showMiniCalendarButton: boolean;
  miniCalOpen: boolean;
  toggleMiniCalendarLabel: string;
  onToggleMiniCalendar?: () => void;
  onSelectAppointment?: (appointment: Appointment) => void;
  onRequestViewChange?: (view: View, nextDate?: Date) => void;
};

export type MiniCalendarConfigValue = {
  open: boolean;
  currentDate: Date;
  todayIso: string;
  mounted: boolean;
  locale: Locale;
  appointmentDates: ReadonlySet<string>;
  onSelectDate: (d: Date) => void;
  onClose: () => void;
};
