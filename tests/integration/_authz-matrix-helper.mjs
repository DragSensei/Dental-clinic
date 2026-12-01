import fs from "node:fs";
import path from "node:path";

const DEFAULT_IDENTIFIERS = [
  "email",
  "patientEmail",
  "patientId",
  "userId",
  "doctorId",
  "appointmentId",
  "invoiceId",
];
const DEFAULT_IGNORE_ROUTES = ["/api/health", "/api/auth/[...all]", "/api/dev/demo-login"];

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function loadAuthzMatrixConfig(projectDir) {
  const configPath = path.join(path.resolve(projectDir), "quality.config.json");
  const raw = fs.existsSync(configPath) ? JSON.parse(fs.readFileSync(configPath, "utf8")) : {};
  const section = raw?.authzMatrix && typeof raw.authzMatrix === "object" ? raw.authzMatrix : {};
  return {
    identifiers:
      Array.isArray(section.identifiers) && section.identifiers.length > 0
        ? section.identifiers
        : DEFAULT_IDENTIFIERS,
    ignoreRoutes: Array.isArray(section.ignoreRoutes) ? section.ignoreRoutes : DEFAULT_IGNORE_ROUTES,
    ignoreHandlers: new Set(Array.isArray(section.ignoreHandlers) ? section.ignoreHandlers : []),
  };
}

function listRouteFiles(apiDir) {
  if (!fs.existsSync(apiDir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(apiDir, { withFileTypes: true })) {
    const full = path.join(apiDir, entry.name);
    if (entry.isDirectory()) results.push(...listRouteFiles(full));
    else if (/^route\.(ts|tsx|js|mjs)$/.test(entry.name)) results.push(full);
  }
  return results.sort();
}

function extractHandlerBodies(sourceText) {
  const handlers = [];
  const declRe =
    /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\s*\(|export\s+const\s+(GET|POST|PUT|PATCH|DELETE)\s*=/g;
  let match;
  while ((match = declRe.exec(sourceText)) !== null) {
    const method = match[1] || match[2];
    const startIdx = match.index;
    let searchFrom;
    if (match[1]) {
      let parenDepth = 1;
      let i = declRe.lastIndex;
      while (i < sourceText.length && parenDepth > 0) {
        if (sourceText[i] === "(") parenDepth += 1;
        else if (sourceText[i] === ")") parenDepth -= 1;
        i += 1;
      }
      searchFrom = sourceText.indexOf("{", i);
    } else {
      const arrowIdx = sourceText.indexOf("=>", declRe.lastIndex);
      searchFrom = arrowIdx === -1 ? -1 : sourceText.indexOf("{", arrowIdx);
    }
    if (searchFrom === -1) continue;

    let depth = 0;
    let endIdx = searchFrom;
    let quote = null;
    let inCharClass = false;
    let prevNonWs = "";
    for (let i = searchFrom; i < sourceText.length; i++) {
      const ch = sourceText[i];
      const next = sourceText[i + 1];
      if (quote === "//") {
        if (ch === "\n") {
          quote = null;
          prevNonWs = "\n";
        }
        continue;
      }
      if (quote === "/*") {
        if (ch === "*" && next === "/") {
          quote = null;
          i += 1;
        }
        continue;
      }
      if (quote === "/") {
        if (ch === "\\") {
          i += 1;
          continue;
        }
        if (ch === "[") {
          inCharClass = true;
          continue;
        }
        if (ch === "]" && inCharClass) {
          inCharClass = false;
          continue;
        }
        if (ch === "/" && !inCharClass) {
          quote = null;
          prevNonWs = "/";
        }
        continue;
      }
      if (quote) {
        if (ch === "\\") {
          i += 1;
          continue;
        }
        if (ch === quote) {
          quote = null;
          prevNonWs = ch;
        }
        continue;
      }
      if (ch === "/" && next === "/") {
        quote = "//";
        i += 1;
        continue;
      }
      if (ch === "/" && next === "*") {
        quote = "/*";
        i += 1;
        continue;
      }
      if (ch === "/" && "=(,:![!&|?{};\n".includes(prevNonWs)) {
        quote = "/";
        inCharClass = false;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") {
        quote = ch;
        continue;
      }
      if (!/\s/.test(ch)) prevNonWs = ch;
      if (ch === "{") depth += 1;
      else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          endIdx = i + 1;
          break;
        }
      }
    }
    handlers.push({
      method,
      signature: sourceText.slice(startIdx, searchFrom),
      body: sourceText.slice(startIdx, endIdx),
    });
  }
  return handlers;
}

export function discoverOwnerIdentifierRoutes(projectDir) {
  const resolvedRoot = path.resolve(projectDir);
  const config = loadAuthzMatrixConfig(resolvedRoot);
  const apiDir = path.join(resolvedRoot, "src", "app", "api");
  const idAlt = config.identifiers.map(escapeRegex).join("|");
  const paramNames = ["id", ...config.identifiers].map(escapeRegex).join("|");

  const discovered = [];
  for (const routeFile of listRouteFiles(apiDir)) {
    const sourceText = fs.readFileSync(routeFile, "utf8");
    if (/export\s+const\s+PUBLIC_ROUTE\s*=/.test(sourceText)) continue;
    const relDir = path.relative(apiDir, path.dirname(routeFile)).replace(/\\/g, "/");
    const route = relDir ? `/api/${relDir}` : "/api";
    if (config.ignoreRoutes.includes(route)) continue;

    for (const handler of extractHandlerBodies(sourceText)) {
      const key = `${handler.method} ${route}`;
      if (config.ignoreHandlers.has(key)) continue;
      if (/requireRole\s*\([^)]*\[\s*["']admin["']\s*\]\s*\)/.test(handler.body)) continue;

      const readsParam = new RegExp(
        `(?:await\\s+(?:\\w+\\.)?params\\b|\\bparams\\.(?:${paramNames})\\b)`
      ).test(handler.body);
      const readsQueryOrForm = new RegExp(
        `(?:searchParams|sp|query|formData)\\s*\\.get\\(\\s*["'](${idAlt})["']\\s*\\)`
      ).test(handler.body);
      const readsBodyMember = new RegExp(
        `\\b(?:body|parsed|input|data|payload|raw)\\.(${idAlt})\\b`
      ).test(handler.body);
      const readsBodyIn = new RegExp(
        `["'](${idAlt})["']\\s+in\\s+(?:body|parsed|input|data|payload|raw)\\b`
      ).test(handler.body);
      const readsBodyDestruct = new RegExp(
        `\\{\\s*[^}]*\\b(${idAlt})\\b[^}]*\\}\\s*=\\s*(?:body|parsed|input|data|payload|raw|await\\s+\\w+\\.json\\(\\))`
      ).test(handler.body);

      if (readsParam || readsQueryOrForm || readsBodyMember || readsBodyIn || readsBodyDestruct) {
        discovered.push({
          key,
          method: handler.method,
          route,
          file: path.relative(resolvedRoot, routeFile).replace(/\\/g, "/"),
        });
      }
    }
  }
  return discovered;
}
