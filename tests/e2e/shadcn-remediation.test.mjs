import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const require = createRequire(path.join(ROOT, "package.json"));
const { chromium } = require("playwright");
const axePath = require.resolve("axe-core");

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:3000";
const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR || "";
const SERVER_MODE = process.env.NODE_ENV === "production" ? "start" : "dev";

async function isServerUp(url) {
  try {
    const res = await fetch(`${url}/api/health`);
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForServer(url, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isServerUp(url)) return;
    await new Promise((r) => setTimeout(r, 750));
  }
  throw new Error(`Timed out waiting for Next.js server at ${url}`);
}

async function launchBrowser() {
  for (const opts of [
    { headless: true },
    { headless: true, channel: "chrome" },
    { headless: true, channel: "msedge" },
  ]) {
    try {
      return await chromium.launch(opts);
    } catch {
      // Try next browser channel fallback in the list.
    }
  }
  throw new Error("No Chromium/Chrome/Edge browser available for Playwright");
}

async function gotoReady(page, url, readySelector = "main, h1, form") {
  await page.goto(url, { waitUntil: "load", timeout: 60_000 });
  await page.locator(readySelector).first().waitFor({ state: "visible", timeout: 45_000 });
  await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
}

async function loginAs(page, role) {
  if (!page.url().startsWith(BASE_URL)) {
    await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  }
  const status = await page.evaluate(async (r) => {
    const res = await fetch("/api/dev/demo-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: r }),
    });
    return res.status;
  }, role);
  assert.equal(status, 200, `Demo login for ${role} failed with status ${status}`);
}

async function checkLayout(page, label, { checkTouch = false, checkDenseButtons = false } = {}) {
  const metrics = await page.evaluate(
    ({ doTouch, doDense }) => {
      const scrollW = document.documentElement.scrollWidth;
      const clientW = document.documentElement.clientWidth;
      const nestedOverflow = Array.from(
        document.querySelectorAll('[data-slot="table-container"]')
      ).filter((el) => el.parentElement && getComputedStyle(el.parentElement).overflowX === "auto").length;

      const smallTouches = [];
      if (doTouch) {
        for (const el of document.querySelectorAll("button, a, [role='checkbox'], [role='tab']")) {
          const s = getComputedStyle(el);
          if (s.display === "none" || s.visibility === "hidden" || el.offsetParent === null) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (el.tagName === "A" && el.closest("p")) continue;
          if (el.getAttribute("role") === "checkbox" && el.closest("label")) continue;
          if (r.width < 43.5 || r.height < 43.5) {
            smallTouches.push({
              tag: el.tagName,
              role: el.getAttribute("role"),
              text: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30),
              w: Math.round(r.width * 10) / 10,
              h: Math.round(r.height * 10) / 10,
            });
          }
        }
      }

      const buttonCollisions = [];
      const clippedButtons = [];
      if (doDense) {
        const visibleButtons = Array.from(
          document.querySelectorAll('[data-slot="button"]')
        ).filter((el) => {
          if (el.closest('[inert], [aria-hidden="true"]')) return false;
          const s = getComputedStyle(el);
          if (s.display === "none" || s.visibility === "hidden" || el.offsetParent === null) return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        });

        for (const btn of visibleButtons) {
          const s = getComputedStyle(btn);
          if (
            (s.overflowX === "hidden" || s.overflow === "hidden") &&
            btn.scrollWidth > btn.clientWidth + 2
          ) {
            clippedButtons.push({
              text: (btn.textContent || btn.getAttribute("aria-label") || "").trim().slice(0, 30),
              scrollW: btn.scrollWidth,
              clientW: btn.clientWidth,
            });
          }
        }

        const rects = visibleButtons.map((el) => ({
          el,
          text: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 24),
          r: el.getBoundingClientRect(),
        }));
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i];
            const b = rects[j];
            if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
            const overlapX = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
            const overlapY = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
            if (overlapX > 2 && overlapY > 2) {
              buttonCollisions.push({ a: a.text, b: b.text, overlapX, overlapY });
            }
          }
        }
      }

      return {
        overflowDelta: scrollW - clientW,
        nestedOverflow,
        smallTouches,
        buttonCollisions,
        clippedButtons,
        dir: document.documentElement.dir,
        lang: document.documentElement.lang,
      };
    },
    { doTouch: checkTouch, doDense: checkDenseButtons }
  );

  assert.equal(metrics.overflowDelta <= 0, true, `${label}: horizontal overflow +${metrics.overflowDelta}px`);
  assert.equal(metrics.nestedOverflow, 0, `${label}: found nested overflow-x-auto around table-container`);
  assert.deepEqual(metrics.smallTouches, [], `${label}: touch targets <44px: ${JSON.stringify(metrics.smallTouches)}`);
  assert.deepEqual(metrics.buttonCollisions, [], `${label}: overlapping buttons: ${JSON.stringify(metrics.buttonCollisions)}`);
  assert.deepEqual(metrics.clippedButtons, [], `${label}: clipped buttons: ${JSON.stringify(metrics.clippedButtons)}`);
  return metrics;
}

