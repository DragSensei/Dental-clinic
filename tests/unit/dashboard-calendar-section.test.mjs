import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function readSrc(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("DashboardCalendarSection unified layout, smooth scroll & patient booking regressions", () => {
  it("defines selected-appointment scroll anchor and reduced-motion smooth scroll in DashboardCalendarSection", () => {
    const sharedSource = readSrc("src/components/shared/dashboard-calendar-section.tsx");

    assert.match(sharedSource, /id="selected-appointment"/);
    assert.match(sharedSource, /data-slot="selected-appointment-section"/);
    assert.match(sharedSource, /scroll-mt-20/);
    assert.match(sharedSource, /scrollIntoView\(/);
    assert.match(sharedSource, /prefers-reduced-motion:\s*reduce/);
  });

  it("unifies all 4 dashboards onto DashboardCalendarSection without legacy split grids", () => {
    const dashboardFiles = [
      "src/features/admin/admin-calendar.tsx",
      "src/features/doctor/doctor-schedule.tsx",
      "src/features/receptionist/receptionist-schedule.tsx",
      "src/features/patient/patient-appointments.tsx",
    ];

    for (const relPath of dashboardFiles) {
      const source = readSrc(relPath);
      assert.match(
        source,
        /DashboardCalendarSection/,
        `${relPath} must import DashboardCalendarSection`
      );
      assert.match(
        source,
        /<DashboardCalendarSection\b/,
        `${relPath} must render <DashboardCalendarSection`
      );
      assert.ok(
        !source.includes("2xl:grid-cols-[minmax(0,1fr)_360px]"),
        `${relPath} must not retain the legacy side-by-side split layout`
      );
    }
  });

  it("never hardcodes /images/demo/doctor.jpg in Patient dashboard avatars", () => {
    for (const relPath of [
      "src/features/patient/patient-overview.tsx",
      "src/features/patient/patient-appointments.tsx",
    ]) {
      const source = readSrc(relPath);
      assert.ok(
        !source.includes("/images/demo/doctor.jpg"),
        `${relPath} must resolve doctor avatar dynamically via localizedDoctor rather than hardcoding doctor.jpg`
      );
      assert.match(source, /<AvatarImage\b/);
    }
  });

  it("owns the 6s countdown booking alert in PatientOverview and redirects registered patients there on booking", () => {
    const overviewSource = readSrc("src/features/patient/patient-overview.tsx");
    assert.match(overviewSource, /BOOKING_TOAST_DURATION_MS\s*=\s*6000/);
    assert.match(overviewSource, /scaleX:\s*0/);
    assert.match(overviewSource, /searchParams\.get\("booked"\)/);
    assert.match(overviewSource, /t\.patient\.booking\.bookedToastTitle/);

    const apptsSource = readSrc("src/features/patient/patient-appointments.tsx");
    assert.ok(
      !apptsSource.includes("BOOKING_TOAST_DURATION_MS"),
      "patient-appointments.tsx should no longer host the 6s booking countdown alert"
    );
    assert.match(apptsSource, /router\.push\(`\/patient\/overview\?\$\{params\.toString\(\)\}`\)/);

    const bookingFlowSource = readSrc("src/features/booking-flow/booking-flow.tsx");
    assert.match(bookingFlowSource, /isLoggedIn && role === "patient"/);
    assert.match(bookingFlowSource, /router\.push\(`\/patient\/overview\?\$\{params\.toString\(\)\}`\)/);
  });

  it("renders the mini-calendar in ClinicBigCalendar as a portaled floating popup that cannot clip inside overflow-hidden containers", () => {
    const bigCalSource = readSrc("src/components/shared/clinic-big-calendar.tsx");
    const bigCalCss = readSrc("src/components/shadcn-big-calendar/shadcn-big-calendar.css");
    assert.match(bigCalSource, /data-slot="mini-calendar-popover"/);
    assert.match(bigCalSource, /Popover\.Portal/);
    assert.match(bigCalSource, /Popover\.Positioner/);
    assert.doesNotMatch(bigCalCss, /\.rbc-calendar\s*\{[^}]*overflow:\s*hidden/);
    assert.ok(
      !bigCalSource.includes("mini-calendar-slidedown"),
      "ClinicBigCalendar must not render the mini-calendar as an in-flow slidedown that pushes the calendar grid down"
    );
  });

  it("shares portal layout and sign-out while each role guards its own content", () => {
    const shared = readSrc("src/components/shared/portal-shell.tsx");
    assert.match(shared, /setIsSigningOut\(true\)[\s\S]*?await signOut\(\)/);
    assert.match(shared, /router\.replace\("\/"\)/);
    assert.doesNotMatch(shared, /router\.refresh\(\)/);

    const shellFiles = [
      "src/features/admin/admin-layout-shell.tsx",
      "src/features/doctor/doctor-layout-shell.tsx",
      "src/features/receptionist/receptionist-layout-shell.tsx",
      "src/features/patient/patient-layout-shell.tsx",
    ];

    for (const relPath of shellFiles) {
      const source = readSrc(relPath);
      assert.match(
        source,
        /if\s*\(\s*isPending\s*\|\|\s*isSigningOut\s*\)/,
        `${relPath} must short-circuit before notFound() while isSigningOut is true`
      );
      assert.match(source, /usePortalShell\(signOut[,)]/);
      assert.match(source, /<PortalShell\b/);
      assert.match(source, /<PortalShellLoading\b/);
      assert.ok(
        !source.includes("router.refresh()"),
        `${relPath} must not call router.refresh() on a protected route after signOut()`
      );
    }

    const sidebarSource = readSrc("src/components/shared/dashboard-sidebar.tsx");
    assert.match(sidebarSource, /hover:bg-destructive\/15/);
    assert.match(sidebarSource, /hover:text-destructive/);
    assert.match(sidebarSource, /group-hover\/logout:translate-x-0\.5/);
  });
});


