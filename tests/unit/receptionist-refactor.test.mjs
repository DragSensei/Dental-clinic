import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { LocaleProvider } from "../../src/i18n/locale-provider.tsx";
import {
  fetchReceptionistAppointments,
  fetchReceptionistBilling,
  fetchReceptionistPatients,
  getCachedReceptionistAppointments,
  getCachedReceptionistBilling,
  getCachedReceptionistPatients,
  invalidateReceptionistCache,
  ReceptionistPhoneLink,
  ReceptionistVisitActions,
  MIN_LIVE_SEARCH_CHARS,
} from "../../src/features/receptionist/receptionist-shared.tsx";

const ROOT = process.cwd();

function readSrc(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Receptionist Phase 3 refactor contracts", () => {
  it("receptionist-shared uses apiJson/createTtlLoader, caches & invalidates cleanly, and normalizes phone links", async () => {
    invalidateReceptionistCache();
    assert.equal(getCachedReceptionistAppointments(), null);
    assert.equal(getCachedReceptionistPatients(), null);
    assert.equal(getCachedReceptionistBilling(), null);

    let callCount = 0;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      callCount += 1;
      if (String(url).startsWith("/api/receptionist/appointments")) {
        return new Response(
          JSON.stringify({
            appointments: [{ id: "a-1" }],
            alertsByEmail: {},
            patientIdsByEmail: {},
          }),
          { status: 200 }
        );
      }
      if (String(url).startsWith("/api/receptionist/patients")) {
        return new Response(
          JSON.stringify({ patients: [{ email: "p@example.com", name: "Pat" }] }),
          { status: 200 }
        );
      }
      if (String(url).startsWith("/api/receptionist/billing")) {
        return new Response(
          JSON.stringify({ invoices: [{ id: "inv-1" }], patientNamesByEmail: {} }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
    };

    try {
      const [a1, a2] = await Promise.all([
        fetchReceptionistAppointments(),
        fetchReceptionistAppointments(),
      ]);
      assert.equal(a1.appointments.length, 1);
      assert.equal(a2.appointments.length, 1);
      assert.equal(callCount, 1);
      assert.equal(getCachedReceptionistAppointments()?.appointments.length, 1);

      const p1 = await fetchReceptionistPatients();
      const b1 = await fetchReceptionistBilling();
      assert.equal(p1.length, 1);
      assert.equal(b1.invoices.length, 1);
      assert.equal(getCachedReceptionistPatients()?.length, 1);
      assert.equal(getCachedReceptionistBilling()?.invoices.length, 1);

      invalidateReceptionistCache();
      assert.equal(getCachedReceptionistAppointments(), null);
      assert.equal(getCachedReceptionistPatients(), null);
      assert.equal(getCachedReceptionistBilling(), null);
    } finally {
      globalThis.fetch = prevFetch;
      invalidateReceptionistCache();
    }

    // Live-search min-length and AbortSignal forwarding
    const searchUrls = [];
    let seenSignal = null;
    const prevFetch2 = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      searchUrls.push(String(url));
      seenSignal = init?.signal ?? null;
      return new Response(
        JSON.stringify({ patients: [{ email: "ab@example.com", name: "Ab" }] }),
        { status: 200 }
      );
    };
    try {
      assert.equal(MIN_LIVE_SEARCH_CHARS, 2);
      await fetchReceptionistPatients("a");
      assert.equal(searchUrls[0], "/api/receptionist/patients");
      const ac = new AbortController();
      await fetchReceptionistPatients("ab", { signal: ac.signal });
      assert.equal(searchUrls[1], "/api/receptionist/patients?q=ab");
      assert.equal(seenSignal, ac.signal);
    } finally {
      globalThis.fetch = prevFetch2;
      invalidateReceptionistCache();
    }

    const phoneHtml = renderToStaticMarkup(
      React.createElement(
        LocaleProvider,
        null,
        React.createElement(ReceptionistPhoneLink, { phone: "+20 (10) 1234-5678" })
      )
    );
    assert.ok(phoneHtml.includes('href="tel:+201012345678"'));

    const actionsHtml = renderToStaticMarkup(
      React.createElement(
        LocaleProvider,
        null,
        React.createElement(ReceptionistVisitActions, {
          appointment: {
            id: "a-1",
            serviceId: "s-1",
            doctorId: "d-1",
            date: "2026-11-30",
            time: "10:00",
            patientName: "Mariam",
            email: "m@example.com",
            phone: "+20 10 0000 0000",
            status: "confirmed",
          },
          updating: false,
          onTransition: () => {},
          onConfirmAttendance: () => {},
        })
      )
    );
    assert.ok(actionsHtml.includes("Check In"));
    assert.ok(actionsHtml.includes("Cancel Visit"));
  });

  it("receptionist UI modules adopt shared primitives and remove duplicated utilities", () => {
    const sharedSrc = readSrc("src/features/receptionist/receptionist-shared.tsx");
    assert.ok(sharedSrc.includes("@/lib/client-api"));
    assert.ok(sharedSrc.includes("CancelAppointmentDialog"));
    assert.ok(sharedSrc.includes("normalizePhone"));
    assert.equal(sharedSrc.includes("function getCairoTodayIso"), false);
    assert.equal(sharedSrc.includes("function receptionistApi"), false);

    const wizardSrc = readSrc("src/features/receptionist/receptionist-intake-wizard.tsx");
    assert.ok(wizardSrc.includes("<IntakeInsuranceFields"));
    assert.ok(wizardSrc.includes("<IntakeMedicalFields"));
    assert.ok(wizardSrc.includes("toggleNoChangesVerified"));

    const billingSrc = readSrc("src/features/receptionist/receptionist-billing.tsx");
    assert.ok(billingSrc.includes("<InvoiceLineItemsTable"));
    assert.ok(billingSrc.includes("<SearchInput"));
    assert.ok(billingSrc.includes("formatEgp"));
    assert.ok(billingSrc.includes("formatInvoiceShortId"));
    assert.equal(billingSrc.includes("statusFilter"), false);

    const invoiceDetailSrc = readSrc("src/features/receptionist/receptionist-invoice-detail.tsx");
    assert.ok(invoiceDetailSrc.includes("<InvoiceLineItemsTable"));
    assert.ok(invoiceDetailSrc.includes("formatEgp"));
    assert.ok(invoiceDetailSrc.includes("formatInvoiceShortId"));

    const apptDetailSrc = readSrc("src/features/receptionist/receptionist-appointment-detail.tsx");
    assert.ok(apptDetailSrc.includes("formatCairoTimestamp"));
    assert.ok(apptDetailSrc.includes("formatEgp"));
    assert.ok(apptDetailSrc.includes("formatInvoiceShortId"));
    assert.equal(apptDetailSrc.includes("ar-EG"), false);

    const historySrc = readSrc("src/features/receptionist/receptionist-history.tsx");
    assert.ok(historySrc.includes("formatEgp"));
    assert.ok(historySrc.includes("formatInvoiceShortId"));

    const overviewSrc = readSrc("src/features/receptionist/receptionist-overview.tsx");
    assert.ok(overviewSrc.includes("<SearchInput"));
    assert.ok(overviewSrc.includes("@/lib/clinic-time"));
    assert.ok(overviewSrc.includes("formatEgp"));

    const patientsSrc = readSrc("src/features/receptionist/receptionist-patients.tsx");
    assert.ok(patientsSrc.includes("<SearchInput"));
    assert.ok(patientsSrc.includes("PaginationBar"));
    assert.ok(patientsSrc.includes("formatEgp"));
  });

  it("receptionist server modules and API routes enforce shared DB helpers, locks, and param schemas", () => {
    const apptDbSrc = readSrc("src/server/clinic-db/appointments.ts");
    assert.ok(apptDbSrc.includes("lockServiceSchedule"));
    assert.ok(apptDbSrc.includes("lockDoctorDays"));
    assert.ok(apptDbSrc.includes("readSlotEligibility"));
    assert.ok(apptDbSrc.includes("APPOINTMENT_WITH_RELATIONS_INCLUDE"));
    assert.ok(apptDbSrc.includes("attendanceConfirmed: false"));

    const recDbSrc = readSrc("src/server/clinic-db/receptionist.ts");
    assert.ok(recDbSrc.includes("recordInvoicePaymentTx"));
    assert.ok(recDbSrc.includes("APPOINTMENT_WITH_RELATIONS_INCLUDE"));
    assert.ok(recDbSrc.includes("INVOICE_WITH_ITEMS_INCLUDE"));
    assert.ok(recDbSrc.includes("buildDateFilter"));
    assert.ok(recDbSrc.includes("enrichAppointmentsWithPatientMeta"));
    assert.ok(recDbSrc.includes("getCairoTodayIso"));

    for (const rel of [
      "src/app/api/receptionist/appointments/[id]/route.ts",
      "src/app/api/receptionist/appointments/[id]/status/route.ts",
      "src/app/api/receptionist/billing/[id]/route.ts",
      "src/app/api/receptionist/intake/route.ts",
    ]) {
      const routeSrc = readSrc(rel);
      assert.ok(routeSrc.includes("idParamSchema"), `Expected idParamSchema in ${rel}`);
    }

    for (const rel of [
      "src/app/api/receptionist/appointments/route.ts",
      "src/app/api/receptionist/billing/route.ts",
      "src/app/api/receptionist/patients/route.ts",
    ]) {
      const routeSrc = readSrc(rel);
      assert.ok(routeSrc.includes("paginationQuerySchema"), `Expected paginationQuerySchema in ${rel}`);
      assert.ok(routeSrc.includes("getSearchParams"), `Expected getSearchParams in ${rel}`);
    }
  });
});
