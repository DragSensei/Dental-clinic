import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();

test("public /doctors/[id] and /services/[id] resolve DB catalog instead of mock-only checks", () => {
  const doctorPage = fs.readFileSync(
    path.join(rootDir, "src/app/(site)/doctors/[id]/page.tsx"),
    "utf8"
  );
  const servicePage = fs.readFileSync(
    path.join(rootDir, "src/app/(site)/services/[id]/page.tsx"),
    "utf8"
  );
  assert.match(doctorPage, /findPublicDoctorById/);
  assert.match(servicePage, /findPublicServiceById/);
});

test("(site)/not-found.tsx renders NotFoundBody without duplicating SiteNav or SiteFooter", () => {
  const siteNotFound = fs.readFileSync(
    path.join(rootDir, "src/app/(site)/not-found.tsx"),
    "utf8"
  );
  assert.match(siteNotFound, /NotFoundBody/);
  assert.doesNotMatch(siteNotFound, /<SiteNav|<SiteFooter|site-nav|site-footer/);
});
