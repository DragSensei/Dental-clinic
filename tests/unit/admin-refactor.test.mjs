import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { idParamSchema, paginationQuerySchema } from "../../src/lib/clinic-schemas.ts";
import { toErrorResponse } from "../../src/lib/http.ts";
import { filterClinicalAlertItems } from "../../src/lib/intake-constants.ts";
import { formatShortDate } from "../../src/i18n/format.ts";
import { Button } from "../../src/components/ui/button.tsx";
import { CancelAppointmentDialog } from "../../src/components/shared/cancel-appointment-dialog.tsx";
import { SearchInput } from "../../src/components/shared/search-input.tsx";
import { AlertErrorWithEverything } from "../../src/components/shared/alert-error.tsx";

const ROOT = process.cwd();

function readSrc(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Phase 3 admin refactor contracts", () => {
  it("removes direct Prisma imports from admin accounts route and validates [id] params + pagination", async () => {
    const accountsRoute = readSrc("src/app/api/admin/accounts/route.ts");
    assert.equal(accountsRoute.includes("@/lib/prisma"), false);
    assert.equal(accountsRoute.includes("getSearchParams"), true);
    assert.equal(accountsRoute.includes("paginationQuerySchema"), true);
    assert.equal(accountsRoute.includes("provisionDoctorAccount"), true);
    assert.equal(accountsRoute.includes("findAccountByUserId"), true);

    for (const rel of [
      "src/app/api/admin/accounts/[id]/route.ts",
      "src/app/api/admin/doctors/[id]/route.ts",
      "src/app/api/admin/services/[id]/route.ts",
    ]) {
      const src = readSrc(rel);
      assert.equal(src.includes("idParamSchema.parse("), true, `${rel} must validate id via idParamSchema`);
    }

    assert.equal(idParamSchema.parse("  doc-1  "), "doc-1");
    const badId = idParamSchema.safeParse("   ");
    assert.equal(badId.success, false);
    const errRes = toErrorResponse(badId.error);
    assert.equal(errRes.status, 400);
    assert.equal((await errRes.json()).error, "invalid_input");

    assert.deepEqual(paginationQuerySchema.parse({ limit: "50", cursor: "usr-1" }), {
      limit: 50,
      cursor: "usr-1",
    });
    assert.equal(paginationQuerySchema.safeParse({ limit: "999" }).success, false);
  });

  it("moves updateService & updateDoctor guards inside locked transactions and bounds getAccounts with cursor pagination", () => {
    const catalogSrc = readSrc("src/server/clinic-db/catalog.ts");
    assert.match(
      catalogSrc,
      /export async function updateService[\s\S]*?prisma\.\$transaction\(async \(tx\) => \{[\s\S]*?lockServiceSchedule\(tx, id, "exclusive"\)[\s\S]*?verifyServiceDuration\(tx, id, nextDuration\)/
    );
    assert.match(
      catalogSrc,
      /export async function updateDoctor[\s\S]*?prisma\.\$transaction\(async \(tx\) => \{[\s\S]*?pg_advisory_xact_lock[\s\S]*?doctor_service_blocked/
    );
    assert.match(
      catalogSrc,
      /export async function getAccounts\(options\?: \{ limit\?: number; cursor\?: string \}\)[\s\S]*?take: limit \+ 1[\s\S]*?nextCursor/
    );
  });

  it("filters benign intake strings so false medical alerts do not trigger, and formats short dates cleanly", () => {
    assert.deepEqual(filterClinicalAlertItems(["None reported", "  "]), []);
    assert.deepEqual(filterClinicalAlertItems(["No known allergies", "N/A"]), []);
    assert.deepEqual(
      filterClinicalAlertItems(["None reported", "Diabetes", "Penicillin"]),
      ["Diabetes", "Penicillin"]
    );

    assert.equal(formatShortDate("2026-11-25", "en"), "Nov 25, 2026");
    assert.match(formatShortDate("2026-11-25", "ar"), /2026/);
  });

  it("standardizes admin feature components onto shared primitives and pending submit guards", () => {
    const apptsSrc = readSrc("src/features/admin/admin-appointments.tsx");
    assert.equal(apptsSrc.includes("<CancelAppointmentDialog"), true);
    assert.equal(apptsSrc.includes("<SearchInput"), true);
    assert.equal(apptsSrc.includes("filterClinicalAlertItems("), true);
    assert.equal(apptsSrc.includes("formatShortDate("), true);
    assert.equal(apptsSrc.includes("<AlertErrorWithEverything"), true);
    assert.equal(apptsSrc.includes("<Dialog "), false);

    const accountsSrc = readSrc("src/features/admin/admin-accounts.tsx");
    assert.equal(accountsSrc.includes("<SearchInput"), true);
    assert.equal(accountsSrc.includes("<AlertErrorWithEverything"), true);

    const catalogSrc = readSrc("src/features/admin/admin-catalog.tsx");
    assert.equal(catalogSrc.includes("<SearchInput"), true);

    const doctorFormSrc = readSrc("src/features/admin/doctor-form.tsx");
    assert.equal(doctorFormSrc.includes("<SearchInput"), true);

    const settingsSrc = readSrc("src/features/admin/admin-settings.tsx");
    assert.equal(settingsSrc.includes("<AlertErrorWithEverything"), true);

    const gateSrc = readSrc("src/features/admin/admin-demo-gate.tsx");
    assert.match(gateSrc, /const \[pending, setPending\] = useState\(false\)/);
    assert.match(gateSrc, /handleLogin[\s\S]*?if \(pending\) return;/);
    assert.match(gateSrc, /handleSignUp[\s\S]*?if \(pending\) return;/);
    assert.match(gateSrc, /handleDemoLogin[\s\S]*?if \(pending\) return;/);
  });

  it("renders ServiceClinicalSection collapsible trigger using shadcn Button with accessible ARIA attributes and shared UI primitives cleanly", () => {
    const detailsSrc = readSrc("src/features/admin/service-details-sections.tsx");
    assert.match(
      detailsSrc,
      /<Button[\s\S]*?variant="ghost"[\s\S]*?aria-expanded=\{open\}[\s\S]*?aria-controls="service-clinical-details"/
    );
    assert.equal(typeof CancelAppointmentDialog, "function");

    const triggerHtml = renderToStaticMarkup(
      React.createElement(
        Button,
        {
          type: "button",
          variant: "ghost",
          "aria-expanded": false,
          "aria-controls": "service-clinical-details",
        },
        "Clinical Guide"
      )
    );
    assert.match(triggerHtml, /data-slot="button"/);
    assert.match(triggerHtml, /aria-expanded="false"/);
    assert.match(triggerHtml, /aria-controls="service-clinical-details"/);

    const searchHtml = renderToStaticMarkup(
      React.createElement(SearchInput, {
        value: "cleaning",
        onValueChange: () => {},
        placeholder: "Search",
      })
    );
    assert.match(searchHtml, /Clear search/);

    const errHtml = renderToStaticMarkup(
      React.createElement(AlertErrorWithEverything, {
        description: "Save failed",
        onDismiss: () => {},
      })
    );
    assert.match(errHtml, /Save failed/);
  });
});
