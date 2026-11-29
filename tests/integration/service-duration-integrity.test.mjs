import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { RUN_ID, cleanup, prisma } from "./_setup.mjs";

const { bookAppointment, getAvailableDates, updateService } = await import("../../src/lib/clinic-db.ts");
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

async function until(read) {
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    const result = await read();
    if (result) return result;
    await delay(10);
  }
  assert.fail("The concurrent scheduling operation did not reach its expected lock state");
}

test("booking on a new day uses the service duration after a concurrent edit", async () => {
  const { edited, doctor } = await makeCatalog("booking-race");
  const [affectedDate, bookingDate] = await getAvailableDates(edited.id, doctor.id);
  assert.ok(bookingDate, "Scheduling fixture needs two open days");
  await prisma.appointment.create({ data: appointment(edited, doctor, affectedDate, "09:00") });

  const dayKey = doctor.id + ":" + affectedDate;
  const locked = Promise.withResolvers();
  const release = Promise.withResolvers();
  const blocker = prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${dayKey}))`;
    const [session] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
    locked.resolve(session.pid);
    await release.promise;
  });

  let editing;
  let booking;
  try {
    const blockingPid = await Promise.race([locked.promise, blocker]);
    editing = updateService(edited.id, { durationMinutes: 30 });
    editing.catch(() => {});
    const editingPid = await until(async () => {
      const [waiting] = await prisma.$queryRaw`
        SELECT pid FROM pg_locks
        WHERE locktype = 'advisory' AND NOT granted AND ${blockingPid} = ANY(pg_blocking_pids(pid))
      `;
      return waiting?.pid;
    });

    let bookingSettled = false;
    const { durationMinutes: _durationMinutes, ...input } = appointment(edited, doctor, bookingDate, "09:00");
    booking = bookAppointment(input).finally(() => { bookingSettled = true; });
    booking.catch(() => {});

    await until(async () => {
      if (bookingSettled) return true;
      const [waiting] = await prisma.$queryRaw`
        SELECT pid FROM pg_locks
        WHERE locktype = 'advisory' AND NOT granted AND ${editingPid} = ANY(pg_blocking_pids(pid))
      `;
      return waiting?.pid;
    });
  } finally {
    release.resolve();
    await Promise.allSettled([blocker, editing, booking]);
  }

  assert.equal((await editing).durationMinutes, 30);
  assert.equal((await booking).durationMinutes, 30);
  const previous = await prisma.appointment.findFirstOrThrow({ where: { doctorId: doctor.id, date: affectedDate } });
  assert.equal(previous.durationMinutes, 15);
});
