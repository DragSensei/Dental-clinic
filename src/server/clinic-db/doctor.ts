import prisma from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { assertDoctorPatientRelation, type AuthorizedPatientScope } from "@/lib/authz";
import { ClinicError, ClinicForbiddenError } from "@/lib/clinic-errors";
import { addIsoDays, getCairoTodayIso } from "@/lib/clinic-time";
import { fdiToothLabels, type DoctorChartHistoryOptions } from "@/data/clinic-contracts";
import {
  APPOINTMENT_WITH_RELATIONS_INCLUDE,
  TREATMENT_PLAN_INCLUDE,
  buildDateFilter,
  enrichAppointmentsWithPatientMeta,
} from "@/server/clinic-db/shared";
import { getTreatmentPlan, getVisitCareSummariesPage } from "@/server/clinic-db/patient-portal";
import { historyPage, historyPageLimit } from "@/server/clinic-db/history-page";

const OVERVIEW_DEFAULT_LOOKBACK_DAYS = -90;
const OVERVIEW_DEFAULT_LOOKAHEAD_DAYS = 365;
const OVERVIEW_MAX_LIMIT = 200;

type ToothInput = {
  toothNumber: number;
  status: string;
  label?: string;
  condition: string;
  proposedTreatment: string;
  phaseOrder?: number | null;
  xrayNote?: string | null;
};

type TreatmentPhaseInput = {
  id?: string;
  order: number;
  priority: string;
  title: string;
  description: string;
  toothNumber?: number | null;
  serviceId: string;
  durationMinutes: number;
  totalFeeEgp: number;
  outOfPocketEgp: number;
  insuranceScaffoldNote?: string | null;
};

async function assertRegisteredDoctorPatient(
  doctorId: string,
  patientEmail: AuthorizedPatientScope
): Promise<AuthorizedPatientScope> {
  const verifiedScope = await assertDoctorPatientRelation(doctorId, patientEmail);

  const patientUser = await prisma.user.findUnique({
    where: { email: verifiedScope },
    select: { email: true },
  });
  if (!patientUser) {
    throw new ClinicError("invalid_reference");
  }
  return verifiedScope;
}

function toToothRecordData(tooth: ToothInput) {
  return {
    label: tooth.label?.trim() || fdiToothLabels[tooth.toothNumber] || `Tooth #${tooth.toothNumber}`,
    status: tooth.status,
    condition: tooth.condition.trim(),
    proposedTreatment: tooth.proposedTreatment.trim(),
    phaseOrder: tooth.phaseOrder ?? null,
    xrayNote: tooth.xrayNote?.trim() || null,
  };
}

function toTreatmentPhaseData(phase: TreatmentPhaseInput) {
  return {
    order: phase.order,
    priority: phase.priority,
    title: phase.title.trim(),
    description: phase.description.trim(),
    toothNumber: phase.toothNumber ?? null,
    serviceId: phase.serviceId,
    durationMinutes: phase.durationMinutes,
    totalFeeEgp: phase.totalFeeEgp,
    outOfPocketEgp: phase.outOfPocketEgp,
    insuranceScaffoldNote: phase.insuranceScaffoldNote?.trim() || null,
  };
}

