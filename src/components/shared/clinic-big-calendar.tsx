"use client";

import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Navigate,
  type NavigateAction,
  type ToolbarProps,
  type View,
} from "react-big-calendar";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import ShadcnBigCalendar from "@/components/shadcn-big-calendar/shadcn-big-calendar";
import { Button } from "@/components/ui/button";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { useI18n } from "@/i18n/locale-provider";
import { getEffectiveAppointmentStatus } from "@/lib/appointment-transitions";
import { cn } from "@/lib/utils";
import { MiniCalendarContext, TransposedConfigContext } from "./clinic-big-calendar/calendar-contexts";
import {
  buildCalendarFormats,
  buildCalendarMessages,
  calendarLocalizer,
  getCalendarCopy,
} from "./clinic-big-calendar/calendar-copy";
import { CalendarFiltersBar } from "./clinic-big-calendar/calendar-filters-bar";
import {
  AgendaEventRow,
  CustomDateHeader,
  MonthOrAgendaEvent,
} from "./clinic-big-calendar/calendar-event-renderers";
import { CalendarGoogleSyncBar } from "./clinic-big-calendar/calendar-google-sync-bar";
import {
  connectGoogleCalendar,
  fetchGoogleCalendarStatus,
  syncAppointmentToGoogle,
} from "./clinic-big-calendar/calendar-google-sync";
import { useHydrationSafeNow, useIsMobileViewport } from "./clinic-big-calendar/calendar-hooks";
import {
  buildAccountFilterOptions,
  buildWallClockInterval,
  DEFAULT_HOURS_END,
  DEFAULT_HOURS_START,
  filterCalendarAppointments,
  getActiveCalendarAppointments,
  intlLocaleTag,
  parseLocalIsoDate,
  SERVER_ANCHOR_DATE,
  toLocalIsoDate,
} from "./clinic-big-calendar/calendar-math";
import {
  getAppointmentCardClasses,
  getAppointmentStatusBadgeClass,
  getAppointmentStatusDotClass,
} from "./clinic-big-calendar/calendar-styles";
import {
  CALENDAR_VIEWS_ORDER,
  type CalendarGoogleStatus,
  type ClinicAlertSummary,
  type ClinicBigCalendarProps,
  type ClinicCalendarEvent,
  type MiniCalendarConfigValue,
  type TransposedConfigValue,
} from "./clinic-big-calendar/calendar-types";
import { MiniCalendarPanel } from "./clinic-big-calendar/mini-calendar-panel";
import { MobileMonthView } from "./clinic-big-calendar/mobile-month-view";
import { TransposedDayView, TransposedWeekView } from "./clinic-big-calendar/transposed-schedule-grid";

export { useHydrationSafeNow };
export type { ClinicAlertSummary, CalendarGoogleStatus, ClinicBigCalendarProps };
export { toLocalIsoDate, parseLocalIsoDate };
export {
  getAppointmentStatusBadgeClass,
  getAppointmentCardClasses,
  getAppointmentStatusDotClass,
};
export { fetchGoogleCalendarStatus, connectGoogleCalendar, syncAppointmentToGoogle };
export { TransposedWeekView, TransposedDayView };

