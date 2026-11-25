import prisma from "@/lib/prisma";
import { assertDoctorPatientRelation } from "@/lib/authz";
import { ClinicError, ClinicForbiddenError } from "@/lib/clinic-errors";
import { fdiToothLabels } from "@/data/mock/catalog";
import { loadPatientAlertsByEmail, loadPatientIdsByEmail } from "@/server/clinic-db/shared";
import { getTreatmentPlan } from "@/server/clinic-db/patient-portal";

// 10. Doctor Clinical & Schedule Workflows
export async function getDoctorOverviewData(
  doctorId: string,
  filter?: { fromDate?: string; toDate?: string }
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

  const dateFilter =
    filter?.fromDate || filter?.toDate
      ? {
          ...(filter.fromDate ? { gte: filter.fromDate } : {}),
          ...(filter.toDate ? { lte: filter.toDate } : {}),
        }
      : undefined;

  const appointments = await prisma.appointment.findMany({
    where: {
      doctorId,
      ...(dateFilter ? { date: dateFilter } : {}),
    },
    include: { service: true, doctor: true },
    take: 200,
    orderBy: [{ date: "asc" }, { time: "asc" }],
  });

  const guestFallbackMap = new Map<string, string>();
  for (const appt of appointments) {
    const emailKey = appt.email.trim().toLowerCase();
    if (emailKey && !guestFallbackMap.has(emailKey)) {
      guestFallbackMap.set(emailKey, appt.id);
    }
  }

  const [alertsByEmail, patientIdsByEmail] = await Promise.all([
    loadPatientAlertsByEmail(appointments.map((a) => a.email)),
    loadPatientIdsByEmail(
      appointments.map((a) => a.email),
      guestFallbackMap
    ),
  ]);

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
  };
}

export async function getDoctorPatientChart(doctorId: string, patientEmail: string) {
  const normalizedEmail = patientEmail.trim().toLowerCase();
  await assertDoctorPatientRelation(doctorId, normalizedEmail);

  const [patientUser, intakeForm, treatmentPlan, appointments, careSummaries] = await Promise.all([
    prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, name: true, email: true, phone: true, status: true },
    }),
    prisma.patientIntakeForm.findUnique({
      where: { patientEmail: normalizedEmail },
    }),
    getTreatmentPlan(normalizedEmail),
    prisma.appointment.findMany({
      where: { doctorId, email: normalizedEmail },
      include: { service: true, doctor: true },
      take: 100,
      orderBy: [{ date: "desc" }, { time: "desc" }],
    }),
    prisma.visitCareSummary.findMany({
      where: { patientEmail: normalizedEmail },
      include: { doctor: true, service: true, prescriptions: true },
      take: 100,
      orderBy: { visitDate: "desc" },
    }),
  ]);

  const latestAppointment = appointments[0];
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
    appointments,
    careSummaries,
  };
}

export async function upsertDoctorToothRecords(
  doctorId: string,
  patientEmail: string,
  teeth: Array<{
    toothNumber: number;
    status: string;
    label?: string;
    condition: string;
    proposedTreatment: string;
    phaseOrder?: number | null;
    xrayNote?: string | null;
  }>
) {
  const normalizedEmail = patientEmail.trim().toLowerCase();
  await assertDoctorPatientRelation(doctorId, normalizedEmail);

  const patientUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { email: true },
  });
  if (!patientUser) {
    throw new ClinicError("invalid_reference");
  }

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

    await Promise.all(
      teeth.map((t) => {
        const resolvedLabel =
          t.label?.trim() || fdiToothLabels[t.toothNumber] || `Tooth #${t.toothNumber}`;
        const xrayNote = t.xrayNote?.trim() || null;
        return tx.toothRecord.upsert({
          where: {
            treatmentPlanId_toothNumber: {
              treatmentPlanId: plan.id,
              toothNumber: t.toothNumber,
            },
          },
          update: {
            label: resolvedLabel,
            status: t.status,
            condition: t.condition.trim(),
            proposedTreatment: t.proposedTreatment.trim(),
            phaseOrder: t.phaseOrder ?? null,
            xrayNote,
          },
          create: {
            treatmentPlanId: plan.id,
            toothNumber: t.toothNumber,
            label: resolvedLabel,
            status: t.status,
            condition: t.condition.trim(),
            proposedTreatment: t.proposedTreatment.trim(),
            phaseOrder: t.phaseOrder ?? null,
            xrayNote,
          },
        });
      })
    );

    return (await tx.treatmentPlan.findUnique({
      where: { id: plan.id },
      include: {
        doctor: true,
        teeth: { orderBy: { toothNumber: "asc" } },
        phases: {
          include: { service: true, scheduledAppointment: true },
          orderBy: { order: "asc" },
        },
      },
    }))!;
  });
}

export async function upsertDoctorTreatmentPlan(
  doctorId: string,
  patientEmail: string,
  phases: Array<{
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
  }>
) {
  const normalizedEmail = patientEmail.trim().toLowerCase();
  await assertDoctorPatientRelation(doctorId, normalizedEmail);

  const patientUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { email: true },
  });
  if (!patientUser) {
    throw new ClinicError("invalid_reference");
  }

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
            order: ph.order,
            priority: ph.priority,
            title: ph.title.trim(),
            description: ph.description.trim(),
            toothNumber: ph.toothNumber ?? null,
            serviceId: ph.serviceId,
            durationMinutes: ph.durationMinutes,
            totalFeeEgp: ph.totalFeeEgp,
            outOfPocketEgp: ph.outOfPocketEgp,
            insuranceScaffoldNote: ph.insuranceScaffoldNote?.trim() || null,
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

      await Promise.all(
        phasesToUpdate.map((ph) =>
          tx.treatmentPhase.update({
            where: { id: ph.id },
            data: {
              order: ph.order,
              priority: ph.priority,
              title: ph.title.trim(),
              description: ph.description.trim(),
              toothNumber: ph.toothNumber ?? null,
              serviceId: ph.serviceId,
              durationMinutes: ph.durationMinutes,
              totalFeeEgp: ph.totalFeeEgp,
              outOfPocketEgp: ph.outOfPocketEgp,
              insuranceScaffoldNote: ph.insuranceScaffoldNote?.trim() || null,
            },
          })
        )
      );

      if (phasesToCreate.length > 0) {
        await tx.treatmentPhase.createMany({
          data: phasesToCreate.map((ph) => ({
            treatmentPlanId: planId,
            order: ph.order,
            priority: ph.priority,
            title: ph.title.trim(),
            description: ph.description.trim(),
            toothNumber: ph.toothNumber ?? null,
            serviceId: ph.serviceId,
            durationMinutes: ph.durationMinutes,
            totalFeeEgp: ph.totalFeeEgp,
            outOfPocketEgp: ph.outOfPocketEgp,
            insuranceScaffoldNote: ph.insuranceScaffoldNote?.trim() || null,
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
      include: {
        doctor: true,
        teeth: { orderBy: { toothNumber: "asc" } },
        phases: {
          include: { service: true, scheduledAppointment: true },
          orderBy: { order: "asc" },
        },
      },
    }))!;

    return { plan, approvalReset };
  });
}

export async function createDoctorVisitCare(
  doctorId: string,
  patientEmail: string,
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