async function runAxeAudit(page, label) {
  await page.addScriptTag({ path: axePath });
  // Let unrelated hover and navigation transitions finish before sampling the page.
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => !(animation instanceof CSSTransition))
  );
  const results = await page.evaluate(async () => {
    return await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    });
  });

  const severe = results.violations
    .filter((v) => v.impact === "critical" || v.impact === "serious")
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      description: v.description,
      nodes: v.nodes.slice(0, 5).map((n) => ({
        target: n.target,
        failureSummary: n.failureSummary,
      })),
    }));

  assert.deepEqual(
    severe,
    [],
    `${label}: critical/serious axe violations: ${JSON.stringify(severe, null, 2)}`
  );
  return { ...results, severe };
}

async function checkPublicThemeSwitch(page) {
  const fadingActions = await page.evaluate(() =>
    document.getAnimations()
      .filter((animation) => animation instanceof CSSTransition
        && ["color", "background-color"].includes(animation.transitionProperty))
      .map((animation) => animation.effect.target)
      .filter((target) => target?.matches('a[href="/book"], #care a[href="/services"], #next-step a[href="/visit"], #advanced-care a'))
      .map((target) => target.textContent.trim())
  );
  assert.deepEqual(fadingActions, [], "Public action colors changed at different times during the theme switch");
}

async function maybeScreenshot(page, name) {
  if (!SCREENSHOT_DIR) return;
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, name) });
}