function CalendarToolbar(props: ToolbarProps<ClinicCalendarEvent>) {
  const ctx = useContext(TransposedConfigContext);
  const miniCal = useContext(MiniCalendarContext);
  const messages = props.localizer.messages;
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const isMiniCalOpen = Boolean(miniCal?.open);
  const onCloseMiniCal = miniCal?.onClose;

  useEffect(() => {
    if (!isMiniCalOpen || !onCloseMiniCal) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onCloseMiniCal();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseMiniCal();
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMiniCalOpen, onCloseMiniCal]);

  return (
    <div className="relative z-30 rounded-t-2xl border-b border-border bg-card">
      <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => props.onNavigate(Navigate.TODAY)}
            className="min-h-11 rounded-xl px-3.5 font-medium"
          >
            {messages.today}
          </Button>

          <div className="inline-flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={String(messages.previous ?? "Previous")}
              onClick={() => props.onNavigate(Navigate.PREVIOUS)}
              className="min-h-11 min-w-11 rounded-xl"
            >
              <ChevronLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={String(messages.next ?? "Next")}
              onClick={() => props.onNavigate(Navigate.NEXT)}
              className="min-h-11 min-w-11 rounded-xl"
            >
              <ChevronRight aria-hidden="true" className="size-4 rtl:rotate-180" />
            </Button>
          </div>

          {ctx?.showMiniCalendarButton ? (
            <div ref={popoverRef} className="relative inline-flex">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-expanded={ctx.miniCalOpen}
                aria-haspopup="dialog"
                onClick={ctx.onToggleMiniCalendar}
                className="ms-1 min-h-11 gap-2 rounded-xl px-3.5 text-sm font-semibold tracking-tight text-foreground sm:text-base"
              >
                <CalendarDays aria-hidden="true" className="size-4 text-primary" />
                <span>{props.label}</span>
                <span className="sr-only"> — {ctx.toggleMiniCalendarLabel}</span>
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "size-4 text-muted-foreground transition-transform duration-200",
                    ctx.miniCalOpen && "rotate-180"
                  )}
                />
              </Button>

              <AnimatePresence initial={false}>
                {miniCal?.open && (
                  <motion.div
                    key="mini-calendar-popover"
                    role="dialog"
                    aria-label={ctx.toggleMiniCalendarLabel}
                    data-slot="mini-calendar-popover"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    className="absolute start-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2.5rem)]"
                  >
                    <MiniCalendarPanel
                      currentDate={miniCal.currentDate}
                      todayIso={miniCal.todayIso}
                      mounted={miniCal.mounted}
                      locale={miniCal.locale}
                      appointmentDates={miniCal.appointmentDates}
                      onSelectDate={miniCal.onSelectDate}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <h2 className="ms-1 text-base font-semibold tracking-tight text-foreground sm:text-lg">
              {props.label}
            </h2>
          )}
        </div>

        <div
          role="group"
          aria-label={ctx?.dayColumnHeader ?? "Calendar views"}
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-muted/50 p-1"
        >
          {CALENDAR_VIEWS_ORDER.map((viewKey) => {
            const isActive = props.view === viewKey;
            const label = ctx?.viewLabels[viewKey] ?? String(messages[viewKey] ?? viewKey);
            return (
              <Button
                key={viewKey}
                type="button"
                variant={isActive ? "default" : "ghost"}
                size="sm"
                onClick={() => props.onView(viewKey)}
                aria-pressed={isActive}
                className={cn(
                  "min-h-11 rounded-lg px-3 text-xs font-semibold sm:text-sm",
                  isActive ? "shadow-xs" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ClinicBigCalendar({
  appointments,
  services,
  doctors,
  alertsByEmail,
  selectedAppointmentId = null,
  onSelectAppointment,
  onAppointmentSynced,
  showDoctor = false,
  showPhone = false,
  primaryLabel = "patient",
  showMiniCalendar = true,
  showFilters = true,
  showAccountPhoneFilters = false,
  showGoogleSyncBar = true,
  initialView = "week",
  initialDate,
  workingHoursStartHour = DEFAULT_HOURS_START,
  workingHoursEndHour = DEFAULT_HOURS_END,
  callbackURL,
  title,
  subtitle,
  className,
}: ClinicBigCalendarProps) {
  const { locale, dir, t, formatTime } = useI18n();
  const { mounted, now } = useHydrationSafeNow();
  const isMobile = useIsMobileViewport();
  const copy = useMemo(() => getCalendarCopy(locale), [locale]);

  const anchorDate = useMemo(
    () => (initialDate ? parseLocalIsoDate(initialDate) : SERVER_ANCHOR_DATE),
    [initialDate]
  );

  const [view, setView] = useState<View>(initialView);
  const [userSelectedDate, setUserSelectedDate] = useState<Date | null>(null);
  const [miniCalOpen, setMiniCalOpen] = useState(false);
  const [accountFilter, setAccountFilter] = useState("all");
  const [phoneFilter, setPhoneFilter] = useState("");
  const [doctorFilter, setDoctorFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [googleStatus, setGoogleStatus] = useState<CalendarGoogleStatus>(
    showGoogleSyncBar ? "loading" : "disconnected"
  );
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [googleError, setGoogleError] = useState("");

  useEffect(() => {
    if (!showGoogleSyncBar) return;
    let active = true;
    fetchGoogleCalendarStatus()
      .then((connected) => {
        if (active) setGoogleStatus(connected ? "connected" : "disconnected");
      })
      .catch(() => {
        if (active) setGoogleStatus("error");
      });
    return () => {
      active = false;
    };
  }, [showGoogleSyncBar]);

  const effectiveToday = mounted ? now : anchorDate;
  const todayIso = toLocalIsoDate(effectiveToday);
  const currentDate = userSelectedDate ?? (mounted && !initialDate ? effectiveToday : anchorDate);
  const nowMinutesOfDay = mounted ? now.getHours() * 60 + now.getMinutes() : null;

  const serviceMap = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);
  const doctorMap = useMemo(() => new Map(doctors.map((d) => [d.id, d])), [doctors]);

  // Cancelled appointments are never displayed on active calendars across all 4 dashboards.
  const activeCalendarSource = useMemo(
    () => getActiveCalendarAppointments(appointments),
    [appointments]
  );

  const accountOptions = useMemo(
    () => buildAccountFilterOptions(activeCalendarSource, t.calendarFilters.allAccounts),
    [activeCalendarSource, t.calendarFilters.allAccounts]
  );

  const doctorOptions = useMemo(
    () => [
      { value: "all", label: t.calendarFilters.allDoctors },
      ...doctors.map((doc) => ({
        value: doc.id,
        label: localizedDoctor(doc, locale).name,
      })),
    ],
    [doctors, locale, t.calendarFilters.allDoctors]
  );

  const categoryOptions = useMemo(
    () => [
      { value: "all", label: t.calendarFilters.allActive },
      { value: "checkup", label: t.calendarFilters.onlyCheckups },
      { value: "confirmed", label: t.status.confirmed },
      { value: "checked_in", label: t.status.checked_in },
      { value: "in_progress", label: t.status.in_progress },
      { value: "completed", label: t.calendarFilters.doneCompleted },
      { value: "no_show", label: t.status.no_show },
    ],
    [t.calendarFilters, t.status]
  );

  const filteredAppointments = useMemo(
    () =>
      filterCalendarAppointments(activeCalendarSource, {
        showAccountPhoneFilters,
        accountFilter,
        phoneFilter,
        showDoctor,
        doctorCount: doctors.length,
        doctorFilter,
        categoryFilter,
        searchQuery,
        getServiceTitle: (serviceId) => {
          const srv = serviceMap.get(serviceId);
          return srv ? localizedService(srv, locale).title : serviceId;
        },
        getDoctorName: (doctorId) => {
          const doc = doctorMap.get(doctorId);
          return doc ? localizedDoctor(doc, locale).name : doctorId;
        },
      }),
    [
      activeCalendarSource,
      showAccountPhoneFilters,
      accountFilter,
      phoneFilter,
      showDoctor,
      doctors.length,
      doctorFilter,
      categoryFilter,
      searchQuery,
      serviceMap,
      doctorMap,
      locale,
    ]
  );

  const hasActiveFilters =
    accountFilter !== "all" ||
    Boolean(phoneFilter.trim()) ||
    doctorFilter !== "all" ||
    categoryFilter !== "all" ||
    Boolean(searchQuery.trim());

  const clearFilters = () => {
    setAccountFilter("all");
    setPhoneFilter("");
    setDoctorFilter("all");
    setCategoryFilter("all");
    setSearchQuery("");
  };

  const calendarEvents: ClinicCalendarEvent[] = useMemo(() => {
    return filteredAppointments.map((appt) => {
      const srv = serviceMap.get(appt.serviceId);
      const doc = doctorMap.get(appt.doctorId);
      const serviceTitle = srv ? localizedService(srv, locale).title : appt.serviceId;
      const doctorName = doc ? localizedDoctor(doc, locale).name : appt.doctorId;
      const durationMinutes = srv?.durationMinutes ?? 45;
      const { start, end } = buildWallClockInterval(appt.date, appt.time, durationMinutes);
      const alert = alertsByEmail?.[appt.email.toLowerCase()];
      const effectiveStatus = mounted
        ? getEffectiveAppointmentStatus(appt, now.getTime(), durationMinutes)
        : appt.status;
      const statusLabel = t.status[effectiveStatus] ?? effectiveStatus;
      const formattedTime = formatTime(appt.time);
      const isCheckup = appt.reasonCategory === "checkup";

      const primaryTitle = primaryLabel === "service" ? serviceTitle : appt.patientName;

      return {
        id: appt.id,
        title:
          primaryLabel === "service"
            ? `${serviceTitle} · ${doctorName}`
            : `${appt.patientName} · ${serviceTitle}`,
        start,
        end,
        resource: {
          appointment: appt,
          primaryTitle,
          primaryLabel,
          serviceTitle,
          doctorName,
          durationMinutes,
          isCheckup,
          checkupLabel: t.checkups.badge,
          alert,
          showDoctor,
          showPhone,
          isSelected: selectedAppointmentId === appt.id,
          statusLabel,
          formattedTime,
          medicalAlertLabel: copy.medicalAlert,
          confirmedLabel: copy.confirmedByPatient,
          syncedLabel: copy.syncedShort,
        },
      };
    });
  }, [
    filteredAppointments,
    serviceMap,
    doctorMap,
    locale,
    alertsByEmail,
    t.status,
    t.checkups.badge,
    mounted,
    now,
    formatTime,
    primaryLabel,
    showDoctor,
    showPhone,
    selectedAppointmentId,
    copy,
  ]);

  const appointmentDates = useMemo(
    () => new Set(filteredAppointments.map((a) => a.date)),
    [filteredAppointments]
  );

  const selectedAppointment = useMemo(
    () =>
      selectedAppointmentId
        ? filteredAppointments.find((a) => a.id === selectedAppointmentId) ?? null
        : null,
    [filteredAppointments, selectedAppointmentId]
  );

  const handleNavigate = useCallback(
    (nextDate: Date, _view: View, action: NavigateAction) => {
      if (action === Navigate.TODAY) {
        setUserSelectedDate(new Date());
      } else {
        setUserSelectedDate(nextDate);
      }
    },
    []
  );

  const handleRequestViewChange = useCallback((nextView: View, nextDate?: Date) => {
    if (nextDate) setUserSelectedDate(nextDate);
    setView(nextView);
  }, []);

  const handleConnectGoogle = async () => {
    setGoogleError("");
    setConnectingGoogle(true);
    const targetUrl =
      callbackURL ||
      (typeof window !== "undefined" ? window.location.pathname : "/");
    const result = await connectGoogleCalendar(targetUrl);
    if (!result.ok) {
      setGoogleError(copy.googleConnectError);
    }
    setConnectingGoogle(false);
  };

  const handleSyncSelected = async () => {
    if (!selectedAppointment) return;
    setGoogleError("");
    setSyncingId(selectedAppointment.id);
    try {
      const srv = serviceMap.get(selectedAppointment.serviceId);
      const doc = doctorMap.get(selectedAppointment.doctorId);
      const result = await syncAppointmentToGoogle({
        appointmentId: selectedAppointment.id,
        date: selectedAppointment.date,
        time: selectedAppointment.time,
        durationMinutes: srv?.durationMinutes ?? 45,
        doctorName: doc?.name,
      });
      onAppointmentSynced?.(selectedAppointment.id, result.eventId);
      if (!result.synced && result.templateUrl) {
        window.open(result.templateUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      setGoogleError(copy.googleSyncError);
    } finally {
      setSyncingId(null);
    }
  };

  const calendarMessages = useMemo(() => buildCalendarMessages(copy), [copy]);
  const calendarFormats = useMemo(() => buildCalendarFormats(locale), [locale]);

  const transposedConfig: TransposedConfigValue = useMemo(
    () => ({
      locale,
      dir,
      startHour: workingHoursStartHour,
      endHour: workingHoursEndHour,
      todayIso,
      mounted,
      nowMinutesOfDay,
      selectedAppointmentId,
      viewLabels: {
        week: copy.week,
        work_week: copy.work_week,
        day: copy.day,
        month: copy.month,
        agenda: copy.agenda,
      },
      dayColumnHeader: copy.dayColumnHeader,
      noVisitsDay: copy.noVisitsDay,
      medicalAlertLabel: copy.medicalAlert,
      showMiniCalendarButton: showMiniCalendar,
      miniCalOpen,
      toggleMiniCalendarLabel: t.calendarFilters.toggleMiniCalendar,
      onToggleMiniCalendar: () => setMiniCalOpen((prev) => !prev),
      onSelectAppointment,
      onRequestViewChange: handleRequestViewChange,
    }),
    [
      locale,
      dir,
      workingHoursStartHour,
      workingHoursEndHour,
      todayIso,
      mounted,
      nowMinutesOfDay,
      selectedAppointmentId,
      copy,
      showMiniCalendar,
      miniCalOpen,
      t.calendarFilters.toggleMiniCalendar,
      onSelectAppointment,
      handleRequestViewChange,
    ]
  );

  const miniCalConfig: MiniCalendarConfigValue = useMemo(
    () => ({
      open: miniCalOpen,
      currentDate,
      todayIso,
      mounted,
      locale,
      appointmentDates,
      onSelectDate: (d) => {
        setUserSelectedDate(d);
        setMiniCalOpen(false);
      },
      onClose: () => setMiniCalOpen(false),
    }),
    [miniCalOpen, currentDate, todayIso, mounted, locale, appointmentDates]
  );

  const calendarViews = useMemo(
    () => ({
      week: TransposedWeekView,
      day: TransposedDayView,
      month: true,
      agenda: true,
    }),
    []
  );

  const calendarComponents = useMemo(
    () => ({
      toolbar: CalendarToolbar,
      event: MonthOrAgendaEvent,
      month: { dateHeader: CustomDateHeader },
      agenda: { event: AgendaEventRow },
    }),
    []
  );

  const eventPropGetter = useCallback(
    (event: ClinicCalendarEvent) => {
      const appt = event.resource.appointment;
      return {
        className: cn(
          "border text-foreground",
          getAppointmentCardClasses(
            appt.status,
            selectedAppointmentId === appt.id,
            event.resource.isCheckup
          )
        ),
        style: {
          backgroundColor: "var(--secondary)",
          color: "var(--foreground)",
          borderColor: "var(--border)",
        },
      };
    },
    [selectedAppointmentId]
  );

  return (
    <TransposedConfigContext.Provider value={transposedConfig}>
      <MiniCalendarContext.Provider value={miniCalConfig}>
        <section className={cn("min-w-0 space-y-4", className)}>
          {(title || subtitle) && (
            <div className="flex flex-col gap-1">
              {title && (
                <h2 className="text-xl font-semibold tracking-tight text-foreground">{title}</h2>
              )}
              {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
            </div>
          )}

          {showGoogleSyncBar && (
            <CalendarGoogleSyncBar
              copy={copy}
              googleStatus={googleStatus}
              selectedAppointment={selectedAppointment}
              syncingId={syncingId}
              connectingGoogle={connectingGoogle}
              onSyncSelected={handleSyncSelected}
              onConnectGoogle={handleConnectGoogle}
            />
          )}

          {showFilters && (
            <CalendarFiltersBar
              showAccountPhoneFilters={showAccountPhoneFilters}
              showDoctor={showDoctor}
              doctorsCount={doctors.length}
              accountOptions={accountOptions}
              accountFilter={accountFilter}
              onAccountFilterChange={setAccountFilter}
              phoneFilter={phoneFilter}
              onPhoneFilterChange={setPhoneFilter}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              doctorOptions={doctorOptions}
              doctorFilter={doctorFilter}
              onDoctorFilterChange={setDoctorFilter}
              categoryOptions={categoryOptions}
              categoryFilter={categoryFilter}
              onCategoryFilterChange={setCategoryFilter}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={clearFilters}
              labels={{
                accountLabel: t.calendarFilters.accountLabel,
                accountPlaceholder: t.calendarFilters.accountPlaceholder,
                phoneLabel: t.calendarFilters.phoneLabel,
                phonePlaceholder: t.calendarFilters.phonePlaceholder,
                searchLabel: t.admin.appointments.search,
                searchPlaceholder: t.calendarFilters.searchPlaceholder,
                doctorLabel: t.calendarFilters.doctorLabel,
                allDoctors: t.calendarFilters.allDoctors,
                categoryLabel: t.calendarFilters.categoryLabel,
                allActive: t.calendarFilters.allActive,
                clearFilters: t.calendarFilters.clearFilters,
              }}
            />
          )}

          {googleError && (
            <AlertErrorWithEverything
              description={googleError}
              onDismiss={() => setGoogleError("")}
              dismissLabel={t.doctor.schedule.dismiss}
            />
          )}

          <div className="min-w-0 w-full rounded-2xl border border-border bg-card shadow-xs">
            {isMobile && view === "month" ? (
              <>
                <CalendarToolbar
                  {...({
                    label: new Intl.DateTimeFormat(intlLocaleTag(locale), {
                      month: "long",
                      year: "numeric",
                    }).format(currentDate),
                    view: "month",
                    views: calendarViews,
                    localizer: { messages: calendarMessages },
                    onView: setView,
                    onNavigate: (action: NavigateAction) => {
                      if (action === Navigate.TODAY) return setUserSelectedDate(new Date());
                      const next = new Date(currentDate);
                      next.setDate(1);
                      next.setMonth(next.getMonth() + (action === Navigate.NEXT ? 1 : -1));
                      setUserSelectedDate(next);
                    },
                  } as unknown as ToolbarProps<ClinicCalendarEvent>)}
                />
                <MobileMonthView
                  events={calendarEvents}
                  currentDate={currentDate}
                  todayIso={todayIso}
                  locale={locale}
                  onSelectDate={setUserSelectedDate}
                  onSelectAppointment={onSelectAppointment}
                  selectedAppointmentId={selectedAppointmentId}
                />
              </>
            ) : (
              <ShadcnBigCalendar<ClinicCalendarEvent>
                localizer={calendarLocalizer}
                events={calendarEvents}
                view={view}
                onView={setView}
                date={currentDate}
                onNavigate={handleNavigate}
                getNow={() => effectiveToday}
                culture={locale === "ar" ? "ar" : "en"}
                rtl={dir === "rtl"}
                views={calendarViews}
                messages={calendarMessages}
                formats={calendarFormats}
                popup
                onSelectEvent={(event) => onSelectAppointment?.(event.resource.appointment)}
                onDrillDown={(drillDate) => {
                  setUserSelectedDate(drillDate);
                  setView("day");
                }}
                eventPropGetter={eventPropGetter}
                components={calendarComponents}
                className={cn(
                  "w-full bg-card text-foreground",
                  view === "month" &&
                    "[&_.rbc-month-view]:min-h-[560px] [&_.rbc-month-view]:overflow-x-auto [&_.rbc-month-header]:min-w-[680px] [&_.rbc-month-row]:min-w-[680px] [&_.rbc-month-row]:min-h-[112px]",
                  view === "agenda" &&
                    "[&_.rbc-agenda-view]:min-h-[300px] [&_.rbc-agenda-view]:overflow-x-auto [&_.rbc-agenda-table]:min-w-[520px]"
                )}
              />
            )}
          </div>
        </section>
      </MiniCalendarContext.Provider>
    </TransposedConfigContext.Provider>
  );
}

export default ClinicBigCalendar;
