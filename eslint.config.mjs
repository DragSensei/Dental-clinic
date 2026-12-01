import { readFileSync } from "node:fs";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import boundaries from "eslint-plugin-boundaries";

const qualityConfig = JSON.parse(
  readFileSync(new URL("./quality.config.json", import.meta.url), "utf8")
);
const credentialOwners = Array.isArray(qualityConfig?.security?.credentialOwners)
  ? qualityConfig.security.credentialOwners
  : [];
const canonicalTimeModules = Array.isArray(qualityConfig?.time?.canonicalModules)
  ? qualityConfig.time.canonicalModules
  : [];

const credentialSyntaxRules = [
  {
    selector:
      "CallExpression[callee.property.name=/^(?:update|updateMany|upsert)$/][callee.object.property.name=/^(?:account|user)$/] Property[key.name=/^(?:password|passwordHash|hashedPassword)$/]",
    message:
      "Direct account/user credential writes belong strictly in registered credential owners (src/lib/auth.ts or src/server/clinic-db/catalog.ts) with atomic session revocation.",
  },
];

const canonicalTimeSyntaxRules = [
  {
    selector: "CallExpression[callee.property.name=/^(?:setUTCHours|getUTCDay|setUTCDate)$/]",
    message:
      "Use canonical Africa/Cairo calendar helpers from src/lib/clinic-time.ts (getCairoTodayIso, addIsoDays, getIsoDayOfWeek) instead of ad-hoc UTC Date methods.",
  },
  {
    selector:
      "CallExpression[callee.property.name='slice'][callee.object.callee.property.name='toISOString'][arguments.0.value=0][arguments.1.value=10]",
    message:
      "Use formatCairoIsoDate, getCairoTodayIso, or isValidIsoCalendarDate from src/lib/clinic-time.ts instead of .toISOString().slice(0, 10).",
  },
  {
    selector:
      "CallExpression[callee.property.name='split'][callee.object.callee.property.name='toISOString'][arguments.0.value='T']",
    message:
      "Use formatCairoIsoDate or getCairoTodayIso from src/lib/clinic-time.ts instead of .toISOString().split('T').",
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    plugins: { boundaries },
    settings: {
      "import/ignore": ["node_modules", "[/\\\\]src[/\\\\]generated[/\\\\]"],
      "boundaries/elements": [
        { type: "app", pattern: "src/app/**" },
        {
          type: "feature",
          pattern: "src/features/*/**",
          capture: ["featureName"],
        },
        { type: "server", pattern: "src/server/**" },
        { type: "server", pattern: "src/generated/**" },
        { type: "server", pattern: "src/lib/prisma.ts", mode: "full" },
        { type: "server", pattern: "src/lib/clinic-db.ts", mode: "full" },
        { type: "server", pattern: "src/lib/auth.ts", mode: "full" },
        { type: "server", pattern: "src/lib/authz.ts", mode: "full" },
        { type: "server", pattern: "src/lib/http.ts", mode: "full" },
        { type: "server", pattern: "src/lib/rate-limit.ts", mode: "full" },
        { type: "mock-bridge", pattern: "src/data/clinic-repository.ts", mode: "full" },
        { type: "mock-bridge", pattern: "src/server/public-catalog.ts", mode: "full" },
        { type: "mock-bridge", pattern: "src/data/mock/localized-copy.ts", mode: "full" },
        { type: "mock", pattern: "src/data/mock/catalog.ts", mode: "full" },
        { type: "shared", pattern: "src/components/**" },
        { type: "shared", pattern: "src/lib/**" },
        { type: "shared", pattern: "src/data/**" },
        { type: "shared", pattern: "src/i18n/**" },
        { type: "shared", pattern: "src/types/**" },
      ],
    },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "no-empty": ["error", { allowEmptyCatch: false }],
      "@next/next/no-async-client-component": "error",
      "jsx-a11y/alt-text": "error",
      "jsx-a11y/aria-props": "error",
      "jsx-a11y/aria-proptypes": "error",
      "jsx-a11y/aria-unsupported-elements": "error",
      "jsx-a11y/role-has-required-aria-props": "error",
      "jsx-a11y/role-supports-aria-props": "error",
      "jsx-a11y/aria-role": ["error", { ignoreNonDOM: true }],
      "boundaries/element-types": [
        "error",
        {
          default: "disallow",
          rules: [
            {
              from: "app",
              allow: ["app", "feature", "shared", "server", "mock-bridge"],
            },
            {
              from: "feature",
              allow: [
                "shared",
                "server",
                "mock-bridge",
                ["feature", { featureName: "${from.featureName}" }],
              ],
            },
            {
              from: "server",
              allow: ["server", "shared", "mock-bridge"],
            },
            {
              from: "shared",
              allow: ["shared", "mock-bridge"],
            },
            {
              from: "mock-bridge",
              allow: ["mock", "shared", "server"],
            },
            {
              from: "mock",
              allow: ["mock", "shared"],
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx,js,mjs}"],
    ignores: [
      ...credentialOwners,
      "**/*.test.*",
      "**/*.spec.*",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "better-auth/crypto",
              importNames: ["hashPassword"],
              message:
                "Password hashing and credential mutations belong strictly in registered credential owners (quality.config.json security.credentialOwners).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx,js,mjs}"],
    ignores: [
      ...credentialOwners,
      ...canonicalTimeModules,
      "src/data/mock/**",
      "**/*.test.*",
      "**/*.spec.*",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...credentialSyntaxRules,
        ...canonicalTimeSyntaxRules,
      ],
    },
  },
  {
    files: credentialOwners,
    rules: {
      "no-restricted-syntax": ["error", ...canonicalTimeSyntaxRules],
    },
  },
  {
    files: canonicalTimeModules,
    rules: {
      "no-restricted-syntax": ["error", ...credentialSyntaxRules],
    },
  },
  {
    files: [
      "src/features/admin/**/*.tsx",
      "src/features/doctor/**/*.tsx",
      "src/features/receptionist/**/*.tsx",
      "src/features/patient/**/*.tsx",
      "src/components/shared/appointment-history-view.tsx",
    ],
    ignores: ["src/features/admin/admin-demo-gate.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "JSXAttribute[name.name='className'] Literal[value=/\\bmax-w-(?:3xl|4xl|5xl|6xl|7xl|screen-xl|screen-2xl)\\b/]",
          message:
            "Dashboard views must use full width (`w-full`) inside `<main>` instead of container `max-w-{3xl..7xl}` caps that leave right-side whitespace.",
        },
        {
          selector:
            "JSXAttribute[name.name='className'] TemplateElement[value.raw=/\\bmax-w-(?:3xl|4xl|5xl|6xl|7xl|screen-xl|screen-2xl)\\b/]",
          message:
            "Dashboard views must use full width (`w-full`) inside `<main>` instead of container `max-w-{3xl..7xl}` caps that leave right-side whitespace.",
        },
        {
          selector:
            "JSXOpeningElement[name.name=/^(?:Panel|Card|Skeleton)$/] JSXAttribute[name.name='className'] Literal[value=/\\bmax-w-(?:lg|xl|2xl|3xl|4xl|5xl|6xl|7xl)\\b/]",
          message:
            "Dashboard Panel/Card/Skeleton containers must fill available width instead of capping with `max-w-{lg..7xl}`.",
        },
        {
          selector:
            "JSXOpeningElement[name.name=/^(?:Panel|Card|Skeleton)$/] JSXAttribute[name.name='className'] TemplateElement[value.raw=/\\bmax-w-(?:lg|xl|2xl|3xl|4xl|5xl|6xl|7xl)\\b/]",
          message:
            "Dashboard Panel/Card/Skeleton containers must fill available width instead of capping with `max-w-{lg..7xl}`.",
        },
        ...credentialSyntaxRules,
        ...canonicalTimeSyntaxRules,
      ],
    },
  },
  // Run import/no-cycle in CI only (local commits stay fast), scoped to src/ with SCC enabled for O(1) cross-SCC checks at full depth.
  ...(process.env.CI
    ? [
        {
          files: ["src/**/*.{ts,tsx}"],
          rules: {
            "import/no-cycle": ["error", { ignoreExternal: true }],
          },
        },
      ]
    : []),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    ".audit/**",
    ".agent-workflows/**",
    "src/generated/**",
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
