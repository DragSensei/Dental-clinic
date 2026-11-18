import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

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

const ALLOWED_NON_DESTRUCTIVE = new Set([
  "src/components/shared/alert-error.tsx", // Retry action inside AlertErrorWithEverything
]);

describe("destructive action buttons", () => {
  it("requires HoldButton instead of <Button variant=\"destructive\"> across src/", () => {
    const files = walkTsxFiles(path.join(ROOT, "src"));
    const offenders = [];

    for (const file of files) {
      const rel = path.relative(ROOT, file).replace(/\\/g, "/");
      if (ALLOWED_NON_DESTRUCTIVE.has(rel)) continue;

      const source = fs.readFileSync(file, "utf8");
      const matches = source.matchAll(/<Button\b/g);
      for (const match of matches) {
        const offset = match.index ?? 0;
        const snippet = source.slice(offset, offset + 400);
        if (!/\bvariant=["']destructive["']/.test(snippet.split("</Button>")[0])) continue;
        // Dialog openers (e.g. setCancelDialogOpen(true)) lead into a HoldButton confirmation dialog
        if (/onClick=\{\(\)\s*=>\s*set[A-Za-z]+Open\(true\)\}/.test(snippet)) continue;
        const line = source.slice(0, offset).split(/\r?\n/).length;
        offenders.push(`${rel}:${line}`);
      }
    }

    assert.deepEqual(
      offenders,
      [],
      `Use <HoldButton variant="destructive"> from @/components/ui/hold-button instead of <Button variant="destructive">: ${offenders.join(", ")}`
    );
  });
});
