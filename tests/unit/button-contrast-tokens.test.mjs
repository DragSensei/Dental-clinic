import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function extractBlock(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\n\\}`));
  assert.ok(match, `Expected CSS block for ${selector} in globals.css`);
  return match[1];
}

function extractOklchLightness(block, tokenName) {
  const match = block.match(new RegExp(`${tokenName}:\\s*oklch\\(\\s*([0-9.]+)`));
  assert.ok(match, `Expected OKLCH value for ${tokenName}`);
  return Number.parseFloat(match[1]);
}

function walkTsxFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsxFiles(fullPath));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("primary button hover contrast tokens", () => {
  it("keeps hover:bg-action-hover well separated from primary-foreground in both light and dark modes", () => {
    const css = fs.readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");
    const lightBlock = extractBlock(css, ":root");
    const darkBlock = extractBlock(css, ".dark");

    for (const [mode, block] of [
      ["light (:root)", lightBlock],
      ["dark (.dark)", darkBlock],
    ]) {
      const fgL = extractOklchLightness(block, "--primary-foreground");
      const primaryL = extractOklchLightness(block, "--primary");
      const actionL = extractOklchLightness(block, "--action");
      const brandL = extractOklchLightness(block, "--brand-primary");
      const actionHoverL = extractOklchLightness(block, "--action-hover");

      assert.equal(
        primaryL,
        brandL,
        `${mode}: --primary (${primaryL}) must match --brand-primary (${brandL}) so all primary buttons stay unified`
      );
      assert.equal(
        actionL,
        brandL,
        `${mode}: --action (${actionL}) must match --brand-primary (${brandL}) so accent and brand buttons stay unified`
      );

      assert.ok(
        Math.abs(primaryL - fgL) >= 0.4,
        `${mode}: --primary (${primaryL}) and --primary-foreground (${fgL}) must maintain >= 0.40 lightness separation`
      );
      assert.ok(
        Math.abs(actionHoverL - fgL) >= 0.4,
        `${mode}: --action-hover (${actionHoverL}) and --primary-foreground (${fgL}) must maintain >= 0.40 lightness separation`
      );
      const bgL = extractOklchLightness(block, "--background");
      const linkL = extractOklchLightness(block, "--brand-link");
      assert.ok(
        Math.abs(bgL - linkL) >= 0.45,
        `${mode}: --brand-link (${linkL}) and --background (${bgL}) must maintain >= 0.45 lightness separation`
      );
    }
    const lightDestrL = extractOklchLightness(lightBlock, "--destructive");
    assert.ok(
      lightDestrL <= 0.52,
      `light (:root): --destructive (${lightDestrL}) must stay <= 0.52 OKLCH lightness to maintain >= 4.5:1 over tinted badges`
    );
  });

  it("never pairs bg-primary or text-primary-foreground with hover:bg-brand-hover", () => {
    const files = walkTsxFiles(path.join(ROOT, "src"));
    const offenders = [];

    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      const lines = source.split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (
          line.includes("hover:bg-brand-hover") &&
          (line.includes("bg-primary") || line.includes("text-primary-foreground"))
        ) {
          offenders.push(`${path.relative(ROOT, file)}:${idx + 1}`);
        }
      });
    }

    assert.deepEqual(
      offenders,
      [],
      `Found bg-primary/text-primary-foreground paired with hover:bg-brand-hover: ${offenders.join(", ")}`
    );
  });
});
