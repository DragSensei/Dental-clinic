import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { findNextActivePatientAppointment } from "../../src/lib/clinic-view-filters.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../..");

function makeAppointment(overrides = {}) {
  return {
    id: "apt-1",
    patientName: "Mariam Ahmed",
    phone: "+20 10 0000 0000",
    email: "mariam.a@example.com",
    serviceId: "consultation",
    doctorId: "doc-omar",
    date: "2026-11-25",
    time: "10:00",
    reasonCategory: "checkup",
    status: "confirmed",
    attendanceConfirmed: false,
    calendarSynced: false,
    ...overrides,
  };
}

test("findNextActivePatientAppointment returns earliest active consultation across confirmed/checked_in/in_progress", () => {
  const result = findNextActivePatientAppointment(
    [
      makeAppointment({ id: "later", date: "2026-11-28", time: "14:00", status: "confirmed" }),
      makeAppointment({ id: "cancelled", date: "2026-11-21", time: "09:00", status: "cancelled" }),
      makeAppointment({ id: "completed", date: "2026-11-22", time: "09:00", status: "completed" }),
      makeAppointment({ id: "no-show", date: "2026-11-23", time: "09:00", status: "no_show" }),
      makeAppointment({ id: "other", date: "2026-11-20", time: "08:00", email: "other@example.com" }),
      makeAppointment({ id: "active-in-progress", date: "2026-11-24", time: "11:00", status: "in_progress" }),
    ],
    "  MARIAM.A@example.com "
  );

  assert.equal(result?.id, "active-in-progress");

  const checkedIn = findNextActivePatientAppointment(
    [makeAppointment({ id: "checked", date: "2026-11-24", time: "09:30", status: "checked_in" })],
    "mariam.a@example.com"
  );
  assert.equal(checkedIn?.id, "checked");
});

test("findNextActivePatientAppointment returns null for empty email or when only terminal appointments exist", () => {
  assert.equal(
    findNextActivePatientAppointment([makeAppointment({ status: "confirmed" })], "   "),
    null
  );
  assert.equal(
    findNextActivePatientAppointment(
      [
        makeAppointment({ id: "a1", status: "cancelled" }),
        makeAppointment({ id: "a2", status: "completed" }),
        makeAppointment({ id: "a3", status: "no_show" }),
      ],
      "mariam.a@example.com"
    ),
    null
  );
});

test("patient dashboard feature modules derive booked consultation state via findNextActivePatientAppointment", () => {
  const files = [
    "src/features/patient/patient-overview.tsx",
    "src/features/patient/patient-appointments.tsx",
    "src/features/patient/patient-treatment-plan.tsx",
    "src/features/patient/patient-care-billing.tsx",
  ];

  for (const rel of files) {
    const content = fs.readFileSync(path.join(rootDir, rel), "utf8");
    assert.match(
      content,
      /findNextActivePatientAppointment/,
      `${rel} must use findNextActivePatientAppointment`
    );
  }
});

test("dashboard views never use container max-w-3xl..7xl caps or capped Panels/Cards that cause right-side whitespace", () => {
  const dashboardDirs = [
    "src/features/admin",
    "src/features/doctor",
    "src/features/receptionist",
    "src/features/patient",
  ];
  const checkedFiles = ["src/components/shared/appointment-history-view.tsx"];

  for (const dir of dashboardDirs) {
    const absDir = path.join(rootDir, dir);
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".tsx")) continue;
      if (entry.name === "admin-demo-gate.tsx") continue;
      checkedFiles.push(path.join(dir, entry.name));
    }
  }

  const forbiddenMaxWidth = /\bmax-w-(?:3xl|4xl|5xl|6xl|7xl|screen-xl|screen-2xl)\b/;
  const forbiddenContainerMaxWidth =
    /<(?:Panel|Card|Skeleton)\b[^>]*className=["'`][^"'`]*\bmax-w-(?:lg|xl|2xl|3xl|4xl|5xl|6xl|7xl)\b/;
  for (const rel of checkedFiles) {
    const content = fs.readFileSync(path.join(rootDir, rel), "utf8");
    assert.doesNotMatch(
      content,
      forbiddenMaxWidth,
      `${rel} must use w-full instead of ${forbiddenMaxWidth} container caps`
    );
    assert.doesNotMatch(
      content,
      forbiddenContainerMaxWidth,
      `${rel} must not cap Panel/Card/Skeleton containers with max-w-{lg..7xl}`
    );
  }
});

test("TabsList allows auto-height growth so min-h-11 TabsTriggers never overflow the pill container", () => {
  const tabsContent = fs.readFileSync(path.join(rootDir, "src/components/ui/tabs.tsx"), "utf8");
  assert.doesNotMatch(
    tabsContent,
    /group-data-\[orientation=horizontal\]\/tabs:h-8\b/,
    "TabsList must not hard-cap horizontal height to h-8"
  );
  assert.match(
    tabsContent,
    /group-data-\[orientation=horizontal\]\/tabs:min-h-8/,
    "TabsList must use min-h-8 with h-auto on horizontal orientation"
  );
});

