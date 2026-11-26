import moment from "moment";
import { momentLocalizer, type Formats, type Messages } from "react-big-calendar";
import type { Locale } from "@/i18n/locales";
import { intlLocaleTag } from "./calendar-math";
import type { ClinicCalendarEvent } from "./calendar-types";

moment.locale("en");
export const calendarLocalizer = momentLocalizer(moment);

export function getCalendarCopy(locale: Locale) {
  if (locale === "ar") {
    return {
      today: "اليوم",
      previous: "السابق",
      next: "التالي",
      week: "الأسبوع",
      work_week: "أسبوع العمل",
      day: "اليوم",
      month: "الشهر",
      agenda: "الأجندة",
      date: "التاريخ",
      time: "الوقت",
      event: "الموعد",
      allDay: "طوال اليوم",
      noEventsInRange: "لا توجد مواعيد في هذه الفترة.",
      dayColumnHeader: "اليوم",
      noVisitsDay: "لا توجد زيارات",
      medicalAlert: "تنبيه طبي",
      confirmedByPatient: "مؤكد من المريض",
      syncedShort: "Google ✓",
      miniCalLabel: "التقويم الشهري",
      legendLabel: "دليل الحالات",
      googleConnectPrompt: "اربط حساب Google لتفعيل تذكيرات التقويم التلقائية للمواعيد.",
      googleConnected: "تقويم Google متصل",
      connectGoogle: "ربط Google",
      connectingGoogle: "جارٍ الربط…",
      syncSelectedGoogle: "مزامنة الموعد مع Google",
      syncingGoogle: "جارٍ المزامنة…",
      googleConnectError: "تعذّر ربط حساب Google حاليًا (تأكد من إعداد بيانات Google OAuth).",
      googleSyncError: "تعذّر مزامنة الموعد مع تقويم Google.",
      prevMonth: "الشهر السابق",
      nextMonth: "الشهر التالي",
      visitCount: "{count} مواعيد",
      showMore: (count: number) => `+${count} إضافية`,
    };
  }
  return {
    today: "Today",
    previous: "Previous",
    next: "Next",
    week: "Week",
    work_week: "Work week",
    day: "Day",
    month: "Month",
    agenda: "Agenda",
    date: "Date",
    time: "Time",
    event: "Appointment",
    allDay: "All day",
    noEventsInRange: "No appointments in this range.",
    dayColumnHeader: "Day",
    noVisitsDay: "No visits",
    medicalAlert: "Medical Alert",
    confirmedByPatient: "Confirmed by Patient",
    syncedShort: "Google ✓",
    miniCalLabel: "Mini calendar",
    legendLabel: "Status legend",
    googleConnectPrompt: "Sign in or link Google Calendar to enable automatic visit reminders.",
    googleConnected: "Google Calendar Connected",
    connectGoogle: "Connect Google",
    connectingGoogle: "Connecting…",
    syncSelectedGoogle: "Sync selected to Google",
    syncingGoogle: "Syncing…",
    googleConnectError: "Could not start Google Calendar linking (check Google OAuth configuration).",
    googleSyncError: "Could not sync appointment to Google Calendar.",
    prevMonth: "Previous month",
    nextMonth: "Next month",
    visitCount: "{count} visits",
    showMore: (count: number) => `+${count} more`,
  };
}

export type CalendarCopy = ReturnType<typeof getCalendarCopy>;

export function buildCalendarMessages(copy: CalendarCopy): Messages<ClinicCalendarEvent> {
  return {
    today: copy.today,
    previous: copy.previous,
    next: copy.next,
    week: copy.week,
    work_week: copy.work_week,
    day: copy.day,
    month: copy.month,
    agenda: copy.agenda,
    date: copy.date,
    time: copy.time,
    event: copy.event,
    allDay: copy.allDay,
    noEventsInRange: copy.noEventsInRange,
    showMore: copy.showMore,
  };
}

export function buildCalendarFormats(locale: Locale): Formats {
  const tag = intlLocaleTag(locale);
  const monthFmt = new Intl.DateTimeFormat(tag, { month: "long", year: "numeric" });
  const weekdayFmt = new Intl.DateTimeFormat(tag, { weekday: "short" });
  const dayNumFmt = new Intl.DateTimeFormat(tag, { day: "numeric" });
  const dayHeaderFmt = new Intl.DateTimeFormat(tag, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  const rangeFmt = new Intl.DateTimeFormat(tag, { month: "short", day: "numeric" });
  const timeFmt = new Intl.DateTimeFormat(tag, { hour: "numeric", minute: "2-digit" });

  return {
    monthHeaderFormat: (d: Date) => monthFmt.format(d),
    weekdayFormat: (d: Date) => weekdayFmt.format(d),
    dateFormat: (d: Date) => dayNumFmt.format(d),
    dayHeaderFormat: (d: Date) => dayHeaderFmt.format(d),
    dayRangeHeaderFormat: ({ start, end }: { start: Date; end: Date }) =>
      `${rangeFmt.format(start)} – ${rangeFmt.format(end)}`,
    agendaHeaderFormat: ({ start, end }: { start: Date; end: Date }) =>
      `${rangeFmt.format(start)} – ${rangeFmt.format(end)}`,
    agendaDateFormat: (d: Date) => dayHeaderFmt.format(d),
    agendaTimeFormat: (d: Date) => timeFmt.format(d),
    agendaTimeRangeFormat: ({ start, end }: { start: Date; end: Date }) =>
      `${timeFmt.format(start)} – ${timeFmt.format(end)}`,
    timeGutterFormat: (d: Date) => timeFmt.format(d),
  };
}
