import test from "node:test";
import assert from "node:assert/strict";
import { toAccountDTO, toDoctorDTO } from "../../src/lib/clinic-mappers.ts";
import {
  getSnapshot,
  hydrateAccounts,
  resetDemo,
  updateAccount,
} from "../../src/data/clinic-repository.ts";

test("toDoctorDTO and toAccountDTO preserve userId and doctorId links across DB records", () => {
  const doctor = toDoctorDTO({
    id: "doc-uuid-1",
    userId: "user-uuid-1",
    name: "Dr. Patrick Jane",
    specialty: "Diagnostic & Restorative",
    bio: "Careful clinician",
    image: "/api/uploads/image/doctors/abc.webp",
    serviceIds: ["service-1"],
  });
  assert.equal(doctor.userId, "user-uuid-1");
  assert.equal(doctor.image, "/api/uploads/image/doctors/abc.webp");

  const account = toAccountDTO({
    id: "user-uuid-1",
    name: "Dr. Patrick Jane",
    email: "patrick@example.com",
    phone: "+20 10 1111 2222",
    role: "doctor",
    status: "active",
    createdAt: new Date("2026-11-23T00:00:00.000Z"),
    doctorProfile: {
      id: "doc-uuid-1",
      specialty: "Diagnostic & Restorative",
      bio: "Careful clinician",
      image: "/api/uploads/image/doctors/abc.webp",
      services: [{ serviceId: "service-1" }],
    },
  });

  assert.equal(account.doctorId, "doc-uuid-1");
  assert.equal(account.specialty, "Diagnostic & Restorative");
  assert.deepEqual(account.serviceIds, ["service-1"]);
});

test("hydrateAccounts loads DB accounts and updateAccount patches snapshot state", async () => {
  resetDemo();
  const originalWindow = globalThis.window;
  const originalFetch = globalThis.fetch;

  const dbAccounts = [
    {
      id: "user-patrick",
      doctorId: "doc-patrick",
      name: "Dr Patrick jane",
      email: "patrick.jane@example.com",
      phone: "+20 10 9999 0000",
      role: "doctor",
      status: "active",
      specialty: "Cosmetic Dentistry",
      createdAt: "2026-11-23",
    },
    {
      id: "user-rec-1",
      name: "Nadia Frontdesk",
      email: "nadia@example.com",
      phone: "+20 10 8888 7777",
      role: "receptionist",
      status: "active",
      createdAt: "2026-11-23",
    },
  ];

  globalThis.window = {};
  globalThis.fetch = async (url, init = {}) => {
    if (url === "/api/admin/accounts" && (!init.method || init.method === "GET")) {
      return new Response(JSON.stringify({ accounts: dbAccounts }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url === "/api/admin/accounts/user-rec-1" && init.method === "PATCH") {
      const body = JSON.parse(String(init.body || "{}"));
      return new Response(
        JSON.stringify({
          account: {
            ...dbAccounts[1],
            name: body.name ?? dbAccounts[1].name,
            phone: body.phone ?? dbAccounts[1].phone,
            status: body.status ?? dbAccounts[1].status,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
  };

  try {
    await hydrateAccounts();
    assert.deepEqual(
      getSnapshot().accounts.map((a) => a.name),
      ["Dr Patrick jane", "Nadia Frontdesk"]
    );

    const updated = await updateAccount("user-rec-1", {
      name: "Nadia Updated",
      status: "inactive",
    });
    assert.equal(updated.name, "Nadia Updated");
    assert.equal(updated.status, "inactive");
    assert.equal(
      getSnapshot().accounts.find((a) => a.id === "user-rec-1")?.name,
      "Nadia Updated"
    );
  } finally {
    globalThis.window = originalWindow;
    globalThis.fetch = originalFetch;
    resetDemo();
  }
});