// 10. Doctor Clinical & Schedule Workflows
export async function getDoctorOverviewData(
  doctorId: string,
  filter?: { fromDate?: string; toDate?: string; limit?: number; cursor?: string }
) {
  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId },
    include: {
      services: { select: { serviceId: true } },
      workingHours: { orderBy: { dayOfWeek: "asc" } },
    },
  });
  if (!doctor || doctor.status === "inactive") {
    throw new ClinicError("doctor_not_found");
  }

  const todayIso = getCairoTodayIso();
  const hasExplicitBounds = Boolean(filter?.fromDate || filter?.toDate);
  const dateFilter = buildDateFilter(
    hasExplicitBounds
      ? { fromDate: filter?.fromDate, toDate: filter?.toDate }
      : {
          fromDate: addIsoDays(todayIso, OVERVIEW_DEFAULT_LOOKBACK_DAYS),
          toDate: addIsoDays(todayIso, OVERVIEW_DEFAULT_LOOKAHEAD_DAYS),
        }
  );

  const take = Math.min(Math.max(1, filter?.limit ?? OVERVIEW_MAX_LIMIT), OVERVIEW_MAX_LIMIT);
  const rows = await prisma.appointment.findMany({
    where: {
      doctorId,
      ...(dateFilter ? { date: dateFilter } : {}),
    },
    include: APPOINTMENT_WITH_RELATIONS_INCLUDE,
    orderBy: [{ date: "desc" }, { time: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(filter?.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > take;
  const appointments = hasMore ? rows.slice(0, take) : rows;
  const nextCursor = hasMore ? (appointments[appointments.length - 1]?.id ?? null) : null;

  const { alertsByEmail, patientIdsByEmail } = await enrichAppointmentsWithPatientMeta(appointments);

  return {
    doctor,
    workingHours: doctor.workingHours.map((wh) => ({
      dayOfWeek: wh.dayOfWeek,
      isOff: Boolean(wh.isOff),
      ...(wh.startTime ? { startTime: wh.startTime } : {}),
      ...(wh.endTime ? { endTime: wh.endTime } : {}),
    })),
    appointments,
    alertsByEmail,
    patientIdsByEmail,
    nextCursor,
  };
}

const CHART_APPOINTMENT_ORDER = [
  { date: "desc" }, { time: "desc" }, { id: "desc" },
] satisfies Prisma.AppointmentOrderByWithRelationInput[];

async function readChartAppointments(doctorId: string, email: string, limit: number, cursor?: string) {
  const anchor = cursor
    ? await prisma.appointment.findFirst({
      where: { id: cursor, doctorId, email },
      select: { id: true, date: true, time: true },
    })
    : null;
  const rows = await prisma.appointment.findMany({
    where: {
      doctorId,
      email,
      OR: anchor ? [
        { date: { lt: anchor.date } },
        { date: anchor.date, time: { lt: anchor.time } },
        { date: anchor.date, time: anchor.time, id: { lt: anchor.id } },
      ] : undefined,
    },
    include: APPOINTMENT_WITH_RELATIONS_INCLUDE,
    take: limit + 1,
    orderBy: CHART_APPOINTMENT_ORDER,
  });
  return historyPage(rows, limit);
}

export async function getDoctorPatientChart(
  doctorId: string,
  patientEmail: AuthorizedPatientScope,
  options: DoctorChartHistoryOptions = {},
) {
  const normalizedEmail = await assertDoctorPatientRelation(doctorId, patientEmail);
  const limit = historyPageLimit(options.limit);

  const [patientUser, intakeForm, treatmentPlan, appointments, careSummaries] = await Promise.all([
    prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, name: true, email: true, phone: true, status: true },
    }),
    prisma.patientIntakeForm.findUnique({
      where: { patientEmail: normalizedEmail },
    }),
    getTreatmentPlan(normalizedEmail),
    readChartAppointments(doctorId, normalizedEmail, limit, options.appointmentsCursor),
    // Cross-doctor VisitCareSummary read visibility is intentional (patient continuity).
    getVisitCareSummariesPage(normalizedEmail, { limit, cursor: options.careSummariesCursor }),
  ]);

  const latestAppointment = options.appointmentsCursor
    ? await prisma.appointment.findFirst({
      where: { doctorId, email: normalizedEmail },
      select: { id: true, patientName: true, phone: true },
      orderBy: CHART_APPOINTMENT_ORDER,
    })
    : appointments.items[0];
  const patient = {
    id: patientUser?.id,
    patientId:
      patientUser?.id ?? (latestAppointment ? `guest-${latestAppointment.id}` : undefined),
    email: normalizedEmail,
    name: patientUser?.name ?? latestAppointment?.patientName ?? normalizedEmail,
    phone: patientUser?.phone ?? intakeForm?.phone ?? latestAppointment?.phone ?? "",
    hasAccount: Boolean(patientUser),
  };

  return {
    patient,
    intakeForm,
    treatmentPlan,
    appointments: appointments.items,
    careSummaries: careSummaries.items,
    nextAppointmentsCursor: appointments.nextCursor,
    nextCareSummariesCursor: careSummaries.nextCursor,
  };
}

export async function upsertDoctorToothRecords(
  doctorId: string,
  patientEmail: AuthorizedPatientScope,
  teeth: ToothInput[]
) {
  const normalizedEmail = await assertRegisteredDoctorPatient(doctorId, patientEmail);

  return await prisma.$transaction(async (tx) => {
    let plan = await tx.treatmentPlan.findUnique({
      where: { patientEmail: normalizedEmail },
      select: { id: true },
    });

    if (!plan) {
      plan = await tx.treatmentPlan.create({
        data: {
          patientEmail: normalizedEmail,
          doctorId,
          status: "proposed",
        },
        select: { id: true },
      });
    }

    if (teeth.length > 0) {
      const existing = await tx.toothRecord.findMany({
        where: {
          treatmentPlanId: plan.id,
          toothNumber: { in: teeth.map((t) => t.toothNumber) },
        },
        select: { id: true, toothNumber: true },
        take: teeth.length,
      });
      const existingIdByTooth = new Map(existing.map((row) => [row.toothNumber, row.id]));
      const toCreate = teeth.filter((t) => !existingIdByTooth.has(t.toothNumber));
      const toUpdate = teeth.filter((t) => existingIdByTooth.has(t.toothNumber));

      if (toCreate.length > 0) {
        await tx.toothRecord.createMany({
          data: toCreate.map((t) => ({
            treatmentPlanId: plan.id,
            toothNumber: t.toothNumber,
            ...toToothRecordData(t),
          })),
        });
      }

      if (toUpdate.length > 0) {
        await Promise.all(
          toUpdate.map((t) =>
            tx.toothRecord.update({
              where: { id: existingIdByTooth.get(t.toothNumber)! },
              data: toToothRecordData(t),
            })
          )
        );
      }
    }

    return (await tx.treatmentPlan.findUnique({
      where: { id: plan.id },
      include: TREATMENT_PLAN_INCLUDE,
    }))!;
  });
}

export async function upsertDoctorTreatmentPlan(
  doctorId: string,
  patientEmail: AuthorizedPatientScope,
  phases: TreatmentPhaseInput[]
) {
  const normalizedEmail = await assertRegisteredDoctorPatient(doctorId, patientEmail);

  const uniqueServiceIds = Array.from(new Set(phases.map((p) => p.serviceId)));
  if (uniqueServiceIds.length > 0) {
    const services = await prisma.service.findMany({
      where: { id: { in: uniqueServiceIds } },
      select: { id: true },
      take: 100,
    });
    if (services.length !== uniqueServiceIds.length) {
      throw new ClinicError("invalid_reference");
    }
  }

  return await prisma.$transaction(async (tx) => {
    const existing = await tx.treatmentPlan.findUnique({
      where: { patientEmail: normalizedEmail },
      include: {
        phases: {
          include: {
            _count: { select: { invoiceLineItems: true } },
          },
        },
      },
    });

    let planId: string;
    let approvalReset = false;

    if (!existing) {
      const created = await tx.treatmentPlan.create({
        data: {
          patientEmail: normalizedEmail,
          doctorId,
          status: "proposed",
        },
        select: { id: true },
      });
      planId = created.id;

      if (phases.length > 0) {
        await tx.treatmentPhase.createMany({
          data: phases.map((ph) => ({
            treatmentPlanId: planId,
            ...toTreatmentPhaseData(ph),
          })),
        });
      }
    } else {
      planId = existing.id;
      const existingMap = new Map(existing.phases.map((ph) => [ph.id, ph]));

      for (const ph of phases) {
        if (ph.id && !existingMap.has(ph.id)) {
          throw new ClinicError("invalid_reference");
        }
      }

      const keptIds = new Set(phases.map((ph) => ph.id).filter((id): id is string => Boolean(id)));
      const removedPhases = existing.phases.filter((ph) => !keptIds.has(ph.id));

      if (removedPhases.some((ph) => ph._count.invoiceLineItems > 0)) {
        throw new ClinicError("phase_invoiced");
      }

      if (removedPhases.length > 0) {
        await tx.treatmentPhase.deleteMany({
          where: { id: { in: removedPhases.map((ph) => ph.id) } },
        });
      }

      const phasesToUpdate = phases.filter((ph): ph is typeof ph & { id: string } => Boolean(ph.id));
      const phasesToCreate = phases.filter((ph) => !ph.id);

      if (phasesToUpdate.length > 0) {
        await Promise.all(
          phasesToUpdate.map((ph) =>
            tx.treatmentPhase.update({
              where: { id: ph.id },
              data: toTreatmentPhaseData(ph),
            })
          )
        );
      }

      if (phasesToCreate.length > 0) {
        await tx.treatmentPhase.createMany({
          data: phasesToCreate.map((ph) => ({
            treatmentPlanId: planId,
            ...toTreatmentPhaseData(ph),
          })),
        });
      }

      approvalReset = existing.status === "approved";
      if (approvalReset) {
        await tx.treatmentPlan.update({
          where: { id: planId },
          data: {
            status: "proposed",
            signatureDataUrl: null,
            signedByName: null,
            approvedAt: null,
          },
        });
      }
    }

    const plan = (await tx.treatmentPlan.findUnique({
      where: { id: planId },
      include: TREATMENT_PLAN_INCLUDE,
    }))!;

    return { plan, approvalReset };
  });
}

export async function createDoctorVisitCare(
  doctorId: string,
  patientEmail: AuthorizedPatientScope,
  input: {
    appointmentId: string;
    whatWasDone: string;
    postOpInstructions: string[];
    prescriptions: Array<{
      medication: string;
      dosage: string;
      frequency: string;
      durationDays: number;
      instructions: string;
    }>;
  }
) {
  const normalizedEmail = patientEmail.trim().toLowerCase();
  await assertDoctorPatientRelation(doctorId, normalizedEmail);

  return await prisma.$transaction(async (tx) => {
    const appointment = await tx.appointment.findUnique({
      where: { id: input.appointmentId },
    });
    if (!appointment) {
      throw new ClinicError("appointment_not_found");
    }
    if (appointment.doctorId !== doctorId) {
      throw new ClinicForbiddenError();
    }
    if (appointment.email.toLowerCase() !== normalizedEmail) {
      throw new ClinicError("appointment_not_found");
    }
    if (appointment.status !== "in_progress" && appointment.status !== "completed") {
      throw new ClinicError("invalid_transition");
    }

    const patientUser = await tx.user.findUnique({
      where: { email: normalizedEmail },
      select: { email: true },
    });
    if (!patientUser) {
      throw new ClinicError("invalid_reference");
    }

    return await tx.visitCareSummary.create({
      data: {
        patientEmail: normalizedEmail,
        appointmentId: appointment.id,
        visitDate: appointment.date,
        doctorId,
        serviceId: appointment.serviceId,
        whatWasDone: input.whatWasDone.trim(),
        postOpInstructions: input.postOpInstructions.map((line) => line.trim()).filter(Boolean),
        prescriptions: {
          create: input.prescriptions.map((rx) => ({
            medication: rx.medication.trim(),
            dosage: rx.dosage.trim(),
            frequency: rx.frequency.trim(),
            durationDays: rx.durationDays,
            instructions: rx.instructions.trim(),
          })),
        },
      },
      include: { doctor: true, service: true, prescriptions: true },
    });
  });
}