describe("shadcn/ui behavioral E2E, desktop density & axe accessibility suite", () => {
  let browser;
  let spawnedServer = null;

  before(async () => {
    const alreadyUp = await isServerUp(BASE_URL);
    if (!alreadyUp) {
      const devCacheDir = path.join(ROOT, ".next", "dev");
      if (SERVER_MODE === "dev" && fs.existsSync(devCacheDir)) {
        fs.rmSync(devCacheDir, { recursive: true, force: true });
      }
      const url = new URL(BASE_URL);
      const port = url.port || "3000";
      spawnedServer = spawn(
        process.execPath,
        [path.join(ROOT, "node_modules/next/dist/bin/next"), SERVER_MODE, "-H", url.hostname, "-p", port],
        { cwd: ROOT, stdio: ["ignore", "inherit", "inherit"], env: process.env }
      );
      await waitForServer(BASE_URL);
    }
    browser = await launchBrowser();
  });

  after(async () => {
    if (browser) await browser.close();
    if (spawnedServer?.pid) {
      if (process.platform === "win32") {
        try {
          execFileSync("taskkill", ["/pid", String(spawnedServer.pid), "/t", "/f"], { stdio: "ignore" });
        } catch {
          // Process may already have exited before cleanup.
        }
      } else {
        spawnedServer.kill("SIGTERM");
      }
    }
  });

  it("enforces ToggleGroup semantics, inert panels, and WCAG compliance on public routes & /login", async (t) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push({ url: page.url(), message: err.message }));

    await gotoReady(page, `${BASE_URL}/`, "main");
    await checkLayout(page, "/ desktop", { checkDenseButtons: true });
    await runAxeAudit(page, "/ desktop");

    await t.test("applies dark contrast with a forced class", async () => {
      await page.evaluate(() => document.documentElement.classList.add("dark"));
      try {
        await checkPublicThemeSwitch(page);
        await runAxeAudit(page, "/ desktop forced dark");
      } finally {
        await page.evaluate(() => document.documentElement.classList.remove("dark"));
      }
    });

    await t.test("retains dark contrast after choosing the theme with the keyboard", async () => {
      const toggle = page.getByRole("button", { name: "Switch to dark mode" });
      await toggle.press("Enter");
      const lightToggle = page.getByRole("button", { name: "Switch to light mode" });
      try {
        await lightToggle.waitFor();
        assert.equal(await page.evaluate(() => localStorage.getItem("dental-demo-theme")), "dark");
        await checkPublicThemeSwitch(page);
        await runAxeAudit(page, "/ desktop dark after theme toggle");

        await gotoReady(page, `${BASE_URL}/`, "main");
        await lightToggle.waitFor();
        assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
        await runAxeAudit(page, "/ desktop dark after reload");
      } finally {
        await lightToggle.press("Enter");
        await toggle.waitFor();
      }
    });

    await gotoReady(page, `${BASE_URL}/services`, "main");
    await checkLayout(page, "/services desktop", { checkDenseButtons: true });
    await runAxeAudit(page, "/services desktop");

    await gotoReady(page, `${BASE_URL}/login`, "form");
    await checkLayout(page, "/login desktop", { checkDenseButtons: true });
    assert.equal(await page.locator('[role="tablist"]').count(), 0);
    assert.ok((await page.locator("[inert]").count()) >= 2);
    await runAxeAudit(page, "/login desktop");

    await page.setViewportSize({ width: 375, height: 667 });
    await checkLayout(page, "/login mobile", { checkTouch: true });
    const loginToggle = page.locator('[role="group"] button[aria-pressed]');
    assert.equal(await loginToggle.count(), 2);
    assert.equal(await loginToggle.nth(0).getAttribute("aria-pressed"), "true");
    await loginToggle.nth(1).click();
    assert.equal(await loginToggle.nth(1).getAttribute("aria-pressed"), "true");
    await maybeScreenshot(page, "login-mobile.png");

    assert.deepEqual(pageErrors, []);
    await context.close();
  });

  it("verifies Admin Accounts desktop/mobile/tablet AR sorting, RTL mirror, and Appointments focus retention", async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await loginAs(page, "admin");
    await gotoReady(page, `${BASE_URL}/admin/accounts`, "th button");
    await checkLayout(page, "/admin/accounts desktop", { checkDenseButtons: true });
    await runAxeAudit(page, "/admin/accounts desktop");

    const nameSortBtn = page.locator("th button", { hasText: /User|المستخدم/i }).first();
    await nameSortBtn.click();
    assert.equal(await page.locator("th[aria-sort='ascending']").count(), 1);
    await nameSortBtn.click();
    assert.equal(await page.locator("th[aria-sort='descending']").count(), 1);
    await maybeScreenshot(page, "admin-accounts-desktop.png");

    await page.setViewportSize({ width: 375, height: 667 });
    await checkLayout(page, "/admin/accounts mobile", { checkTouch: true });
    const mobileSortInput = page.getByRole("combobox", { name: "Sort by" });
    await mobileSortInput.waitFor({ state: "visible" });
    assert.equal(await mobileSortInput.getAttribute("readonly"), "");
    await page.getByRole("button", { name: /Descending order|Ascending order/i }).click();
    await maybeScreenshot(page, "admin-accounts-mobile.png");

    // Arabic RTL tablet verification
    await page.evaluate(() => localStorage.setItem("dental-demo-locale", "ar"));
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.reload({ waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.locator("h1").first().waitFor({ state: "visible", timeout: 30_000 });
    await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
    const arMetrics = await checkLayout(page, "/admin/accounts tablet AR");
    assert.equal(arMetrics.dir, "rtl");
    await runAxeAudit(page, "/admin/accounts tablet AR");
    await maybeScreenshot(page, "admin-accounts-tablet-ar.png");

    // Restore EN for /admin/appointments
    await page.evaluate(() => localStorage.setItem("dental-demo-locale", "en"));
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoReady(page, `${BASE_URL}/admin/appointments`, "th button");
    await checkLayout(page, "/admin/appointments desktop", { checkDenseButtons: true });
    await runAxeAudit(page, "/admin/appointments desktop");

    const apptSortInput = page.getByRole("combobox", { name: "Sort by" });
    assert.equal(await apptSortInput.getAttribute("readonly"), "");
    const patientThBtn = page.locator("th button", { hasText: "Patient" }).first();
    await patientThBtn.focus();
    await patientThBtn.click();
    assert.equal(await page.locator("th[aria-sort='ascending']").count(), 1);
    const focused = await page.evaluate(() => document.activeElement?.textContent?.trim() || "");
    assert.ok(focused.includes("Patient"), `Expected focus on Patient button, got '${focused}'`);
    await patientThBtn.click();
    assert.equal(await page.locator("th[aria-sort='descending']").count(), 1);
    await apptSortInput.click();
    await page.getByRole("option", { name: "Date and time" }).click();
    assert.equal(await page.locator("th[aria-sort='ascending']").count(), 1);
    await maybeScreenshot(page, "admin-appointments-desktop.png");

    // Dense Admin Services view check for desktop Button sizing + axe
    await gotoReady(page, `${BASE_URL}/admin/services`, "h1");
    await checkLayout(page, "/admin/services desktop", { checkDenseButtons: true });
    await runAxeAudit(page, "/admin/services desktop");
    await maybeScreenshot(page, "admin-services-desktop.png");

    assert.deepEqual(pageErrors, []);
    await context.close();
  });

  it("verifies Patient Checkbox checklist & Tabs+TabsContent and Receptionist billing/history split + dense Doctor/Receptionist layouts", async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await loginAs(page, "patient");
    await gotoReady(page, `${BASE_URL}/patient/care`, "h1");
    await checkLayout(page, "/patient/care desktop", { checkDenseButtons: true });
    await runAxeAudit(page, "/patient/care desktop");

    const checkboxes = page.locator('[role="checkbox"]');
    if ((await checkboxes.count()) > 0) {
      assert.equal(await checkboxes.first().getAttribute("aria-checked"), "false");
      await checkboxes.first().click();
      assert.equal(await checkboxes.first().getAttribute("aria-checked"), "true");
    }

    await gotoReady(page, `${BASE_URL}/patient/appointments`, '[role="tab"]');
    await checkLayout(page, "/patient/appointments desktop", { checkDenseButtons: true });
    await runAxeAudit(page, "/patient/appointments desktop");
    assert.equal(await page.locator('[role="tab"]').count(), 2);
    assert.equal(await page.locator('[role="tabpanel"]').count(), 1);
    await page.locator('[role="tab"]').nth(1).click();
    assert.equal(await page.locator('[role="tab"]').nth(1).getAttribute("aria-selected"), "true");
    assert.equal(await page.locator('[role="tabpanel"]').count(), 1);

    await gotoReady(page, `${BASE_URL}/patient/overview`, "h1");
    await checkLayout(page, "/patient/overview desktop", { checkDenseButtons: true });
    await runAxeAudit(page, "/patient/overview desktop");

    await loginAs(page, "receptionist");
    await gotoReady(page, `${BASE_URL}/receptionist/billing`, "h1");
    await checkLayout(page, "/receptionist/billing desktop", { checkDenseButtons: true });
    assert.equal(await page.getByLabel("Invoice Status").count(), 0);
    await runAxeAudit(page, "/receptionist/billing desktop");

    await gotoReady(page, `${BASE_URL}/receptionist/overview`, "h1");
    await checkLayout(page, "/receptionist/overview desktop", { checkDenseButtons: true });
    await runAxeAudit(page, "/receptionist/overview desktop");
    await maybeScreenshot(page, "receptionist-overview-desktop.png");

    await gotoReady(page, `${BASE_URL}/receptionist/history#invoice-history`, "#invoice-history");
    await checkLayout(page, "/receptionist/history desktop", { checkDenseButtons: true });
    await runAxeAudit(page, "/receptionist/history desktop");
    const firstInvoiceLink = page.locator('#invoice-history a[href^="/receptionist/billing/"]:visible').first();
    if ((await firstInvoiceLink.count()) > 0) {
      await firstInvoiceLink.click();
      await page.locator("h1").first().waitFor({ state: "visible", timeout: 30_000 });
      await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
      await checkLayout(page, "/receptionist/billing/[id] desktop", { checkDenseButtons: true });
      await runAxeAudit(page, "/receptionist/billing/[id] desktop");
    }

    await loginAs(page, "doctor");
    await gotoReady(page, `${BASE_URL}/doctor/schedule`, "h1");
    await checkLayout(page, "/doctor/schedule desktop", { checkDenseButtons: true });
    await runAxeAudit(page, "/doctor/schedule desktop");
    await maybeScreenshot(page, "doctor-schedule-desktop.png");

    assert.deepEqual(pageErrors, []);
    await context.close();
  });

  it("keeps role navigation usable on desktop and Arabic mobile and shows sign-out progress", async () => {
    for (const role of ["admin", "doctor", "receptionist", "patient"]) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
      const page = await context.newPage();
      try {
        await loginAs(page, role);
        const route = `/${role}/overview`;
        await gotoReady(page, `${BASE_URL}${route}`, "main");

        const collapse = page.locator('aside button[aria-expanded]').first();
        await collapse.press("Enter");
        assert.equal(await collapse.getAttribute("aria-expanded"), "false", `${role} collapsed`);
        await collapse.press("Enter");
        assert.equal(await collapse.getAttribute("aria-expanded"), "true", `${role} expanded`);
        await checkLayout(page, `${role} desktop EN`);

        await page.getByRole("button", { name: /Switch to Arabic/ }).press("Enter");
        await page.waitForFunction(() => document.documentElement.dir === "rtl");
        await page.setViewportSize({ width: 375, height: 750 });
        await page.getByRole("navigation").getByRole("link").first().waitFor();
        assert.equal((await checkLayout(page, `${role} mobile AR`)).dir, "rtl");

        await page.setViewportSize({ width: 1440, height: 900 });
        let finishSignOut;
        const signOutResponse = new Promise((resolve) => { finishSignOut = resolve; });
        await page.route("**/api/auth/sign-out", async (request) => {
          await signOutResponse;
          await request.continue();
        });
        try {
          await page.locator('aside button[class*="group/logout"]').press("Enter");
          const progress = page.getByRole("status").filter({ hasText: /[\u0600-\u06ff]/u });
          await progress.waitFor();
          assert.equal(new URL(page.url()).pathname, route, `${role} stays on the current route while signing out`);
        } finally {
          finishSignOut();
        }
        await page.waitForURL(`${BASE_URL}/`);
      } finally {
        await context.close();
      }
    }
  });
});
