import assert from "node:assert/strict";
import test from "node:test";
import { RUN_ID, cleanup, prisma } from "./_setup.mjs";

const { bookAppointment, getAvailableDates, getAvailableSlots, updateService } = await import("../../src/lib/clinic-db.ts");
const { addIsoDays } = await import("../../src/lib/clinic-time.ts");

test.after(cleanup);

async function makeCatalog(suffix) {
  const edited = await makeService(suffix, "edited");
  const other = await makeService(suffix, "other");
  const doctor = await prisma.doctor.create({
    data: {
      name: RUN_ID + " " + suffix,
      bio: "Integration test clinician",
      specialty: "General dentistry",
      services: { create: [{ serviceId: edited.id }, { serviceId: other.id }] },
    },
  });
  return { edited, other, doctor };
}

function makeService(suffix, kind) {
  return prisma.service.create({
    data: {
      title: [RUN_ID, suffix, kind].join(" "),
      description: "Integration test service",
      durationMinutes: 15,
      image: "/placeholder.svg",
    },
  });
}

function appointment(service, doctor, date, time) {
  return {
    serviceId: service.id,
    doctorId: doctor.id,
    date,
    time,
    durationMinutes: service.durationMinutes,
    patientName: RUN_ID,
    email: RUN_ID + "-duration@example.test",
    phone: "5550100",
  };
}

function quarterHour(index) {
  const hour = String(Math.floor(index / 4)).padStart(2, "0");
  const minute = String((index % 4) * 15).padStart(2, "0");
  return hour + ":" + minute;
}

function createAppointments(rows) {
  return prisma.appointment.createMany({
    data: rows.map((row, index) => ({
      ...row,
      id: [RUN_ID, row.doctorId, String(index).padStart(4, "0")].join("-"),
    })),
  });
}

async function expectRejectedEdit(service) {
  await assert.rejects(updateService(service.id, { durationMinutes: 30 }), { code: "duration_overlap" });
  const stored = await prisma.service.findUniqueOrThrow({ where: { id: service.id } });
  assert.equal(stored.durationMinutes, 15);
}

test("service duration edit checks affected doctor-days past the first 100 rows", async () => {
  const { edited, other, doctor } = await makeCatalog("affected-days");
  const dates = Array.from({ length: 101 }, (_, index) => addIsoDays("2090-01-01", index));
  await createAppointments([
      ...dates.map((date) => appointment(edited, doctor, date, "09:00")),
      appointment(other, doctor, dates.at(-1), "09:15"),
  ]);

  await expectRejectedEdit(edited);
});

test("service duration edit checks every affected row when many share a doctor-day", async () => {
  const { edited, other, doctor } = await makeCatalog("affected-rows");
  const dates = Array.from({ length: 5 }, (_, index) => addIsoDays("2090-01-01", index));
  await createAppointments([
      ...dates.flatMap((date) => Array.from({ length: 20 }, (_, index) =>
        appointment(edited, doctor, date, quarterHour(index * 2))
      )),
      appointment(edited, doctor, dates.at(-1), "12:00"),
      appointment(other, doctor, dates.at(-1), "12:15"),
  ]);

  await expectRejectedEdit(edited);
});

test("service duration edit checks neighboring appointments past the first 500 rows", async () => {
  const { edited, other, doctor } = await makeCatalog("neighbors");
  const dates = Array.from({ length: 10 }, (_, index) => addIsoDays("2090-01-01", index));
  await createAppointments([
      ...dates.map((date) => appointment(edited, doctor, date, "20:00")),
      ...dates.flatMap((date) => Array.from({ length: 50 }, (_, index) =>
        appointment(other, doctor, date, quarterHour(index))
      )),
      appointment(other, doctor, dates.at(-1), "20:15"),
  ]);

  await expectRejectedEdit(edited);
});

function observeDurationVerification(pause, bookingLock) {
  const originalTransaction = prisma.$transaction;
  const originalDescriptor = Object.getOwnPropertyDescriptor(prisma, "$transaction");
  let bookingLockObserved = false;

  Object.defineProperty(prisma, "$transaction", {
    configurable: true,
    value: function (...args) {
      const [callback, ...options] = args;
      if (typeof callback !== "function") return originalTransaction.apply(this, args);

      return originalTransaction.call(this, (tx) => {
        const appointment = tx.appointment;
        const appointmentProxy = new Proxy(appointment, {
          get(delegate, property) {
            const method = Reflect.get(delegate, property, delegate);
            if (property === "findMany") {
              return async (...queryArgs) => {
                const rows = await method.apply(delegate, queryArgs);
                const query = queryArgs[0] ?? {};
                const where = query.where ?? {};
                const batchedVerification = Array.isArray(where.OR) && query.select?.durationMinutes;
                const cappedNeighborScan = Array.isArray(where.doctorId?.in) && Array.isArray(where.date?.in);
                if (!pause.used && (batchedVerification || cappedNeighborScan)) {
                  pause.used = true;
                  pause.kind = batchedVerification ? "batched" : "capped";
                  pause.started.resolve(pause.kind);
                  await pause.release.promise;
                }
                return rows;
              };
            }
            return typeof method === "function" ? method.bind(delegate) : method;
          },
        });

        const transactionProxy = new Proxy(tx, {
          get(target, property) {
            const value = Reflect.get(target, property, target);
            if (property === "appointment") return appointmentProxy;
            if (property === "$executeRaw") {
              return (...rawArgs) => {
                const sql = rawArgs[0]?.join("?") ?? String(rawArgs[0]);
                const query = value.apply(target, rawArgs);
                if (pause.used && !bookingLockObserved && /pg_advisory_xact_lock/.test(sql)) {
                  bookingLockObserved = true;
                  bookingLock.resolve({
                    kind: sql.includes("pg_advisory_xact_lock_shared") ? "service" : "doctor-day",
                  });
                }
                return query;
              };
            }
            return typeof value === "function" ? value.bind(target) : value;
          },
        });

        return callback(transactionProxy);
      }, ...options);
    },
  });

  return () => {
    if (originalDescriptor) Object.defineProperty(prisma, "$transaction", originalDescriptor);
    else delete prisma.$transaction;
  };
}

