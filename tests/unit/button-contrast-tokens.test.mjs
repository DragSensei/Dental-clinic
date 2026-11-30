import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import axe from "axe-core";

const ROOT = process.cwd();
const { Color, getContrast } = axe.commons.color;

function extractBlock(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\n\\}`));
  assert.ok(match, `Expected CSS block for ${selector} in globals.css`);
  return match[1];
}

function declarations(block) {
  return [...block.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value]);
}

function resolveToken(tokens, name, seen = new Set()) {
  assert.ok(!seen.has(name), `Circular color token ${name}`);
  assert.ok(tokens.has(name), `Missing color token ${name}`);
  seen.add(name);
  const value = tokens.get(name);
  const alias = value.match(/^var\((--[\w-]+)\)$/);
  return alias ? resolveToken(tokens, alias[1], seen) : value;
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

describe("button and link contrast tokens", () => {
  it("resolves foreground and background tokens to WCAG AA color pairs in both themes", () => {
    const css = fs.readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");
    const light = declarations(extractBlock(css, ":root"));
    const dark = declarations(extractBlock(css, ".dark"));

    for (const [mode, tokens] of [
      ["light", new Map(light)],
      ["dark", new Map([...light, ...dark])],
    ]) {
      const color = (name) => new Color().parseString(resolveToken(tokens, name));
      for (const name of ["--action", "--primary"]) {
        assert.equal(resolveToken(tokens, name), resolveToken(tokens, "--brand-primary"), `${mode}: ${name}`);
      }
      for (const [foreground, background] of [
        ["--primary-foreground", "--primary"],
        ["--primary-foreground", "--action-hover"],
        ["--action-foreground", "--action"],
        ["--brand-link", "--background"],
        ["--brand-primary", "--brand-subtle"],
        ...(mode === "light" ? [["--destructive", "--muted"]] : []),
      ]) {
        const ratio = getContrast(color(background), color(foreground));
        assert.ok(ratio >= 4.5, `${mode}: ${foreground} on ${background} has ${ratio.toFixed(2)}:1 contrast`);
      }
    }
  });

  it("does not interpolate the shared button foreground and background between themes", () => {
    const button = fs.readFileSync(path.join(ROOT, "src/components/ui/button.tsx"), "utf8");
    assert.doesNotMatch(button, /\btransition-(?:all|colors)\b/);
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
