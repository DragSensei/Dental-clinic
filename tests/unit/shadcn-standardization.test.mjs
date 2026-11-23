import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { DataTable } from "../../src/components/shared/data-table.tsx";
import { buttonVariants } from "../../src/components/ui/button.tsx";
import { Checkbox } from "../../src/components/ui/checkbox.tsx";
import { Label } from "../../src/components/ui/label.tsx";
import { Skeleton } from "../../src/components/ui/skeleton.tsx";
import { Switch } from "../../src/components/ui/switch.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../src/components/ui/tabs.tsx";
import { ToggleGroup, ToggleGroupItem } from "../../src/components/ui/toggle-group.tsx";
import { LocaleProvider } from "../../src/i18n/locale-provider.tsx";
import { localeStorageKey } from "../../src/i18n/locales.ts";
import {
  filterActiveBillingInvoices,
  filterAndSortAccounts,
  filterAndSortAppointments,
  filterClosedHistoryInvoices,
} from "../../src/lib/clinic-view-filters.ts";

const ROOT = process.cwd();

function walkTsxFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsxFiles(fullPath));
    } else if (entry.name.endsWith(".tsx")) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("shadcn/ui standardization & behavioral regression suite", () => {
  describe("DataTable states, sorting, and single-scroll architecture", () => {
    const sampleRows = [
      { id: "row-1", name: "Alice", amount: 1200 },
      { id: "row-2", name: "Bassem", amount: 850 },
    ];
    const sampleColumns = [
      {
        id: "name",
        header: "Name",
        sortKey: "name",
        cell: (row) => row.name,
      },
      {
        id: "amount",
        header: "Amount",
        sortKey: "amount",
        align: "end",
        numeric: true,
        cell: (row) => `${row.amount} EGP`,
      },
    ];

    it("renders accessible loading status without empty or data rows", () => {
      const html = renderToStaticMarkup(
        React.createElement(DataTable, {
          ariaLabel: "Sample table",
          columns: sampleColumns,
          data: sampleRows,
          getRowId: (r) => r.id,
          loading: true,
          loadingRows: 2,
          loadingLabel: "Loading sample table",
          renderMobileCard: (r) => React.createElement("article", null, r.name),
          emptyState: React.createElement("div", null, "Nothing here"),
        })
      );

      assert.match(html, /role="status"/);
      assert.match(html, /aria-busy="true"/);
      assert.match(html, /aria-live="polite"/);
      assert.ok(html.includes("Loading sample table"), "Expected accessible sr-only loading text");
      assert.ok(!html.includes("Nothing here"), "Must not render emptyState while loading");
      assert.ok(!html.includes("Alice"), "Must not render data rows while loading");
      const tableContainers = html.match(/data-slot="table-container"/g) ?? [];
      assert.equal(tableContainers.length, 1);
    });

    it("renders emptyState inside a labeled region without table chrome", () => {
      const html = renderToStaticMarkup(
        React.createElement(DataTable, {
          ariaLabel: "Empty sample table",
          columns: sampleColumns,
          data: [],
          getRowId: (r) => r.id,
          emptyState: React.createElement("p", null, "No matching rows"),
        })
      );

      assert.match(html, /role="region"/);
      assert.match(html, /aria-label="Empty sample table"/);
      assert.ok(html.includes("No matching rows"));
      assert.ok(!html.includes("<table"), "Empty state must not render table chrome");
    });

    it("renders controlled aria-sort, responsive wrappers, tabular numerals, and a single overflow-x-auto container", () => {
      const html = renderToStaticMarkup(
        React.createElement(DataTable, {
          ariaLabel: "Accounts table",
          columns: sampleColumns,
          data: sampleRows,
          getRowId: (r) => r.id,
          desktopBreakpoint: "lg",
          sort: { key: "name", direction: "desc" },
          onSortChange: () => {},
          renderMobileCard: (r) =>
            React.createElement("article", { "data-card-id": r.id }, r.name),
        })
      );

      // Single scroll container (no nested overflow-x-auto wrappers)
      const overflowMatches = html.match(/overflow-x-auto/g) ?? [];
      assert.equal(overflowMatches.length, 1, "Expected exactly one overflow-x-auto container");
      assert.match(html, /data-slot="table-container"[^>]*role="region"[^>]*aria-label="Accounts table"[^>]*tabindex="0"/i);

      // Controlled aria-sort on sorted vs unsorted sortable columns
      assert.match(html, /aria-sort="descending"/);
      assert.match(html, /aria-sort="none"/);

      // Responsive desktop + mobile card wrappers
      assert.ok(html.includes("hidden lg:block"));
      assert.ok(html.includes("grid min-w-0 gap-3 lg:hidden"));
      assert.ok(html.includes('data-card-id="row-1"'));
      assert.ok(html.includes('data-card-id="row-2"'));

      // Tabular numerals & logical end alignment
      assert.ok(html.includes("tabular-nums"));
      assert.ok(html.includes("text-end"));

      // No dead pagination UI
      assert.ok(!html.includes("Previous") && !html.includes("Next"));
    });
  });

  describe("Feature filtering and sorting combinations", () => {
    it("enforces active-only balance_due queue in receptionist billing and closed-only separation in history", () => {
      const invoices = [
        { id: "inv-1", patientEmail: "mariam@example.com", status: "balance_due", balanceEgp: 500 },
        { id: "inv-2", patientEmail: "mariam@example.com", status: "paid", balanceEgp: 0 },
        { id: "inv-3", patientEmail: "omar@example.com", status: "void", balanceEgp: 0 },
        { id: "inv-4", patientEmail: "omar@example.com", status: "balance_due", balanceEgp: 900 },
      ];

      const allActive = filterActiveBillingInvoices(invoices, "");
      assert.deepEqual(
        allActive.map((i) => i.id),
        ["inv-1", "inv-4"]
      );

      const mariamActive = filterActiveBillingInvoices(invoices, " MARIAM@EXAMPLE.COM ");
      assert.deepEqual(
        mariamActive.map((i) => i.id),
        ["inv-1"]
      );

      const historyClosed = filterClosedHistoryInvoices(invoices);
      assert.deepEqual(
        historyClosed.map((i) => i.id),
        ["inv-2", "inv-3"]
      );
    });

    it("filters and sorts admin accounts consistently across query, role, status, and sort direction", () => {
      const accounts = [
        { id: "1", name: "Ziad", email: "z@c.com", phone: "010", role: "doctor", status: "active", createdAt: "2026-01-01" },
        { id: "2", name: "Amira", email: "a@c.com", phone: "011", role: "doctor", status: "inactive", createdAt: "2026-01-02" },
        { id: "3", name: "Badr", email: "b@c.com", phone: "012", role: "receptionist", status: "active", createdAt: "2026-01-03" },
      ];

      const doctorsAsc = filterAndSortAccounts(accounts, {
        query: "",
        roleFilter: "doctor",
        statusFilter: "all",
        sort: { key: "name", direction: "asc" },
      });
      assert.deepEqual(doctorsAsc.map((a) => a.name), ["Amira", "Ziad"]);

      const activeDesc = filterAndSortAccounts(accounts, {
        query: "",
        roleFilter: "all",
        statusFilter: "active",
        sort: { key: "name", direction: "desc" },
      });
      assert.deepEqual(activeDesc.map((a) => a.name), ["Ziad", "Badr"]);

      const byStatusAsc = filterAndSortAccounts(accounts, {
        query: "a",
        roleFilter: "all",
        statusFilter: "all",
        sort: { key: "status", direction: "asc" },
      });
      assert.deepEqual(byStatusAsc.map((a) => a.id), ["1", "3", "2"]);
    });

    it("excludes cancelled appointments and applies status, query, and bidirectional sort in admin appointments", () => {
      const appointments = [
        { id: "a1", patientName: "Zainab", email: "z@e.com", phone: "010", serviceId: "s1", doctorId: "d1", date: "2026-11-20", time: "10:00", status: "confirmed", reasonCategory: "checkup" },
        { id: "a2", patientName: "Amr", email: "a@e.com", phone: "011", serviceId: "s2", doctorId: "d1", date: "2026-11-19", time: "12:00", status: "checked_in" },
        { id: "a3", patientName: "Mona", email: "m@e.com", phone: "012", serviceId: "s1", doctorId: "d2", date: "2026-11-18", time: "09:00", status: "cancelled" },
      ];

      const checkupsOnly = filterAndSortAppointments(appointments, {
        query: "",
        status: "checkup",
        sort: "date",
        sortDir: "asc",
        serviceFor: (id) => id,
        doctorFor: (id) => id,
      });
      assert.deepEqual(checkupsOnly.map((a) => a.id), ["a1"]);

      const patientDesc = filterAndSortAppointments(appointments, {
        query: "",
        status: "all",
        sort: "patient",
        sortDir: "desc",
        serviceFor: (id) => id,
        doctorFor: (id) => id,
      });
      assert.deepEqual(patientDesc.map((a) => a.patientName), ["Zainab", "Amr"]);

      const dateAsc = filterAndSortAppointments(appointments, {
        query: "",
        status: "all",
        sort: "date",
        sortDir: "asc",
        serviceFor: (id) => id,
        doctorFor: (id) => id,
      });
      assert.deepEqual(dateAsc.map((a) => a.id), ["a2", "a1"]);
    });
  });

  describe("Accessible controls, Tabs/ToggleGroup semantics, and EN/AR directionality", () => {
    it("renders ToggleGroup with aria-pressed semantics instead of orphaned Tabs", () => {
      const html = renderToStaticMarkup(
        React.createElement(
          ToggleGroup,
          { multiple: false, value: ["ar"], "aria-label": "Preview language" },
          React.createElement(ToggleGroupItem, { value: "en" }, "EN"),
          React.createElement(ToggleGroupItem, { value: "ar" }, "العربية")
        )
      );

      assert.match(html, /role="group"/);
      assert.ok(!html.includes('role="tab"'), "ToggleGroup must not emit role=tab");
      assert.match(html, /aria-pressed="false"[^>]*>EN<\/button>/);
      assert.match(html, /aria-pressed="true"[^>]*>العربية<\/button>/);
    });

    it("renders Tabs with owned TabsContent tabpanels", () => {
      const html = renderToStaticMarkup(
        React.createElement(
          Tabs,
          { value: "manage" },
          React.createElement(
            TabsList,
            null,
            React.createElement(TabsTrigger, { value: "manage" }, "Manage"),
            React.createElement(TabsTrigger, { value: "book" }, "Book")
          ),
          React.createElement(TabsContent, { value: "manage" }, "Manage Panel"),
          React.createElement(TabsContent, { value: "book" }, "Book Panel")
        )
      );

      assert.match(html, /role="tablist"/);
      assert.match(html, /role="tab"/);
      assert.match(html, /role="tabpanel"/);
      assert.ok(html.includes("Manage Panel"));
    });

    it("renders Checkbox + Label with accessible checked state and Skeleton live status announcement", () => {
      const checkboxHtml = renderToStaticMarkup(
        React.createElement(
          Label,
          { htmlFor: "postop-1" },
          React.createElement(Checkbox, { id: "postop-1", checked: true }),
          React.createElement("span", null, "Avoid hot drinks for 24h")
        )
      );
      assert.match(checkboxHtml, /for="postop-1"/);
      assert.match(checkboxHtml, /id="postop-1"/);
      assert.match(checkboxHtml, /role="checkbox"/);
      assert.match(checkboxHtml, /aria-checked="true"/);

      const skeletonHtml = renderToStaticMarkup(
        React.createElement(Skeleton, { label: "Loading desk" })
      );
      assert.match(skeletonHtml, /role="status"/);
      assert.match(skeletonHtml, /aria-busy="true"/);
      assert.match(skeletonHtml, /aria-live="polite"/);
      assert.ok(skeletonHtml.includes("Loading desk"));
    });

    it("provides Base UI DirectionProvider direction for EN (ltr) and AR (rtl) via LocaleProvider", () => {
      const originalWindow = globalThis.window;
      try {
        globalThis.window = {
          localStorage: {
            getItem: (key) => (key === localeStorageKey ? "ar" : null),
          },
        };
        const rtlHtml = renderToStaticMarkup(
          React.createElement(
            LocaleProvider,
            null,
            React.createElement(Switch, { checked: true, "aria-label": "Toggle" })
          )
        );
        assert.ok(
          rtlHtml.includes("rtl:group-data-[size=default]/switch:data-checked:-translate-x-[calc(100%-2px)]"),
          "Switch thumb must mirror checked translation in RTL"
        );
      } finally {
        globalThis.window = originalWindow;
      }

      const buttonClasses = buttonVariants({ variant: "default", size: "icon-sm" });
      assert.ok(buttonClasses.includes("min-h-11") && buttonClasses.includes("min-w-11"));
      assert.ok(buttonClasses.includes("size-11"));
      assert.ok(!/\bsize-[6789]\b/.test(buttonClasses), "Contradictory smaller size-* class must not remain");
    });
  });

  describe("Workspace standardization and accessibility source invariants", () => {
    // Raw <table>, <select>, and <dialog> JSX tag checks migrated to ast-grep rule 04-no-raw-html-ui-tags.
    it("enforces RTL-ready components.json and logical directional classes in src/components/ui/", () => {
      const componentsConfig = JSON.parse(
        fs.readFileSync(path.join(ROOT, "components.json"), "utf8")
      );
      assert.equal(componentsConfig.rtl, true, "components.json must enable rtl: true");

      const uiDir = path.join(ROOT, "src/components/ui");
      const physicalViolations = [];
      const physicalPattern = /\b(pl|pr|ml|mr|text-left|text-right|rounded-l|rounded-r|border-l|border-r)-|\bright-(?:0|2)\b|-right-1\b/;

      for (const entry of fs.readdirSync(uiDir)) {
        if (!entry.endsWith(".tsx")) continue;
        const content = fs.readFileSync(path.join(uiDir, entry), "utf8");
        const match = content.match(physicalPattern);
        if (match) {
          physicalViolations.push(`${entry} (${match[0]})`);
        }
      }

      assert.deepEqual(
        physicalViolations,
        [],
        `Found physical directional utilities in ui/: ${physicalViolations.join(", ")}`
      );
    });

    it("requires every <Tabs> consumer to render <TabsContent> and every <Label> to have htmlFor", () => {
      const files = walkTsxFiles(path.join(ROOT, "src"));
      const tabsWithoutPanels = [];
      const unassociatedLabels = [];

      for (const file of files) {
        const rel = path.relative(ROOT, file).replace(/\\/g, "/");
        if (rel === "src/components/ui/tabs.tsx" || rel === "src/components/ui/label.tsx") continue;
        const source = fs.readFileSync(file, "utf8");

        if (/<Tabs\b/.test(source) && !/<TabsContent\b/.test(source)) {
          tabsWithoutPanels.push(rel);
        }
        if (/<Label(?![^>]*htmlFor=)/.test(source)) {
          unassociatedLabels.push(rel);
        }
      }

      assert.deepEqual(
        tabsWithoutPanels,
        [],
        `Found <Tabs> without <TabsContent>: ${tabsWithoutPanels.join(", ")}`
      );
      assert.deepEqual(
        unassociatedLabels,
        [],
        `Found <Label> without htmlFor: ${unassociatedLabels.join(", ")}`
      );
    });

    it("removes dead billing statusFilter and uses accessible Checkbox in post-op checklist", () => {
      const billingSource = fs.readFileSync(
        path.join(ROOT, "src/features/receptionist/receptionist-billing.tsx"),
        "utf8"
      );
      assert.ok(!billingSource.includes("statusFilter"), "Dead statusFilter must be removed");

      const careSource = fs.readFileSync(
        path.join(ROOT, "src/features/patient/patient-care-billing.tsx"),
        "utf8"
      );
      assert.ok(careSource.includes("<Checkbox"), "Post-op checklist must use <Checkbox>");
      assert.ok(!careSource.includes("<motion.button"), "Fake checkbox <motion.button> must be removed");

      const apptsSource = fs.readFileSync(
        path.join(ROOT, "src/features/admin/admin-appointments.tsx"),
        "utf8"
      );
      assert.match(
        apptsSource,
        /label=\{t\.admin\.appointments\.sortBy\}[\s\S]*?readOnly/,
        "Admin appointments sort AppCombobox must be readOnly"
      );
    });

    it("requires all selectable card <button>/<motion.button> elements in src/features/ to expose type, focus-visible, and pressed/expanded ARIA state", () => {
      const files = walkTsxFiles(path.join(ROOT, "src/features"));
      const missingAttrs = [];
      const buttonTagRe = /<(?:motion\.)?button\b((?:=>|[^>])*?)>/g;

      for (const file of files) {
        const rel = path.relative(ROOT, file).replace(/\\/g, "/");
        const source = fs.readFileSync(file, "utf8");
        for (const match of source.matchAll(buttonTagRe)) {
          const attrs = match[1];
          const hasType = /\btype=["']button["']/.test(attrs);
          const hasAriaState = /\baria-(?:pressed|expanded)=/.test(attrs);
          const hasFocusVisible = /focus-visible:/.test(attrs);
          if (!hasType || !hasAriaState || !hasFocusVisible) {
            missingAttrs.push(rel);
          }
        }
      }

      assert.deepEqual(
        missingAttrs,
        [],
        `Found bare <button>/<motion.button> missing type="button", aria-pressed/expanded, or focus-visible in: ${missingAttrs.join(", ")}`
      );
    });
  });
});
