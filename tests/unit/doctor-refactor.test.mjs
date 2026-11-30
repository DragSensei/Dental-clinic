import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { prisma } from "../../src/lib/prisma.ts";
import { apiJson, createTtlLoader } from "../../src/lib/client-api.ts";
import { ClinicError } from "../../src/lib/clinic-errors.ts";
import { getDoctorOverviewData } from "../../src/server/clinic-db/doctor.ts";
import { DoctorTreatmentPlanEditor } from "../../src/features/doctor/doctor-treatment-plan-editor.tsx";
import { LocaleProvider } from "../../src/i18n/locale-provider.tsx";

const ROOT = process.cwd();

describe("Phase 3 doctor vertical refactor", () => {
  it("retires legacy /api/doctor/patients/[email]/* routes and enforces canonical schemas across /api/doctor/*", () => {
    assert.equal(
      fs.existsSync(path.join(ROOT, "src/app/api/doctor/patients/[email]")),
      false,
      "Legacy [email] directory must be deleted"
    );

    for (const rel of [
      "src/app/api/doctor/patients/route.ts",
      "src/app/api/doctor/patients/care/route.ts",
      "src/app/api/doctor/patients/teeth/route.ts",
      "src/app/api/doctor/patients/treatment-plan/route.ts",
    ]) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      assert.equal(src.includes("patientIdQuerySchema"), true, `${rel} must use patientIdQuerySchema`);
      assert.equal(src.includes("getSearchParams"), true, `${rel} must use getSearchParams`);
      assert.equal(src.includes("rawPatientId"), false, `${rel} must not duplicate rawPatientId checks`);
    }

    const statusSrc = fs.readFileSync(
      path.join(ROOT, "src/app/api/doctor/appointments/[id]/status/route.ts"),
      "utf8"
    );
    assert.equal(statusSrc.includes("idParamSchema"), true);

    const overviewSrc = fs.readFileSync(
      path.join(ROOT, "src/app/api/doctor/overview/route.ts"),
      "utf8"
    );
    assert.equal(overviewSrc.includes("paginationQuerySchema"), true);
    assert.equal(overviewSrc.includes("getSearchParams"), true);
    assert.equal(overviewSrc.includes("nextCursor"), true);
  });

  it("getDoctorOverviewData uses bounded default window, desc ordering, cursor pagination, and shared helpers", async () => {
    const doctorDbSrc = fs.readFileSync(
      path.join(ROOT, "src/server/clinic-db/doctor.ts"),
      "utf8"
    );
    assert.equal(doctorDbSrc.includes("APPOINTMENT_WITH_RELATIONS_INCLUDE"), true);
    assert.equal(doctorDbSrc.includes("TREATMENT_PLAN_INCLUDE"), true);
    assert.equal(doctorDbSrc.includes("buildDateFilter"), true);
    assert.equal(doctorDbSrc.includes("enrichAppointmentsWithPatientMeta"), true);
    assert.match(doctorDbSrc, /getVisitCareSummariesPage\(\s*normalizedEmail\b/);
    const patientPortalSrc = fs.readFileSync(
      path.join(ROOT, "src/server/clinic-db/patient-portal.ts"),
      "utf8"
    );
    assert.match(patientPortalSrc, /visitCareSummary\.findMany\(\{\s*where:\s*\{\s*patientEmail,/);

    const origDoctorFindUnique = prisma.doctor.findUnique;
    const origApptFindMany = prisma.appointment.findMany;
    const origIntakeFindMany = prisma.patientIntakeForm.findMany;
    const origUserFindMany = prisma.user.findMany;

    const capturedQueries = [];
    try {
      prisma.doctor.findUnique = async () => ({
        id: "doc-1",
        name: "Dr. Layla",
        specialty: "Endodontics",
        bio: "Bio",
        status: "active",
        services: [{ serviceId: "srv-1" }],
        workingHours: [{ dayOfWeek: 0, isOff: false, startTime: "09:00", endTime: "16:45" }],
      });
      prisma.patientIntakeForm.findMany = async () => [];
      prisma.user.findMany = async () => [{ id: "user-1", email: "pat@example.com" }];
      prisma.appointment.findMany = async (args) => {
        capturedQueries.push(args);
        return [
          { id: "a-3", email: "pat@example.com", date: "2026-11-26", time: "10:00" },
          { id: "a-2", email: "pat@example.com", date: "2026-11-25", time: "10:00" },
          { id: "a-1", email: "pat@example.com", date: "2026-11-24", time: "10:00" },
        ];
      };

      const page1 = await getDoctorOverviewData("doc-1", { limit: 2 });
      assert.equal(capturedQueries.length, 1);
      assert.deepEqual(capturedQueries[0].orderBy, [
        { date: "desc" },
        { time: "desc" },
        { id: "desc" },
      ]);
      assert.equal(capturedQueries[0].take, 3);
      assert.ok(capturedQueries[0].where.date?.gte && capturedQueries[0].where.date?.lte);
      assert.equal(page1.appointments.length, 2);
      assert.equal(page1.nextCursor, "a-2");
      assert.equal(page1.patientIdsByEmail["pat@example.com"], "user-1");

      prisma.appointment.findMany = async (args) => {
        capturedQueries.push(args);
        return [{ id: "a-1", email: "pat@example.com", date: "2026-11-24", time: "10:00" }];
      };

      const page2 = await getDoctorOverviewData("doc-1", {
        fromDate: "2026-11-01",
        toDate: "2026-11-30",
        limit: 2,
        cursor: "a-2",
      });
      assert.deepEqual(capturedQueries[1].where.date, {
        gte: "2026-11-01",
        lte: "2026-11-30",
      });
      assert.deepEqual(capturedQueries[1].cursor, { id: "a-2" });
      assert.equal(capturedQueries[1].skip, 1);
      assert.equal(page2.appointments.length, 1);
      assert.equal(page2.nextCursor, null);
    } finally {
      prisma.doctor.findUnique = origDoctorFindUnique;
      prisma.appointment.findMany = origApptFindMany;
      prisma.patientIntakeForm.findMany = origIntakeFindMany;
      prisma.user.findMany = origUserFindMany;
    }
  });

  it("migrates doctor client loaders onto apiJson + createTtlLoader and standardizes chart/editor helpers", async () => {
    const prevFetch = globalThis.fetch;
    let overviewFetchCalls = 0;
    const loader = createTtlLoader(async () => {
      overviewFetchCalls += 1;
      return apiJson("/api/doctor/overview");
    }, 15_000);

    globalThis.fetch = async (url, init) => {
      if (url === "/api/doctor/overview") {
        return new Response(
          JSON.stringify({
            doctor: { id: "doc-1", name: "Dr. Layla", specialty: "General", bio: "", serviceIds: [] },
            workingHours: [],
            appointments: [],
            alertsByEmail: {},
            patientIdsByEmail: {},
          }),
          { status: 200 }
        );
      }
      if (url === "/api/doctor/appointments/appt-1/status" && init?.method === "PATCH") {
        return new Response(JSON.stringify({ error: "invalid_transition" }), { status: 409 });
      }
      return new Response("not found", { status: 404 });
    };

    try {
      const [first, second] = await Promise.all([loader.load(), loader.load()]);
      assert.equal(overviewFetchCalls, 1);
      assert.equal(first.doctor.id, "doc-1");
      assert.equal(second.doctor.id, "doc-1");

      await assert.rejects(
        () =>
          apiJson("/api/doctor/appointments/appt-1/status", {
            method: "PATCH",
            body: JSON.stringify({ nextStatus: "in_progress" }),
          }),
        (err) => err instanceof ClinicError && err.code === "invalid_transition"
      );
    } finally {
      loader.reset();
      globalThis.fetch = prevFetch;
    }

    const workingHoursSrc = fs.readFileSync(
      path.join(ROOT, "src/features/doctor/doctor-working-hours.tsx"),
      "utf8"
    );
    assert.equal(workingHoursSrc.includes("createTtlLoader"), true);
    assert.equal(workingHoursSrc.includes("apiJson"), true);
    assert.equal(workingHoursSrc.includes("formatCairoIsoDate"), true);
    assert.equal(workingHoursSrc.includes("export function getCairoIsoDate"), false);

    const chartSrc = fs.readFileSync(
      path.join(ROOT, "src/features/doctor/doctor-patient-chart.tsx"),
      "utf8"
    );
    assert.equal(chartSrc.includes("createTtlLoader"), true);
    assert.equal(chartSrc.includes("apiJson"), true);
    assert.equal(chartSrc.includes("filterClinicalAlertItems"), true);
    assert.equal(chartSrc.includes("BENIGN_ALERT_PATTERN"), false);
    assert.equal(chartSrc.includes("<Alert variant=\"destructive\">"), false);

    const careSrc = fs.readFileSync(
      path.join(ROOT, "src/features/doctor/doctor-care-section.tsx"),
      "utf8"
    );
    assert.equal(careSrc.includes("apiJson"), true);

    const editorSrc = fs.readFileSync(
      path.join(ROOT, "src/features/doctor/doctor-treatment-plan-editor.tsx"),
      "utf8"
    );
    assert.equal(editorSrc.includes("apiJson"), true);
    assert.equal(editorSrc.includes("<AlertErrorWithEverything"), true);
    assert.equal(editorSrc.includes("<Alert variant=\"destructive\">"), false);
    assert.equal(editorSrc.includes("<button"), false);

    const editorHtml = renderToStaticMarkup(
      React.createElement(
        LocaleProvider,
        null,
        React.createElement(DoctorTreatmentPlanEditor, {
          patientId: "pat-1",
          treatmentPlan: {
            id: "tp-1",
            patientEmail: "pat@example.com",
            doctorId: "doc-1",
            status: "proposed",
            teeth: [],
            phases: [
              {
                id: "ph-1",
                order: 1,
                priority: "urgent",
                title: "Root Canal",
                description: "Canal therapy",
                toothNumber: 36,
                serviceId: "srv-1",
                durationMinutes: 45,
                totalFeeEgp: 3000,
                outOfPocketEgp: 3000,
              },
            ],
          },
          services: [
            {
              id: "srv-1",
              title: "Root Canal",
              description: "Endo",
              durationMinutes: 45,
              category: "Endodontics",
              image: "/img.png",
            },
          ],
          teeth: [],
          toothStatusLabels: {
            healthy: "Healthy",
            urgent: "Urgent",
            restorative: "Restorative",
            elective: "Elective",
            treated: "Treated",
          },
          hasAccount: true,
          onSaved: () => {},
        })
      )
    );
    assert.match(editorHtml, /aria-expanded="true"/);
    assert.ok(editorHtml.includes("Root Canal"));
  });
});
