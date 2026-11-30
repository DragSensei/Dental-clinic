import assert from "node:assert/strict";
import test from "node:test";
import { RUN_ID, cleanup, prisma } from "./_setup.mjs";

const { getDoctors, getServices } = await import("../../src/server/clinic-db/catalog.ts");
const { getDoctorPatientChart } = await import("../../src/server/clinic-db/doctor.ts");
const patientPortal = await import("../../src/server/clinic-db/patient-portal.ts");

test.after(cleanup);

const dates = { visit: "2025-05-20", created: new Date("2090-01-01T00:00:00Z") };
const rowsPerKind = 105;

function rows(kind, make) {
  return Array.from({ length: rowsPerKind }, (_, index) => {
    const id = [RUN_ID, kind, String(index).padStart(3, "0")].join("-");
    return { id, ...make(index) };
  });
}

async function makeHistory(tag) {
  const email = RUN_ID + "-" + tag + "@example.test";
  const user = await prisma.user.create({ data: { email, name: RUN_ID + " " + tag, role: "patient" } });
  const { serviceId, doctorId } = await prisma.doctorService.findFirstOrThrow();
  const colleague = await prisma.doctor.findFirstOrThrow({ where: { id: { not: doctorId } } });
  const appointments = rows(tag + "-appointment", () => ({
    email, serviceId, doctorId, patientName: user.name, phone: "5550100",
    date: dates.visit, time: "09:00", status: "completed",
  }));
  const summaries = rows(tag + "-care", (index) => ({
    patientEmail: email, serviceId, doctorId: index % 2 ? doctorId : colleague.id,
    visitDate: dates.visit, whatWasDone: "Test visit summary", postOpInstructions: [],
  }));
  const invoices = rows(tag + "-invoice", () => ({
    patientEmail: email, doctorId, issuedDate: dates.visit,
    status: "balance_due", totalFeeEgp: 100, balanceEgp: 100,
  }));
  await prisma.appointment.createMany({ data: appointments });
  await prisma.visitCareSummary.createMany({ data: summaries });
  await prisma.patientInvoice.createMany({ data: invoices });
  return { user, doctorId, appointments, summaries, invoices };
}

function descendingIds(data) {
  return data.map((row) => row.id).sort().reverse();
}

test("patient care and billing pages continue past 100 records with identical dates", async () => {
  const { user, summaries, invoices } = await makeHistory("patient-history");
  for (const [readPage, expected] of [
    [patientPortal.getVisitCareSummariesPage, summaries],
    [patientPortal.getPatientInvoicesPage, invoices],
  ]) {
    const first = await readPage(user.email);
    assert.equal(first.items.length, 100);
    assert.ok(first.nextCursor);
    const next = await readPage(user.email, { cursor: first.nextCursor });
    assert.equal(next.nextCursor, null);
    assert.deepEqual([...first.items, ...next.items].map((row) => row.id), descendingIds(expected));
  }
});

test("doctor chart paginates appointments and care independently under the existing patient relation", async () => {
  const { user, doctorId, appointments, summaries } = await makeHistory("doctor-history");
  const first = await getDoctorPatientChart(doctorId, user.email);
  assert.ok(first.nextAppointmentsCursor);
  assert.ok(first.nextCareSummariesCursor);
  const second = await getDoctorPatientChart(doctorId, user.email, {
    appointmentsCursor: first.nextAppointmentsCursor,
    careSummariesCursor: first.nextCareSummariesCursor,
  });
  assert.equal(second.patient.patientId, first.patient.patientId);
  assert.equal(second.nextAppointmentsCursor, null);
  assert.equal(second.nextCareSummariesCursor, null);
  assert.deepEqual([...first.appointments, ...second.appointments].map((row) => row.id), descendingIds(appointments));
  assert.deepEqual([...first.careSummaries, ...second.careSummaries].map((row) => row.id), descendingIds(summaries));
  await assert.rejects(getDoctorPatientChart("unrelated-doctor", user.email), { status: 403 });
});

test("complete service and doctor catalog lists continue beyond identical createdAt values", async () => {
  const services = rows("catalog-service", () => ({
    title: RUN_ID + " service", description: "Test service", image: "/placeholder.svg", createdAt: dates.created,
  }));
  const doctors = rows("catalog-doctor", () => ({
    name: RUN_ID + " doctor", specialty: "Dentistry", bio: "Test clinician", createdAt: dates.created,
  }));
  await prisma.service.createMany({ data: services });
  await prisma.doctor.createMany({ data: doctors });

  const actualServices = (await getServices()).filter((row) => row.id.startsWith(RUN_ID + "-")).map((row) => row.id);
  const actualDoctors = (await getDoctors()).filter((row) => row.id.startsWith(RUN_ID + "-")).map((row) => row.id);
  assert.deepEqual(actualServices, services.map((row) => row.id));
  assert.deepEqual(actualDoctors, doctors.map((row) => row.id));
});
