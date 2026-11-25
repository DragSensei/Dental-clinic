import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../../src/components/ui/accordion.tsx";
import { DataTable } from "../../src/components/shared/data-table.tsx";
import { PaginationBar } from "../../src/components/shared/pagination-bar.tsx";
import { LocaleProvider } from "../../src/i18n/locale-provider.tsx";

const ROOT = process.cwd();

function walkCodeFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkCodeFiles(fullPath));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("FAQ animation, pagination, doctor chart redesign, and opaque patientId routing", () => {
  it("hides PaginationBar when totalItems <= pageSize and renders accessible controls when > pageSize", () => {
    const hiddenHtml = renderToStaticMarkup(
      React.createElement(
        LocaleProvider,
        null,
        React.createElement(PaginationBar, {
          page: 1,
          totalItems: 5,
          pageSize: 5,
          onPageChange: () => {},
        })
      )
    );
    assert.equal(hiddenHtml, "");

    const visibleHtml = renderToStaticMarkup(
      React.createElement(
        LocaleProvider,
        null,
        React.createElement(PaginationBar, {
          page: 2,
          totalItems: 14,
          pageSize: 5,
          onPageChange: () => {},
        })
      )
    );
    assert.match(visibleHtml, /aria-label="Pagination"/);
    assert.match(visibleHtml, /aria-current="page"[^>]*>2<\/button>/);
    assert.ok(visibleHtml.includes("Previous"));
    assert.ok(visibleHtml.includes("Next"));
    assert.ok(visibleHtml.includes("6–10"));
  });

  it("paginates DataTable rows when data exceeds pageSize", () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({ id: `r-${i + 1}`, name: `Row ${i + 1}` }));
    const columns = [{ id: "name", header: "Name", cell: (r) => r.name }];

    const html = renderToStaticMarkup(
      React.createElement(
        LocaleProvider,
        null,
        React.createElement(DataTable, {
          ariaLabel: "Paginated table",
          columns,
          data: rows,
          getRowId: (r) => r.id,
          pageSize: 5,
        })
      )
    );

    assert.ok(html.includes("Row 1"));
    assert.ok(html.includes("Row 5"));
    assert.ok(!html.includes("Row 6"));
    assert.ok(html.includes("Previous"));
    assert.ok(html.includes("Next"));
  });

  it("renders smooth Base UI height/opacity transition classes on AccordionContent and rotating chevron on AccordionTrigger", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        Accordion,
        { defaultValue: ["q1"] },
        React.createElement(
          AccordionItem,
          { value: "q1" },
          React.createElement(AccordionTrigger, null, "Question 1"),
          React.createElement(AccordionContent, null, "Answer 1")
        )
      )
    );

    assert.ok(html.includes("h-(--accordion-panel-height)"));
    assert.ok(html.includes("transition-[height,opacity]"));
    assert.ok(html.includes("data-[starting-style]:h-0"));
    assert.ok(html.includes("data-[ending-style]:h-0"));
    assert.ok(html.includes("group-aria-expanded/accordion-trigger:rotate-180"));
  });

  it("enforces opaque ?patientId= UI routing with zero email-in-path links across src/features and src/app/(app)", () => {
    const uiFiles = [
      ...walkCodeFiles(path.join(ROOT, "src/features")),
      ...walkCodeFiles(path.join(ROOT, "src/app/(app)")),
    ];
    const violations = [];
    const emailPathPattern = /\/(?:doctor|receptionist)\/patients\/\$\{/;

    for (const file of uiFiles) {
      const source = fs.readFileSync(file, "utf8");
      if (emailPathPattern.test(source)) {
        violations.push(path.relative(ROOT, file).replace(/\\/g, "/"));
      }
    }

    assert.deepEqual(
      violations,
      [],
      `Found email/domain path segments in UI patient links: ${violations.join(", ")}`
    );
    assert.equal(
      fs.existsSync(path.join(ROOT, "src/app/(app)/doctor/patients/page.tsx")),
      true
    );
    assert.equal(
      fs.existsSync(path.join(ROOT, "src/app/(app)/doctor/patients/[email]/page.tsx")),
      false
    );
  });

  it("enforces doctor queue card-click, pagination, no medical alerts in queue, and chart top-card + Scans & PDFs tab", () => {
    const overviewSrc = fs.readFileSync(
      path.join(ROOT, "src/features/doctor/doctor-overview.tsx"),
      "utf8"
    );
    assert.equal(overviewSrc.includes("DoctorMedicalAlertPanel"), false);
    assert.equal(overviewSrc.includes("PaginationBar"), true);
    assert.equal(overviewSrc.includes("router.push(chartHref)"), true);
    assert.equal(overviewSrc.includes("/doctor/patients?patientId="), true);

    const chartSrc = fs.readFileSync(
      path.join(ROOT, "src/features/doctor/doctor-patient-chart.tsx"),
      "utf8"
    );
    assert.equal(chartSrc.includes("highRiskAlertTitle"), false);
    assert.equal(chartSrc.includes("tabIntake"), false);
    assert.equal(chartSrc.includes("transitionDoctorAppointmentStatus"), true);
    assert.equal(chartSrc.includes("t.doctor.schedule.startVisit"), true);
    assert.equal(chartSrc.includes('value="files"'), true);
    assert.equal(chartSrc.includes("<PatientFilesManager"), true);
  });

  it("enforces receptionist alert removal, clickable cards, ?patientId= links, scan/PDF upload, and partialPrefetching config", () => {
    const recOverview = fs.readFileSync(
      path.join(ROOT, "src/features/receptionist/receptionist-overview.tsx"),
      "utf8"
    );
    assert.equal(recOverview.includes("ReceptionistMedicalAlertSummary"), false);
    assert.equal(
      recOverview.includes("router.push(appointmentHref)") ||
        recOverview.includes("router.push(detailHref)") ||
        recOverview.includes("router.push(filesHref)"),
      true
    );
    assert.equal(recOverview.includes("/receptionist/appointments/"), true);
    assert.equal(recOverview.includes("/receptionist/patients/files?patientId="), true);

    const recPatients = fs.readFileSync(
      path.join(ROOT, "src/features/receptionist/receptionist-patients.tsx"),
      "utf8"
    );
    assert.equal(recPatients.includes("ReceptionistMedicalAlertSummary"), false);
    assert.equal(recPatients.includes("router.push(filesHref)"), true);
    assert.equal(recPatients.includes("?email=${encodeURIComponent("), false);

    const recShared = fs.readFileSync(
      path.join(ROOT, "src/features/receptionist/receptionist-shared.tsx"),
      "utf8"
    );
    assert.equal(recShared.includes("border-destructive/35"), false);

    const recDetail = fs.readFileSync(
      path.join(ROOT, "src/features/receptionist/receptionist-appointment-detail.tsx"),
      "utf8"
    );
    assert.equal(recDetail.includes("?email=${encodeURIComponent("), false);
    assert.equal(
      recDetail.includes("<ReceptionistIntakeWizard") ||
        recDetail.includes("<PatientFilesManager"),
      true
    );

    const nextConfig = fs.readFileSync(path.join(ROOT, "next.config.ts"), "utf8");
    assert.match(nextConfig, /partialPrefetching\s*:\s*false/);
  });

  it("provides instant navigation skeletons across portals, sidebar pending feedback, card prefetching, and auth cookieCache", () => {
    const requiredLoadingFiles = [
      "src/app/(app)/loading.tsx",
      "src/app/(app)/doctor/loading.tsx",
      "src/app/(app)/doctor/patients/loading.tsx",
      "src/app/(app)/receptionist/loading.tsx",
      "src/app/(app)/receptionist/patients/files/loading.tsx",
      "src/app/(app)/admin/loading.tsx",
      "src/app/(app)/patient/loading.tsx",
      "src/app/(site)/loading.tsx",
    ];
    for (const rel of requiredLoadingFiles) {
      assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `Missing ${rel}`);
    }

    const sidebarSrc = fs.readFileSync(
      path.join(ROOT, "src/components/shared/dashboard-sidebar.tsx"),
      "utf8"
    );
    assert.equal(sidebarSrc.includes("useLinkStatus"), true);
    assert.equal(sidebarSrc.includes("usePortalNavigation"), true);

    const doctorOverviewSrc = fs.readFileSync(
      path.join(ROOT, "src/features/doctor/doctor-overview.tsx"),
      "utf8"
    );
    assert.equal(doctorOverviewSrc.includes("beginNavigation(chartHref)"), true);
    assert.equal(doctorOverviewSrc.includes("prefetch(chartHref)"), true);

    const authSrc = fs.readFileSync(path.join(ROOT, "src/lib/auth.ts"), "utf8");
    assert.match(authSrc, /cookieCache\s*:\s*\{[\s\S]*enabled\s*:\s*true/);
  });
});
