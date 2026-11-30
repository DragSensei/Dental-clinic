import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

const { GET: getClinic } = await import("../../src/app/api/clinic/route.ts");
const { GET: getHealth } = await import("../../src/app/api/health/route.ts");
const { GET: getAvailability } = await import("../../src/app/api/availability/route.ts");
const { PATCH: patchService } = await import("../../src/app/api/admin/services/[id]/route.ts");
const { auth } = await import("../../src/lib/auth.ts");
const { default: prisma } = await import("../../src/lib/prisma.ts");
const { clearPublicCachesForTest } = await import("../../src/server/public-cache.ts");
const { findPublicDoctorById, findPublicServiceById, loadPublicCatalog } =
  await import("../../src/server/public-catalog.ts");
const { generateMetadata: serviceMetadata } = await import("../../src/app/(site)/services/[id]/page.tsx");
const { generateMetadata: doctorMetadata } = await import("../../src/app/(site)/doctors/[id]/page.tsx");

function mockProps(target, overrides) {
  const saved = new Map();
  for (const [key, value] of Object.entries(overrides)) {
    saved.set(key, Object.getOwnPropertyDescriptor(target, key));
    Object.defineProperty(target, key, { configurable: true, value });
  }
  return () => {
    for (const [key, desc] of saved.entries()) {
      if (desc) Object.defineProperty(target, key, desc);
      else delete target[key];
    }
  };
}

test("/api/clinic caches catalog and invalidates on admin service update", async (t) => {
  clearPublicCachesForTest();
  let serviceQueries = 0;
  let doctorQueries = 0;

  t.mock.method(auth.api, "getSession", async () => ({
    user: { id: "admin-1", email: "admin@clinic.test", role: "admin", name: "Admin", status: "active", banned: false },
  }));

  const restore = mockProps(prisma, {
    service: {
      findMany: async () => {
        serviceQueries += 1;
        return [{ id: "svc-1", title: "Cleaning", description: "Desc", durationMinutes: 30, category: "Preventive", image: "/img.png" }];
      },
      findUnique: async () => ({ id: "svc-1", title: "Cleaning", description: "Desc", durationMinutes: 30, category: "Preventive", image: "/img.png" }),
      update: async () => ({ id: "svc-1", title: "Cleaning Pro", description: "Desc", durationMinutes: 30, category: "Preventive", image: "/img.png" }),
    },
    doctor: {
      findMany: async () => {
        doctorQueries += 1;
        return [];
      },
    },
    clinicWorkingHours: { findMany: async () => [] },
    clinicSettings: { findUnique: async () => null },
    appointment: { groupBy: async () => [] },
    $transaction: async (fn) => fn(prisma),
    $executeRaw: async () => 0,
  });

  try {
    const r1 = await getClinic();
    assert.equal(r1.status, 200);
    assert.equal(serviceQueries, 1);
    assert.equal(doctorQueries, 1);

    // Second request must hit cache and not query DB.
    const r2 = await getClinic();
    assert.equal(r2.status, 200);
    assert.equal(serviceQueries, 1);
    assert.equal(doctorQueries, 1);

    // Admin update must invalidate the clinic catalog cache tag.
    const adminReq = new NextRequest("http://127.0.0.1:3000/api/admin/services/svc-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Cleaning Pro" }),
    });
    const adminRes = await patchService(adminReq, { params: Promise.resolve({ id: "svc-1" }) });
    assert.equal(adminRes.status, 200);

    const r3 = await getClinic();
    assert.equal(r3.status, 200);
    assert.equal(serviceQueries, 2);
    assert.equal(doctorQueries, 2);
  } finally {
    restore();
    clearPublicCachesForTest();
  }
});

test("public detail and metadata resolve real IDs outside the listing page", async () => {
  const service = {
    id: "real-service",
    title: "Live Service",
    description: "Live service description",
    durationMinutes: 30,
    category: "Preventive",
    image: "/service.png",
  };
  const doctor = {
    id: "real-doctor",
    name: "Dr Live",
    specialty: "Dentistry",
    bio: "Live doctor biography",
    services: [{ serviceId: service.id }],
    workingHours: [],
  };
  const restore = mockProps(prisma, {
    service: {
      findUnique: async ({ where }) => where.id === service.id ? service : null,
      findFirst: async () => ({ id: "first-service" }),
      findMany: async () => [{ ...service, id: "first-service" }],
    },
    doctor: {
      findUnique: async ({ where }) => where.id === doctor.id ? doctor : null,
      findFirst: async () => ({ id: "first-doctor" }),
      findMany: async () => [{ ...doctor, id: "first-doctor" }],
    },
  });
  const params = (id) => ({ params: Promise.resolve({ id }) });

  try {
    assert.equal((await findPublicServiceById(service.id)).service?.id, service.id);
    assert.equal((await findPublicDoctorById(doctor.id)).doctor?.id, doctor.id);
    assert.equal((await serviceMetadata(params(service.id))).description, service.description);
    assert.equal((await doctorMetadata(params(doctor.id))).description, doctor.bio);
    assert.equal((await findPublicServiceById("service-1")).service, null);
    assert.equal((await findPublicDoctorById("doctor-1")).doctor, null);
    assert.notEqual((await serviceMetadata(params("missing"))).description, service.description);
    assert.notEqual((await doctorMetadata(params("missing"))).description, doctor.bio);
  } finally {
    restore();
  }
});

