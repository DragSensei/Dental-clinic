import assert from "node:assert/strict";
import test from "node:test";
import { RUN_ID, cleanup, prisma } from "./_setup.mjs";
import { addIsoDays, getCairoTodayIso } from "../../src/lib/clinic-time.ts";

const { getReceptionistPatients } = await import("../../src/lib/clinic-db.ts");
const { resolvePatientEmailFromId } = await import("../../src/server/clinic-db/shared.ts");

test.after(cleanup);

function patient(tag, index, createdAt = new Date("2026-01-01T00:00:00Z")) {
  const id = [RUN_ID, tag, String(index).padStart(3, "0")].join("-");
  return { id, email: id + "@example.test", name: RUN_ID + " " + tag, role: "patient", createdAt };
}

test("receptionist directory pages all accounts and distinct guests across source limits", async () => {
  const tag = "large-directory";
  const { serviceId, doctorId } = await prisma.doctorService.findFirstOrThrow();
  const users = Array.from({ length: 205 }, (_, index) => patient(tag, index));
  await prisma.user.createMany({ data: users });
  const visit = (id, email, date) => ({
    id: [RUN_ID, tag, id].join("-"),
    email,
    patientName: RUN_ID + " " + tag,
    phone: "5550100",
    serviceId,
    doctorId,
    date,
    time: "09:00",
    status: "completed",
  });
  const guests = Array.from({ length: 205 }, (_, index) =>
    visit("guest-" + index, RUN_ID + "-" + tag + "-guest-" + index + "@example.test", "2025-01-01")
  );
  const frequentGuestEmail = RUN_ID + "-" + tag + "-frequent@example.test";
  const recentVisit = visit("most-recent", frequentGuestEmail, "2025-02-03");
  await prisma.appointment.createMany({
    data: [
      ...guests,
      ...Array.from({ length: 210 }, (_, index) => visit("repeat-" + index, frequentGuestEmail, "2025-02-02")),
      recentVisit,
      visit("linked-account", users[0].email.toUpperCase(), "2025-02-04"),
    ],
  });

  const directory = [];
  let cursor;
  do {
    const page = await getReceptionistPatients(RUN_ID + " " + tag, { cursor, limit: 150 });
    assert.ok(page.patients.length <= 150);
    assert.ok(!page.nextCursor?.includes("@"));
    directory.push(...page.patients);
    cursor = page.nextCursor;
  } while (cursor && directory.length < 600);

  assert.equal(cursor, null);
  assert.equal(directory.length, 411);
  assert.equal(new Set(directory.map((row) => row.email)).size, directory.length);
  assert.deepEqual(
    directory.filter((row) => row.hasAccount).map((row) => row.patientId).sort(),
    users.map((row) => row.id).sort()
  );
  const linked = directory.find((row) => row.email === users[0].email);
  // The canonical resolver links known patients by User.id before falling back to a guest visit.
  assert.equal(linked.patientId, users[0].id);
  assert.equal(await resolvePatientEmailFromId(linked.patientId), users[0].email);
  const frequent = directory.find((row) => row.email === frequentGuestEmail);
  assert.equal(frequent.patientId, "guest-" + recentVisit.id);
  assert.equal(await resolvePatientEmailFromId(frequent.patientId), frequentGuestEmail);
});

test("receptionist patient visits include every patient when one patient's appointments are numerous", async () => {
  const tag = "visit-overfetch";
  const crowded = patient(tag, 0);
  const sparse = patient(tag, 1);
  await prisma.user.createMany({ data: [crowded, sparse] });
  const { serviceId, doctorId } = await prisma.doctorService.findFirstOrThrow();
  const today = getCairoTodayIso();
  const makeVisit = (id, email, date) => ({
    id: [RUN_ID, tag, id].join("-"),
    email,
    patientName: RUN_ID + " " + tag,
    phone: "5550100",
    serviceId,
    doctorId,
    date,
    time: "09:00",
    status: "confirmed",
  });
  const crowdedVisits = Array.from({ length: 21 }, (_, index) =>
    makeVisit(`crowded-${index}`, crowded.email, addIsoDays(today, index + 1))
  );
  const sparseVisit = makeVisit("sparse-only", sparse.email, addIsoDays(today, 22));
  await prisma.appointment.createMany({ data: [...crowdedVisits, sparseVisit] });

  const { patients } = await getReceptionistPatients(RUN_ID + " " + tag);
  assert.equal(patients.length, 2);
  assert.equal(patients.find((row) => row.email === crowded.email)?.nextVisit?.id, crowdedVisits[0].id);
  assert.equal(patients.find((row) => row.email === sparse.email)?.nextVisit?.id, sparseVisit.id);
});

test("receptionist directory keeps the unfiltered empty-search path", async () => {
  const user = patient("empty-directory-search", 0, new Date("2030-01-01T00:00:00Z"));
  await prisma.user.create({ data: user });

  const { patients } = await getReceptionistPatients(undefined, { limit: 200 });
  assert.ok(patients.some((row) => row.email === user.email));
});

test("receptionist directory restarts pagination when search changes or the anchor is stale", async () => {
  const tag = "cursor-directory";
  const first = patient(tag, 0, new Date("2026-01-03T00:00:00Z"));
  const second = patient(tag, 1, new Date("2026-01-02T00:00:00Z"));
  const third = patient(tag, 2);
  await prisma.user.createMany({
    data: [{ ...first, name: first.name + " subset" }, { ...second, name: second.name + " subset" }, third],
  });

  const query = RUN_ID + " " + tag;
  const page = await getReceptionistPatients(query, { limit: 1 });
  assert.equal(page.patients[0].patientId, first.id);
  assert.ok(page.nextCursor);

  const next = await getReceptionistPatients(query, { limit: 1, cursor: page.nextCursor });
  assert.equal(next.patients[0].patientId, second.id);
  const changed = await getReceptionistPatients(query + " subset", { limit: 1, cursor: page.nextCursor });
  assert.equal(changed.patients[0].patientId, first.id);
  const invalid = await getReceptionistPatients(query, { limit: 1, cursor: "invalid-cursor" });
  assert.equal(invalid.patients[0].patientId, first.id);

  await prisma.user.delete({ where: { id: first.id } });
  const deleted = await getReceptionistPatients(query, { limit: 1, cursor: page.nextCursor });
  assert.equal(deleted.patients[0].patientId, second.id);
});

test("receptionist directory keeps an older matching guest name when the account does not match", async () => {
  const tag = "identity-search";
  const user = patient(tag, 0);
  await prisma.user.create({ data: user });
  const { serviceId, doctorId } = await prisma.doctorService.findFirstOrThrow();
  const base = {
    email: user.email,
    phone: "5550100",
    serviceId,
    doctorId,
    time: "09:00",
    status: "completed",
  };
  const alias = RUN_ID + " legacy alias";
  const oldVisit = await prisma.appointment.create({
    data: { ...base, date: "2025-01-01", patientName: alias },
  });
  await prisma.appointment.create({
    data: { ...base, date: "2025-02-01", patientName: user.name },
  });

  // Directory search applies to each source before deduplication. The same
  // guest appointment ID must still resolve to the patient email.
  const [guest] = (await getReceptionistPatients(alias)).patients;
  assert.equal(guest.patientId, "guest-" + oldVisit.id);
  assert.equal(guest.hasAccount, false);
  assert.equal(await resolvePatientEmailFromId(guest.patientId), user.email);
  const [account] = (await getReceptionistPatients(user.email)).patients;
  assert.equal(account.patientId, user.id);
  assert.equal(account.hasAccount, true);
});