function minutesOfDay(time) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

test("concurrent duration edit and booking cannot create an overlap", { timeout: 10000 }, async () => {
  const { edited, other, doctor } = await makeCatalog("booking-race");
  const [affectedDate, bookingDate] = await getAvailableDates(edited.id, doctor.id);
  assert.ok(bookingDate, "Scheduling fixture needs two open days");
  const [affectedTime] = await getAvailableSlots(edited.id, doctor.id, affectedDate);
  const bookingSlots = await getAvailableSlots(edited.id, doctor.id, bookingDate);
  const overlapPair = bookingSlots.flatMap((start, index) =>
    bookingSlots.slice(index + 1).map((next) => ({
      start,
      next,
      gap: minutesOfDay(next) - minutesOfDay(start),
    }))
  ).find(({ gap }) => gap > 15 && gap < 60);
  assert.ok(affectedTime, "Scheduling fixture needs an affected service slot");
  assert.ok(overlapPair, "Scheduling fixture needs two slots less than an hour apart");

  await prisma.appointment.create({ data: appointment(edited, doctor, affectedDate, affectedTime) });
  await prisma.appointment.create({ data: appointment(other, doctor, bookingDate, overlapPair.next) });
  assert.ok(
    (await getAvailableSlots(edited.id, doctor.id, bookingDate)).includes(overlapPair.start),
    "The 15-minute booking must fit before the concurrent duration edit"
  );

  const pause = { started: Promise.withResolvers(), release: Promise.withResolvers(), used: false };
  const bookingLock = Promise.withResolvers();
  const restoreTransaction = observeDurationVerification(pause, bookingLock);
  let editing;
  let booking;
  try {
    editing = updateService(edited.id, { durationMinutes: 60 });
    const verificationKind = await pause.started.promise;
    const { durationMinutes: _durationMinutes, ...input } = appointment(
      edited,
      doctor,
      bookingDate,
      overlapPair.start
    );
    booking = bookAppointment(input);
    const lock = await bookingLock.promise;
    if (lock.kind === "doctor-day") await booking;
    pause.release.resolve();

    const [editResult, bookingResult] = await Promise.allSettled([editing, booking]);
    if (verificationKind === "batched") {
      assert.equal(lock.kind, "service", "Booking must wait on the shared service lock during verification");
    }
    assert.notEqual(editResult.status, bookingResult.status, "Exactly one concurrent operation must succeed");
    if (editResult.status === "fulfilled") {
      assert.equal(bookingResult.status, "rejected");
      assert.equal(bookingResult.reason.code, "slot_unavailable");
      assert.equal(editResult.value.durationMinutes, 60);
    } else {
      assert.equal(editResult.reason.code, "duration_overlap");
      assert.equal(bookingResult.status, "fulfilled");
      assert.equal(bookingResult.value.durationMinutes, 15);
    }

    const currentService = await prisma.service.findUniqueOrThrow({ where: { id: edited.id } });
    const appointments = await prisma.appointment.findMany({
      where: { doctorId: doctor.id, date: bookingDate, status: "confirmed" },
      include: { service: { select: { durationMinutes: true } } },
      orderBy: [{ time: "asc" }, { id: "asc" }],
    });
    const ranges = appointments.map((row) => {
      const start = minutesOfDay(row.time);
      const duration = row.serviceId === edited.id
        ? currentService.durationMinutes
        : row.durationMinutes || row.service.durationMinutes;
      return { start, end: start + duration };
    });
    for (let index = 0; index < ranges.length; index += 1) {
      for (let next = index + 1; next < ranges.length; next += 1) {
        assert.ok(
          ranges[index].end <= ranges[next].start || ranges[next].end <= ranges[index].start,
          "Persisted appointments must remain non-overlapping under the current service duration"
        );
      }
    }
  } finally {
    pause.release.resolve();
    restoreTransaction();
    await Promise.allSettled([editing, booking]);
  }
});
