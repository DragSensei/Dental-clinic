import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { apiJson, createTtlLoader } from "../../src/lib/client-api.ts";
import { ClinicError } from "../../src/lib/clinic-errors.ts";
import { SearchInput } from "../../src/components/shared/search-input.tsx";
import { CancelAppointmentDialog } from "../../src/components/shared/cancel-appointment-dialog.tsx";
import { InvoiceLineItemsTable } from "../../src/components/shared/invoice-line-items-table.tsx";
import {
  IntakeInsuranceFields,
  IntakeMedicalFields,
  toggleNoChangesVerified,
} from "../../src/components/shared/intake-form-fields.tsx";
import { NONE_REPORTED, NO_KNOWN_ALLERGIES } from "../../src/lib/intake-constants.ts";

const ROOT = process.cwd();

describe("FE core shared helpers and UI compositions", () => {
  it("apiJson returns JSON on OK and throws ClinicError on non-OK responses", async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      if (url === "/api/ok") {
        return new Response(JSON.stringify({ ok: true, count: 3 }), { status: 200 });
      }
      if (url === "/api/err-code") {
        return new Response(JSON.stringify({ error: "slot_unavailable" }), { status: 409 });
      }
      return new Response("not json", { status: 500 });
    };

    try {
      const ok = await apiJson("/api/ok");
      assert.deepEqual(ok, { ok: true, count: 3 });

      await assert.rejects(
        apiJson("/api/err-code"),
        (err) => err instanceof ClinicError && err.code === "slot_unavailable"
      );
      await assert.rejects(
        apiJson("/api/err-text"),
        (err) => err instanceof ClinicError && err.code === "request_failed"
      );
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it("createTtlLoader caches within TTL, deduplicates in-flight, skips failed caches, and resets cleanly", async () => {
    let calls = 0;
    let shouldFail = false;

    const loader = createTtlLoader(async () => {
      calls += 1;
      if (shouldFail) throw new Error("boom");
      return `v-${calls}`;
    }, 15_000);

    const [a, b] = await Promise.all([loader.load(), loader.load()]);
    assert.equal(a, "v-1");
    assert.equal(b, "v-1");
    assert.equal(calls, 1);

    const cached = await loader.load();
    assert.equal(cached, "v-1");
    assert.equal(calls, 1);

    const forced = await loader.load({ force: true });
    assert.equal(forced, "v-2");
    assert.equal(calls, 2);

    loader.reset();
    shouldFail = true;
    await assert.rejects(loader.load(), /boom/);
    assert.equal(calls, 3);

    shouldFail = false;
    const recovered = await loader.load();
    assert.equal(recovered, "v-4");
    assert.equal(calls, 4);
  });

  it("SearchInput renders RTL padding and conditional clear button", () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(SearchInput, {
        value: "",
        onValueChange: () => {},
        placeholder: "Search patients",
        "aria-label": "Search patients",
      })
    );
    assert.ok(emptyHtml.includes("ps-10"));
    assert.ok(!emptyHtml.includes("Clear search"));

    const filledHtml = renderToStaticMarkup(
      React.createElement(SearchInput, {
        value: "mariam",
        onValueChange: () => {},
        clearLabel: "Clear filter",
        placeholder: "Search patients",
      })
    );
    assert.ok(filledHtml.includes("pe-11"));
    assert.ok(filledHtml.includes('aria-label="Clear filter"'));
  });

  it("InvoiceLineItemsTable renders 3 columns and totals footer", () => {
    const html = renderToStaticMarkup(
      React.createElement(InvoiceLineItemsTable, {
        items: [
          { id: "i1", procedure: "Composite Filling", tooth: "#16", feeEgp: 1200 },
          { id: "i2", procedure: "Consultation", feeEgp: 400 },
        ],
        totalFeeEgp: 1600,
        paidAmountEgp: 600,
        balanceEgp: 1000,
        labels: {
          procedure: "Procedure",
          tooth: "Tooth",
          fee: "Fee",
          generalTooth: "General",
          total: "Total",
          paid: "Paid",
          balanceDue: "Balance Due",
          currency: "EGP",
        },
        formatAmount: (n) => String(n),
      })
    );
    assert.ok(html.includes("<thead"));
    assert.ok(html.includes("<tfoot"));
    assert.ok(html.includes("Composite Filling"));
    assert.ok(html.includes("#16"));
    assert.ok(html.includes("General"));
    assert.ok(html.includes("1600 EGP"));
    assert.ok(html.includes("1000 EGP"));
  });

  it("toggleNoChangesVerified and Intake form field compositions handle edit and read-only states", () => {
    const checked = toggleNoChangesVerified(true, {
      conditions: [],
      allergies: [],
      medications: "",
    });
    assert.deepEqual(checked, {
      noChangesVerified: true,
      conditions: [NONE_REPORTED],
      allergies: [NO_KNOWN_ALLERGIES],
      medications: NONE_REPORTED,
    });

    const unchecked = toggleNoChangesVerified(false, checked);
    assert.deepEqual(unchecked, {
      noChangesVerified: false,
      conditions: [],
      allergies: [],
      medications: "",
    });

    const insuranceHtml = renderToStaticMarkup(
      React.createElement(IntakeInsuranceFields, {
        idPrefix: "test",
        enabled: true,
        onEnabledChange: () => {},
        provider: "AXA",
        onProviderChange: () => {},
        memberId: "M-100",
        onMemberIdChange: () => {},
        labels: {
          hasInsuranceLabel: "Has insurance",
          hasInsuranceHint: "Optional",
          providerLabel: "Provider",
          providerPlaceholder: "Provider name",
          memberIdLabel: "Member ID",
          memberIdPlaceholder: "Member ID",
          notProvidedLabel: "Not provided",
        },
      })
    );
    assert.ok(insuranceHtml.includes('for="test-insurance-provider"'));
    assert.ok(insuranceHtml.includes('value="AXA"'));

    const medicalHtml = renderToStaticMarkup(
      React.createElement(IntakeMedicalFields, {
        idPrefix: "test",
        noChangesVerified: false,
        onNoChangesChange: () => {},
        conditions: ["Diabetes"],
        onToggleCondition: () => {},
        allergies: ["Latex"],
        onToggleAllergy: () => {},
        medications: "Metformin",
        onMedicationsChange: () => {},
        notes: "Needs morning slot",
        onNotesChange: () => {},
        labels: {
          noChanges: "No changes",
          noChangesHint: "Quick verify",
          medicalAlertTitle: "Medical Alert",
          medicalAlertPrefix: "Active:",
          medicalConditions: "Conditions",
          allergies: "Allergies",
          highPriorityBadge: "High Priority",
          medications: "Medications",
          medicationsPlaceholder: "List meds",
          noneReportedLabel: "None reported",
          notesLabel: "Reception notes",
          notesPlaceholder: "Add notes",
        },
      })
    );
    assert.ok(medicalHtml.includes("Medical Alert"));
    assert.ok(medicalHtml.includes('aria-pressed="true"'));
    assert.ok(medicalHtml.includes('for="test-notes-input"'));
  });

  it("CancelAppointmentDialog exports cleanly and standardized Dialog/Button usage in shared nav & cards", () => {
    assert.equal(typeof CancelAppointmentDialog, "function");

    const siteNavSrc = fs.readFileSync(
      path.join(ROOT, "src/components/site-nav-interactive.tsx"),
      "utf8"
    );
    assert.equal(siteNavSrc.includes("@base-ui/react/dialog"), false);
    assert.equal(siteNavSrc.includes("@/components/ui/dialog"), true);

    const cardSrc = fs.readFileSync(
      path.join(ROOT, "src/components/shared/expandable-card.tsx"),
      "utf8"
    );
    assert.equal(cardSrc.includes("aria-label=\"Close dialog\""), true);
    assert.equal(cardSrc.includes("<svg"), false);

    const dataTableSrc = fs.readFileSync(
      path.join(ROOT, "src/components/shared/data-table.tsx"),
      "utf8"
    );
    assert.equal(dataTableSrc.includes("data.map(getRowId)"), true);
  });
});
