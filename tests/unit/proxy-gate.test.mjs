import test from "node:test";
import assert from "node:assert/strict";
import { decideGate, getRoleHome } from "../../src/proxy.ts";
import { isActiveSessionUser, parseSessionUser, HttpError } from "../../src/lib/authz.ts";

test("getRoleHome returns canonical overview route per role", () => {
  assert.equal(getRoleHome("admin"), "/admin/overview");
  assert.equal(getRoleHome("doctor"), "/doctor/overview");
  assert.equal(getRoleHome("receptionist"), "/receptionist/overview");
  assert.equal(getRoleHome("patient"), "/patient/overview");
});

test("decideGate matrix for logged-out visitor (null role)", () => {
  assert.deepEqual(decideGate("/admin", null), { kind: "notFound" });
  assert.deepEqual(decideGate("/admin/overview", null), { kind: "notFound" });
  assert.deepEqual(decideGate("/doctor", null), { kind: "notFound" });
  assert.deepEqual(decideGate("/doctor/overview", null), { kind: "notFound" });
  assert.deepEqual(decideGate("/receptionist", null), { kind: "notFound" });
  assert.deepEqual(decideGate("/receptionist/overview", null), { kind: "notFound" });
  assert.deepEqual(decideGate("/patient", null), { kind: "notFound" });
  assert.deepEqual(decideGate("/patient/overview", null), { kind: "notFound" });
  assert.deepEqual(decideGate("/admin/login", null), { kind: "redirect", to: "/login" });
  assert.deepEqual(decideGate("/login", null), { kind: "next" });
  assert.deepEqual(decideGate("/book", null), { kind: "next" });
});

test("decideGate matrix for patient role", () => {
  assert.deepEqual(decideGate("/admin", "patient"), { kind: "notFound" });
  assert.deepEqual(decideGate("/admin/overview", "patient"), { kind: "notFound" });
  assert.deepEqual(decideGate("/doctor", "patient"), { kind: "notFound" });
  assert.deepEqual(decideGate("/doctor/overview", "patient"), { kind: "notFound" });
  assert.deepEqual(decideGate("/receptionist", "patient"), { kind: "notFound" });
  assert.deepEqual(decideGate("/receptionist/overview", "patient"), { kind: "notFound" });
  assert.deepEqual(decideGate("/patient", "patient"), { kind: "next" });
  assert.deepEqual(decideGate("/patient/overview", "patient"), { kind: "next" });
  assert.deepEqual(decideGate("/admin/login", "patient"), { kind: "redirect", to: "/patient/overview" });
  assert.deepEqual(decideGate("/login", "patient"), { kind: "redirect", to: "/patient/overview" });
});

test("decideGate matrix for doctor role", () => {
  assert.deepEqual(decideGate("/admin", "doctor"), { kind: "notFound" });
  assert.deepEqual(decideGate("/admin/overview", "doctor"), { kind: "notFound" });
  assert.deepEqual(decideGate("/doctor", "doctor"), { kind: "next" });
  assert.deepEqual(decideGate("/doctor/overview", "doctor"), { kind: "next" });
  assert.deepEqual(decideGate("/receptionist", "doctor"), { kind: "notFound" });
  assert.deepEqual(decideGate("/receptionist/overview", "doctor"), { kind: "notFound" });
  assert.deepEqual(decideGate("/patient/overview", "doctor"), { kind: "notFound" });
  assert.deepEqual(decideGate("/admin/login", "doctor"), { kind: "redirect", to: "/doctor/overview" });
  assert.deepEqual(decideGate("/login", "doctor"), { kind: "redirect", to: "/doctor/overview" });
});

test("decideGate matrix for receptionist role", () => {
  assert.deepEqual(decideGate("/admin", "receptionist"), { kind: "notFound" });
  assert.deepEqual(decideGate("/admin/overview", "receptionist"), { kind: "notFound" });
  assert.deepEqual(decideGate("/doctor", "receptionist"), { kind: "notFound" });
  assert.deepEqual(decideGate("/doctor/overview", "receptionist"), { kind: "notFound" });
  assert.deepEqual(decideGate("/receptionist", "receptionist"), { kind: "next" });
  assert.deepEqual(decideGate("/receptionist/overview", "receptionist"), { kind: "next" });
  assert.deepEqual(decideGate("/patient/overview", "receptionist"), { kind: "notFound" });
  assert.deepEqual(decideGate("/admin/login", "receptionist"), { kind: "redirect", to: "/receptionist/overview" });
  assert.deepEqual(decideGate("/login", "receptionist"), { kind: "redirect", to: "/receptionist/overview" });
});

test("decideGate matrix for admin role", () => {
  assert.deepEqual(decideGate("/admin", "admin"), { kind: "notFound" });
  assert.deepEqual(decideGate("/admin/overview", "admin"), { kind: "next" });
  assert.deepEqual(decideGate("/receptionist", "admin"), { kind: "next" });
  assert.deepEqual(decideGate("/receptionist/overview", "admin"), { kind: "next" });
  assert.deepEqual(decideGate("/doctor", "admin"), { kind: "notFound" });
  assert.deepEqual(decideGate("/doctor/overview", "admin"), { kind: "notFound" });
  assert.deepEqual(decideGate("/patient/overview", "admin"), { kind: "notFound" });
  assert.deepEqual(decideGate("/admin/login", "admin"), { kind: "redirect", to: "/admin/overview" });
  assert.deepEqual(decideGate("/login", "admin"), { kind: "redirect", to: "/admin/overview" });
});

test("isActiveSessionUser rejects missing, banned, and inactive users", () => {
  assert.equal(isActiveSessionUser(undefined), false);
  assert.equal(isActiveSessionUser(null), false);
  assert.equal(isActiveSessionUser({ role: "patient" }), true);
  assert.equal(isActiveSessionUser({ role: "receptionist", status: "active" }), true);
  assert.equal(isActiveSessionUser({ role: "admin", status: "active", banned: false }), true);
  assert.equal(isActiveSessionUser({ role: "admin", banned: true }), false);
  assert.equal(isActiveSessionUser({ role: "doctor", status: "inactive" }), false);
});

test("parseSessionUser returns null when unauthenticated, normalizes active users, and throws 401 for banned/inactive sessions", () => {
  assert.equal(parseSessionUser(undefined), null);
  assert.equal(parseSessionUser(null), null);

  assert.deepEqual(
    parseSessionUser({
      id: "u-1",
      email: "  Mariam.A@Example.com ",
      role: "unknown-role",
      name: "Mariam",
    }),
    {
      id: "u-1",
      email: "mariam.a@example.com",
      role: "patient",
      name: "Mariam",
    }
  );

  assert.throws(
    () => parseSessionUser({ id: "u-2", email: "b@example.com", role: "patient", banned: true }),
    (err) => err instanceof HttpError && err.status === 401 && err.code === "unauthenticated"
  );
  assert.throws(
    () => parseSessionUser({ id: "u-3", email: "c@example.com", role: "doctor", status: "inactive" }),
    (err) => err instanceof HttpError && err.status === 401 && err.code === "unauthenticated"
  );
});
