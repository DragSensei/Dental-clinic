import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();

test("Layer 1: tsc rejects raw request strings passed to patient-private server functions", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dental-tsc-idor-"));
  const tmpConfigPath = path.join(tmpDir, "tsconfig.json");
  const negativeFile = path.join(ROOT, "tests", "typecheck", "idor-scope-negative.ts");
  const tscJs = path.join(ROOT, "node_modules", "typescript", "bin", "tsc");

  try {
    fs.writeFileSync(
      tmpConfigPath,
      JSON.stringify({
        extends: path.join(ROOT, "tsconfig.json"),
        compilerOptions: {
          incremental: false,
        },
        include: [negativeFile],
        exclude: [path.join(ROOT, "node_modules")],
      }),
      "utf8"
    );

    let output = "";
    let exitCode = 0;
    try {
      output = execFileSync(process.execPath, [tscJs, "--noEmit", "-p", tmpConfigPath], {
        cwd: ROOT,
        encoding: "utf8",
        stdio: "pipe",
      });
    } catch (err) {
      exitCode = err.status ?? 1;
      output = `${err.stdout || ""}\n${err.stderr || ""}`;
    }

    assert.notEqual(exitCode, 0, "Expected tsc to fail on unverified raw string calls");

    const ts2345Lines = output
      .split(/\r?\n/)
      .filter((line) => line.includes("idor-scope-negative.ts") && line.includes("TS2345"));

    assert.equal(
      ts2345Lines.length,
      7,
      `Expected all 7 vulnerable calls to fail with TS2345, got:\n${output}`
    );
    for (const line of ts2345Lines) {
      assert.match(line, /AuthorizedPatientScope/);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
