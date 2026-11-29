import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { NextRequest } from "next/server";
import { hashPassword, verifyPassword } from "better-auth/crypto";

const require = createRequire(import.meta.url);
const { POST } = await import("../../src/app/api/admin/accounts/route.ts");
const { auth } = await import("../../src/lib/auth.ts");
const { default: prisma } = await import("../../src/lib/prisma.ts");

function mockAdminAndDb(t, onCreateUser) {
  t.mock.method(auth.api, "getSession", async () => ({
    user: {
      id: "admin-1",
      email: "admin@clinic.test",
      role: "admin",
      name: "Clinic Admin",
      status: "active",
      banned: false,
    },
  }));
  t.mock.method(auth.api, "createUser", async (input) => {
    onCreateUser(input?.body?.password ?? null);
    return {
      user: {
        id: "user-new-1",
        name: input?.body?.name,
        email: input?.body?.email,
      },
    };
  });
  const origUserDesc = Object.getOwnPropertyDescriptor(prisma, "user");
  Object.defineProperty(prisma, "user", {
    configurable: true,
    value: { findUnique: async () => null },
  });
  return () => {
    if (origUserDesc) Object.defineProperty(prisma, "user", origUserDesc);
    else delete prisma.user;
  };
}

test("production POST /api/admin/accounts without password never uses SEED_DEMO_PASSWORD, returns temporaryPassword once with no-store, and works for login", async (t) => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevSeedPass = process.env.SEED_DEMO_PASSWORD;
  let capturedPassword = null;
  const restorePrisma = mockAdminAndDb(t, (pw) => {
    capturedPassword = pw;
  });

  process.env.NODE_ENV = "production";
  process.env.SEED_DEMO_PASSWORD = "SharedDemoPassword123!";

  try {
    const req = new NextRequest("http://127.0.0.1:3000/api/admin/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "New Receptionist",
        email: "new.staff@clinic.test",
        role: "receptionist",
      }),
    });

    const res = await POST(req);
    assert.equal(res.status, 201);
    assert.equal(res.headers.get("cache-control"), "no-store");

    const body = await res.json();
    assert.ok(typeof capturedPassword === "string" && capturedPassword.length >= 16);
    assert.notEqual(
      capturedPassword,
      process.env.SEED_DEMO_PASSWORD,
      "Production account creation must never use SEED_DEMO_PASSWORD",
    );
    assert.equal(body.temporaryPassword, capturedPassword);
    assert.equal("temporaryPassword" in body.account, false);

    // Returned temporaryPassword verifies against Better Auth password hashing used on login.
    const storedHash = await hashPassword(capturedPassword);
    assert.equal(await verifyPassword({ hash: storedHash, password: body.temporaryPassword }), true);
    assert.equal(await verifyPassword({ hash: storedHash, password: "wrong-password" }), false);
  } finally {
    restorePrisma();
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevSeedPass === undefined) delete process.env.SEED_DEMO_PASSWORD;
    else process.env.SEED_DEMO_PASSWORD = prevSeedPass;
  }
});

test("POST /api/admin/accounts with supplied password does not echo temporaryPassword", async (t) => {
  const prevNodeEnv = process.env.NODE_ENV;
  let capturedPassword = null;
  const restorePrisma = mockAdminAndDb(t, (pw) => {
    capturedPassword = pw;
  });

  process.env.NODE_ENV = "production";

  try {
    const req = new NextRequest("http://127.0.0.1:3000/api/admin/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Supplied Password Staff",
        email: "supplied@clinic.test",
        role: "receptionist",
        password: "AdminSuppliedPassword99!",
      }),
    });

    const res = await POST(req);
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(capturedPassword, "AdminSuppliedPassword99!");
    assert.equal("temporaryPassword" in body, false);
  } finally {
    restorePrisma();
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  }
});

test("POST /api/admin/accounts returns the generated password when catalog invalidation fails", async (t) => {
  const previousNodeEnv = process.env.NODE_ENV;
  let generatedPassword;
  const restorePrisma = mockAdminAndDb(t, (password) => {
    generatedPassword = password;
  });
  const cacheError = new Error("catalog cache unavailable");

  try {
    process.env.NODE_ENV = "production";
    const provision = t.mock.fn(async (run) =>
      run({
        doctor: { create: async () => ({ id: "doctor-new-1" }) },
        doctorWorkingHours: { createMany: async () => ({ count: 7 }) },
      }),
    );
    const originalTransaction = Object.getOwnPropertyDescriptor(prisma, "$transaction");
    Object.defineProperty(prisma, "$transaction", { configurable: true, value: provision });
    t.after(() => {
      if (originalTransaction) Object.defineProperty(prisma, "$transaction", originalTransaction);
      else delete prisma.$transaction;
    });
    const invalidate = t.mock.method(require("next/cache"), "revalidateTag", () => {
      throw cacheError;
    });
    const warn = t.mock.method(console, "warn", () => {});
    const request = new NextRequest("http://127.0.0.1:3000/api/admin/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "New Doctor",
        email: "new.doctor@clinic.test",
        role: "doctor",
      }),
    });

    const response = await POST(request);

    assert.equal(provision.mock.callCount(), 1);
    assert.equal(invalidate.mock.callCount(), 1);
    assert.equal(response.status, 201);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.json();
    assert.equal(body.account.role, "doctor");
    assert.ok(generatedPassword);
    assert.equal(body.temporaryPassword, generatedPassword);
    assert.ok(warn.mock.calls.some(({ arguments: args }) => args.includes(cacheError)));
  } finally {
    restorePrisma();
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});