test("empty public detail falls back while the clinic API still returns empty collections", async () => {
  clearPublicCachesForTest();
  const empty = {
    findMany: async () => [],
    findUnique: async () => null,
    findFirst: async () => null,
  };
  const restore = mockProps(prisma, {
    service: empty,
    doctor: empty,
    clinicWorkingHours: { findMany: async () => [] },
    clinicSettings: { findUnique: async () => null },
  });
  try {
    const catalog = await loadPublicCatalog();
    assert.ok(catalog.services.length > 0);
    assert.ok(catalog.doctors.length > 0);
    assert.equal((await findPublicServiceById(catalog.services[0].id)).service?.id, catalog.services[0].id);
    assert.equal((await findPublicDoctorById(catalog.doctors[0].id)).doctor?.id, catalog.doctors[0].id);
    assert.equal((await findPublicServiceById("missing")).service, null);
    assert.equal((await findPublicDoctorById("missing")).doctor, null);
    const response = await getClinic();
    assert.equal(response.status, 200);
    const json = await response.json();
    assert.deepEqual(json.services, []);
    assert.deepEqual(json.doctors, []);
  } finally {
    restore();
    clearPublicCachesForTest();
  }
});

test("/api/health caches DB health check for ~10s across repeated hits", async () => {
  clearPublicCachesForTest();
  let dbHits = 0;

  const restore = mockProps(prisma, {
    service: {
      count: async () => {
        dbHits += 1;
        return 7;
      },
    },
  });

  try {
    const r1 = await getHealth();
    assert.equal(r1.status, 200);
    assert.equal((await r1.json()).status, "healthy");
    assert.equal(dbHits, 1);

    const r2 = await getHealth();
    const r3 = await getHealth();
    assert.equal(r2.status, 200);
    assert.equal(r3.status, 200);
    assert.equal(dbHits, 1);
  } finally {
    restore();
    clearPublicCachesForTest();
  }
});

test("/api/availability caches per (doctorId, serviceId, date) for ~30s", async () => {
  clearPublicCachesForTest();
  let slotQueries = 0;
  const isoInDays = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const date1 = isoInDays(2);
  const date2 = isoInDays(3);

  const restore = mockProps(prisma, {
    service: {
      findUnique: async () => ({ id: "svc-1", durationMinutes: 30 }),
    },
    doctor: {
      findUnique: async () => ({
        id: "doc-1",
        status: "active",
        services: [{ serviceId: "svc-1" }],
        workingHours: [],
      }),
    },
    clinicWorkingHours: {
      findMany: async () =>
        [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          dayOfWeek,
          isClosed: false,
          startTime: "09:00",
          endTime: "12:00",
          slotIntervalMinutes: 30,
        })),
    },
    appointment: {
      findMany: async () => {
        slotQueries += 1;
        return [];
      },
    },
  });

  try {
    const reqA1 = new NextRequest(`http://127.0.0.1:3000/api/availability?serviceId=svc-1&doctorId=doc-1&date=${date1}`);
    const reqA2 = new NextRequest(`http://127.0.0.1:3000/api/availability?serviceId=svc-1&doctorId=doc-1&date=${date1}`);
    const reqB = new NextRequest(`http://127.0.0.1:3000/api/availability?serviceId=svc-1&doctorId=doc-1&date=${date2}`);

    const r1 = await getAvailability(reqA1);
    assert.equal(r1.status, 200);
    assert.equal(slotQueries, 1);

    const r2 = await getAvailability(reqA2);
    assert.equal(r2.status, 200);
    assert.equal(slotQueries, 1);

    // Different date key must miss cache and query DB once.
    const r3 = await getAvailability(reqB);
    assert.equal(r3.status, 200);
    assert.equal(slotQueries, 2);
  } finally {
    restore();
    clearPublicCachesForTest();
  }
});
