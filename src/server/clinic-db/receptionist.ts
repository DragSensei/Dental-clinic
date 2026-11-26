import prisma from "@/lib/prisma";
import { clinicInstant, getCairoTodayIso } from "@/lib/clinic-time";
import { ACTIVE_APPOINTMENT_STATUSES } from "@/lib/appointment-transitions";
import { ClinicError } from "@/lib/clinic-errors";
import { HttpError } from "@/lib/authz";
import { type DeskPaymentMethod } from "@/data/mock/catalog";
import { getClinicSettings } from "@/server/clinic-db/catalog";
import {
  APPOINTMENT_WITH_RELATIONS_INCLUDE,
  INVOICE_WITH_ITEMS_INCLUDE,
  buildDateFilter,
  enrichAppointmentsWithPatientMeta,
  loadPatientAlertsByEmail,
  recordInvoicePaymentTx,
  resolvePatientEmailFromId,
} from "@/server/clinic-db/shared";

// 11. Receptionist Front-Desk & Billing Workflows
export async function getReceptionistAppointments(filter?: {
  doctorId?: string;
  date?: string;
  fromDate?: string;
  toDate?: string;
  status?: string;
  limit?: number;
  cursor?: string;
}) {
  const dateFilter = buildDateFilter(filter);
  const limit = Math.min(Math.max(1, filter?.limit ?? 200), 200);
  const orderDirection = dateFilter ? "asc" : "desc";

  const rows = await prisma.appointment.findMany({
    where: {
      ...(filter?.doctorId ? { doctorId: filter.doctorId } : {}),
      ...(dateFilter ? { date: dateFilter } : {}),
      ...(filter?.status ? { status: filter.status } : {}),
    },
    include: APPOINTMENT_WITH_RELATIONS_INCLUDE,
    take: limit + 1,
    ...(filter?.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
    orderBy: [
      { date: orderDirection },
      { time: orderDirection },
      { id: orderDirection },
    ],
  });

  const hasMore = rows.length > limit;
  const appointments = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? appointments[appointments.length - 1]?.id ?? null : null;

  const { alertsByEmail, patientIdsByEmail } = await enrichAppointmentsWithPatientMeta(appointments);

  return { appointments, alertsByEmail, patientIdsByEmail, nextCursor };
}

export async function getReceptionistAppointmentById(appointmentId: string) {
  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: APPOINTMENT_WITH_RELATIONS_INCLUDE,
  });
  if (!appointment) {
    throw new ClinicError("appointment_not_found");
  }

  const normalizedEmail = appointment.email.trim().toLowerCase();
  const [{ alertsByEmail, patientIdsByEmail }, invoices, intakeForm, patientUser, settings] =
    await Promise.all([
      enrichAppointmentsWithPatientMeta([appointment]),
      prisma.patientInvoice.findMany({
        where: { appointmentId },
        include: INVOICE_WITH_ITEMS_INCLUDE,
        take: 20,
        orderBy: [{ issuedDate: "desc" }, { createdAt: "desc" }],
      }),
      prisma.patientIntakeForm.findUnique({
        where: { patientEmail: normalizedEmail },
      }),
      prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      }),
      getClinicSettings(),
    ]);

  return {
    appointment,
    alert: alertsByEmail[normalizedEmail],
    patientId: patientIdsByEmail[normalizedEmail] ?? `guest-${appointment.id}`,
    invoices,
    intakeForm,
    hasAccount: Boolean(patientUser),
    insuranceSectionEnabled: settings.insuranceSectionEnabled,
  };
}

export async function getReceptionistPatientIntake(target: {
  patientId?: string;
  appointmentId?: string;
}) {
  let patientEmail = "";
  let apptMeta: { id: string; patientName: string; phone: string } | null = null;

  if (target.appointmentId) {
    const appt = await prisma.appointment.findUnique({
      where: { id: target.appointmentId },
      select: { id: true, email: true, patientName: true, phone: true },
    });
    if (!appt) {
      throw new ClinicError("appointment_not_found");
    }
    patientEmail = appt.email.trim().toLowerCase();
    apptMeta = { id: appt.id, patientName: appt.patientName, phone: appt.phone };
  } else if (target.patientId) {
    const trimmed = target.patientId.trim();
    if (!trimmed || trimmed.length > 128 || trimmed.includes("@")) {
      throw new HttpError(400, "invalid_input");
    }
    if (trimmed.startsWith("guest-")) {
      const apptId = trimmed.slice(6);
      if (!apptId) {
        throw new HttpError(400, "invalid_input");
      }
      const appt = await prisma.appointment.findUnique({
        where: { id: apptId },
        select: { id: true, email: true, patientName: true, phone: true },
      });
      if (!appt) {
        throw new HttpError(404, "not_found");
      }
      patientEmail = appt.email.trim().toLowerCase();
      apptMeta = { id: appt.id, patientName: appt.patientName, phone: appt.phone };
    } else {
      patientEmail = await resolvePatientEmailFromId(trimmed);
    }
  } else {
    throw new ClinicError("invalid_reference");
  }

  const [patientUser, intakeForm, settings] = await Promise.all([
    prisma.user.findUnique({
      where: { email: patientEmail },
      select: { id: true, name: true, phone: true, allowMedicalHistoryEdit: true },
    }),
    prisma.patientIntakeForm.findUnique({
      where: { patientEmail },
    }),
    getClinicSettings(),
  ]);

  const resolvedPatientId =
    patientUser?.id ??
    target.patientId ??
    (apptMeta ? `guest-${apptMeta.id}` : "");

  return {
    patientId: resolvedPatientId,
    patientName: patientUser?.name ?? apptMeta?.patientName ?? patientEmail,
    patientPhone: patientUser?.phone ?? apptMeta?.phone ?? "",
    hasAccount: Boolean(patientUser),
    allowMedicalHistoryEdit: Boolean(patientUser?.allowMedicalHistoryEdit),
    insuranceSectionEnabled: settings.insuranceSectionEnabled,
    intakeForm,
  };
}

export async function upsertReceptionistPatientIntake(input: {
  patientId?: string;
  appointmentId?: string;
  phone?: string;
  emergencyContact?: string;
  noChangesVerified?: boolean;
  insuranceEnabled?: boolean;
  insuranceProvider?: string;
  insuranceMemberId?: string;
  conditions: string[];
  allergies: string[];
  medications?: string;
  receptionistNotes?: string;
  confirmStatus: "pending" | "confirmed";
  actorRole: "receptionist" | "admin";
  actorName: string;
}) {
  let patientEmail = "";
  if (input.appointmentId) {
    const appt = await prisma.appointment.findUnique({
      where: { id: input.appointmentId },
      select: { email: true },
    });
    if (!appt) {
      throw new ClinicError("appointment_not_found");
    }
    patientEmail = appt.email.trim().toLowerCase();
  } else if (input.patientId) {
    patientEmail = await resolvePatientEmailFromId(input.patientId);
  } else {
    throw new ClinicError("invalid_reference");
  }

  return await prisma.$transaction(async (tx) => {
    const [patientUser, existing, settingsRow] = await Promise.all([
      tx.user.findUnique({
        where: { email: patientEmail },
        select: { id: true, phone: true },
      }),
      tx.patientIntakeForm.findUnique({
        where: { patientEmail },
      }),
      tx.clinicSettings.findUnique({
        where: { id: "default" },
        select: { insuranceSectionEnabled: true },
      }),
    ]);

    if (!patientUser) {
      throw new ClinicError("invalid_reference");
    }

    const insuranceSectionEnabled = settingsRow?.insuranceSectionEnabled ?? true;
    const isConfirmed = input.confirmStatus === "confirmed";
    const resolvedPhone =
      input.phone?.trim() || existing?.phone || patientUser.phone || "";
    const resolvedEmergency =
      input.emergencyContact?.trim() || existing?.emergencyContact || "";

    const insuranceUpdate = insuranceSectionEnabled
      ? {
          insuranceEnabled: Boolean(
            input.insuranceEnabled ?? existing?.insuranceEnabled ?? false
          ),
          insuranceProvider:
            (input.insuranceEnabled ?? existing?.insuranceEnabled)
              ? input.insuranceProvider?.trim() || null
              : null,
          insuranceMemberId:
            (input.insuranceEnabled ?? existing?.insuranceEnabled)
              ? input.insuranceMemberId?.trim() || null
              : null,
        }
      : {};

    const insuranceCreate = insuranceSectionEnabled
      ? {
          insuranceEnabled: Boolean(input.insuranceEnabled ?? false),
          insuranceProvider: input.insuranceEnabled
            ? input.insuranceProvider?.trim() || null
            : null,
          insuranceMemberId: input.insuranceEnabled
            ? input.insuranceMemberId?.trim() || null
            : null,
        }
      : {
          insuranceEnabled: false,
          insuranceProvider: null,
          insuranceMemberId: null,
        };

    const sharedFields = {
      phone: resolvedPhone,
      emergencyContact: resolvedEmergency,
      noChangesVerified: input.noChangesVerified ?? false,
      conditions: input.conditions,
      allergies: input.allergies,
      medications: input.medications?.trim() || "",
      receptionistNotes: input.receptionistNotes?.trim() || null,
      receptionConfirmed: isConfirmed,
      receptionConfirmedAt: isConfirmed ? new Date() : null,
      receptionConfirmedByName: isConfirmed ? input.actorName : null,
      lastUpdatedByRole: input.actorRole,
      lastUpdatedByName: input.actorName,
    };

    return await tx.patientIntakeForm.upsert({
      where: { patientEmail },
      update: {
        ...sharedFields,
        ...insuranceUpdate,
      },
      create: {
        patientEmail,
        ...sharedFields,
        ...insuranceCreate,
        consentSigned: false,
      },
    });
  });
}

export async function getReceptionistPatients(
  query?: string,
  options?: { limit?: number; cursor?: string }
) {
  const q = query?.trim() ?? "";
  const limit = Math.min(Math.max(1, options?.limit ?? 200), 200);
  const directoryFetchCap = 200;

  const [users, apptsForDirectory] = await Promise.all([
    prisma.user.findMany({
      where: {
        role: "patient",
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
                { phone: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      select: { id: true, name: true, email: true, phone: true, status: true, createdAt: true },
      take: directoryFetchCap,
      orderBy: { createdAt: "desc" },
    }),
    prisma.appointment.findMany({
      where: q
        ? {
            OR: [
              { patientName: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { phone: { contains: q, mode: "insensitive" } },
            ],
          }
        : undefined,
      select: { id: true, email: true, patientName: true, phone: true },
      take: directoryFetchCap,
      orderBy: [{ date: "desc" }, { time: "desc" }],
    }),
  ]);

  const directoryMap = new Map<
    string,
    { id?: string; patientId: string; email: string; name: string; phone: string; hasAccount: boolean }
  >();

  for (const user of users) {
    const email = user.email.trim().toLowerCase();
    directoryMap.set(email, {
      id: user.id,
      patientId: user.id,
      email,
      name: user.name,
      phone: user.phone ?? "",
      hasAccount: true,
    });
  }

  for (const appt of apptsForDirectory) {
    const email = appt.email.trim().toLowerCase();
    if (!directoryMap.has(email)) {
      directoryMap.set(email, {
        patientId: `guest-${appt.id}`,
        email,
        name: appt.patientName,
        phone: appt.phone,
        hasAccount: false,
      });
    }
  }

  const allEmails = Array.from(directoryMap.keys());
  const cursorEmail = options?.cursor?.trim().toLowerCase();
  const startIndex = cursorEmail
    ? Math.max(
        0,
        allEmails.findIndex((email) => {
          const entry = directoryMap.get(email);
          return email === cursorEmail || entry?.patientId.toLowerCase() === cursorEmail;
        }) + 1
      )
    : 0;
  const pageSlice = allEmails.slice(startIndex, startIndex + limit + 1);
  const hasMore = pageSlice.length > limit;
  const emails = hasMore ? pageSlice.slice(0, limit) : pageSlice;
  const nextCursor = hasMore ? emails[emails.length - 1] ?? null : null;

  if (emails.length === 0) {
    return { patients: [], nextCursor: null };
  }

  const todayIso = getCairoTodayIso();
  const perEmailBound = Math.min(emails.length * 10, 2000);

  const [alertsByEmail, upcomingAppointments, recentAppointments, unpaidInvoiceStats] =
    await Promise.all([
      loadPatientAlertsByEmail(emails),
      prisma.appointment.findMany({
        where: {
          email: { in: emails },
          date: { gte: todayIso },
          status: { in: [...ACTIVE_APPOINTMENT_STATUSES] },
        },
        select: {
          id: true,
          email: true,
          date: true,
          time: true,
          status: true,
          doctorId: true,
          serviceId: true,
        },
        take: perEmailBound,
        orderBy: [{ date: "asc" }, { time: "asc" }],
      }),
      prisma.appointment.findMany({
        where: {
          email: { in: emails },
          OR: [
            { status: "completed" },
            { date: { lte: todayIso }, status: { not: "cancelled" } },
          ],
        },
        select: {
          id: true,
          email: true,
          date: true,
          time: true,
          status: true,
          doctorId: true,
          serviceId: true,
        },
        take: perEmailBound,
        orderBy: [{ date: "desc" }, { time: "desc" }],
      }),
      prisma.patientInvoice.groupBy({
        by: ["patientEmail"],
        where: { patientEmail: { in: emails }, status: "balance_due" },
        _sum: { balanceEgp: true },
        _count: { _all: true },
      }),
    ]);

  const nowMs = Date.now();
  const nextVisitByEmail = new Map<string, (typeof upcomingAppointments)[number]>();
  for (const appt of upcomingAppointments) {
    const key = appt.email.toLowerCase();
    if (!nextVisitByEmail.has(key) && clinicInstant(appt.date, appt.time) >= nowMs) {
      nextVisitByEmail.set(key, appt);
    }
  }

  const latestVisitByEmail = new Map<string, (typeof recentAppointments)[number]>();
  for (const appt of recentAppointments) {
    const key = appt.email.toLowerCase();
    if (
      !latestVisitByEmail.has(key) &&
      (appt.status === "completed" || clinicInstant(appt.date, appt.time) < nowMs)
    ) {
      latestVisitByEmail.set(key, appt);
    }
  }

  const unpaidByEmail = new Map<string, { balanceEgp: number; count: number }>();
  for (const row of unpaidInvoiceStats) {
    unpaidByEmail.set(row.patientEmail.toLowerCase(), {
      balanceEgp: row._sum.balanceEgp ?? 0,
      count: row._count._all,
    });
  }

  const patients = emails.map((email) => {
    const base = directoryMap.get(email)!;
    const nextVisit = nextVisitByEmail.get(email) ?? null;
    const latestVisit = latestVisitByEmail.get(email) ?? null;
    const unpaid = unpaidByEmail.get(email);

    return {
      ...base,
      intakeStatus: alertsByEmail[email] ?? {
        hasIntake: false,
        consentSigned: false,
        hasMedicalAlert: false,
        conditions: [],
        allergies: [],
        medications: "",
      },
      latestVisit: latestVisit
        ? {
            id: latestVisit.id,
            date: latestVisit.date,
            time: latestVisit.time,
            status: latestVisit.status,
            doctorId: latestVisit.doctorId,
            serviceId: latestVisit.serviceId,
          }
        : null,
      nextVisit: nextVisit
        ? {
            id: nextVisit.id,
            date: nextVisit.date,
            time: nextVisit.time,
            status: nextVisit.status,
            doctorId: nextVisit.doctorId,
            serviceId: nextVisit.serviceId,
          }
        : null,
      unpaidBalanceEgp: unpaid?.balanceEgp ?? 0,
      unpaidInvoiceCount: unpaid?.count ?? 0,
    };
  });

  return { patients, nextCursor };
}

export async function getReceptionistBillingData(filter?: {
  patientEmail?: string;
  status?: string;
  limit?: number;
  cursor?: string;
}) {
  const limit = Math.min(Math.max(1, filter?.limit ?? 200), 200);

  const rows = await prisma.patientInvoice.findMany({
    where: {
      ...(filter?.patientEmail ? { patientEmail: filter.patientEmail.trim().toLowerCase() } : {}),
      ...(filter?.status ? { status: filter.status } : {}),
    },
    include: {
      ...INVOICE_WITH_ITEMS_INCLUDE,
      user: { select: { name: true, email: true } },
    },
    take: limit + 1,
    ...(filter?.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
    orderBy: [{ issuedDate: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  });

  const hasMore = rows.length > limit;
  const invoices = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? invoices[invoices.length - 1]?.id ?? null : null;

  const patientNamesByEmail: Record<string, string> = {};
  for (const inv of invoices) {
    if (inv.user?.name) {
      patientNamesByEmail[inv.patientEmail.toLowerCase()] = inv.user.name;
    }
  }

  return { invoices, patientNamesByEmail, nextCursor };
}

export async function getReceptionistInvoiceById(invoiceId: string) {
  const invoice = await prisma.patientInvoice.findUnique({
    where: { id: invoiceId },
    include: {
      ...INVOICE_WITH_ITEMS_INCLUDE,
      user: { select: { name: true, email: true, phone: true } },
      appointment: { include: APPOINTMENT_WITH_RELATIONS_INCLUDE },
    },
  });
  if (!invoice) {
    throw new ClinicError("invoice_not_found");
  }

  return {
    invoice,
    patientName: invoice.user?.name ?? null,
    patientPhone: invoice.user?.phone ?? null,
    appointment: invoice.appointment ?? null,
  };
}

export async function createReceptionistInvoice(input: {
  patientEmail: string;
  doctorId?: string;
  appointmentId?: string;
  issuedDate?: string;
  nextInstallmentDate?: string;
  items: Array<{
    treatmentPhaseId?: string;
    procedure: string;
    tooth?: string | null;
    feeEgp: number;
  }>;
}) {
  const normalizedEmail = input.patientEmail.trim().toLowerCase();

  return await prisma.$transaction(async (tx) => {
    const patientUser = await tx.user.findUnique({
      where: { email: normalizedEmail },
      select: { email: true },
    });
    if (!patientUser) {
      throw new ClinicError("invalid_reference");
    }

    let apptDoctorId: string | undefined;
    if (input.appointmentId) {
      const appt = await tx.appointment.findUnique({
        where: { id: input.appointmentId },
        select: { id: true, email: true, doctorId: true },
      });
      if (!appt || appt.email.toLowerCase() !== normalizedEmail) {
        throw new ClinicError("invalid_reference");
      }
      apptDoctorId = appt.doctorId;
    }

    let resolvedDoctorId = input.doctorId;
    if (resolvedDoctorId) {
      const doc = await tx.doctor.findUnique({
        where: { id: resolvedDoctorId },
        select: { id: true },
      });
      if (!doc) {
        throw new ClinicError("invalid_reference");
      }
    } else if (apptDoctorId) {
      resolvedDoctorId = apptDoctorId;
    } else {
      const [plan, latestAppt, fallbackDoc] = await Promise.all([
        tx.treatmentPlan.findUnique({
          where: { patientEmail: normalizedEmail },
          select: { doctorId: true },
        }),
        tx.appointment.findFirst({
          where: { email: normalizedEmail },
          orderBy: [{ date: "desc" }, { time: "desc" }],
          select: { doctorId: true },
        }),
        tx.doctor.findFirst({
          where: { status: "active" },
          select: { id: true },
        }),
      ]);
      resolvedDoctorId = plan?.doctorId ?? latestAppt?.doctorId ?? fallbackDoc?.id;
      if (!resolvedDoctorId) {
        throw new ClinicError("invalid_reference");
      }
    }

    const phaseIds = Array.from(
      new Set(
        input.items
          .map((item) => item.treatmentPhaseId)
          .filter((id): id is string => Boolean(id))
      )
    );
    if (phaseIds.length > 0) {
      const validPhases = await tx.treatmentPhase.findMany({
        where: {
          id: { in: phaseIds },
          treatmentPlan: { patientEmail: normalizedEmail },
        },
        select: { id: true },
        take: 50,
      });
      if (validPhases.length !== phaseIds.length) {
        throw new ClinicError("invalid_reference");
      }
    }

    const totalFeeEgp = input.items.reduce((sum, item) => sum + item.feeEgp, 0);
    const issuedDate = input.issuedDate || getCairoTodayIso();

    return await tx.patientInvoice.create({
      data: {
        patientEmail: normalizedEmail,
        appointmentId: input.appointmentId ?? null,
        issuedDate,
        doctorId: resolvedDoctorId,
        totalFeeEgp,
        paidAmountEgp: 0,
        balanceEgp: totalFeeEgp,
        status: "balance_due",
        nextInstallmentDate: input.nextInstallmentDate ?? null,
        items: {
          create: input.items.map((item) => ({
            treatmentPhaseId: item.treatmentPhaseId ?? null,
            procedure: item.procedure.trim(),
            tooth: item.tooth?.trim() || null,
            feeEgp: item.feeEgp,
          })),
        },
      },
      include: INVOICE_WITH_ITEMS_INCLUDE,
    });
  });
}

export async function updateReceptionistInvoice(
  invoiceId: string,
  action:
    | { action: "record_payment"; paymentMethod: DeskPaymentMethod }
    | { action: "void" }
) {
  return await prisma.$transaction(async (tx) => {
    if (action.action === "record_payment") {
      return await recordInvoicePaymentTx(tx, {
        invoiceId,
        paymentMethod: action.paymentMethod,
      });
    }

    const existing = await tx.patientInvoice.findUnique({ where: { id: invoiceId } });
    if (!existing) {
      throw new ClinicError("invoice_not_found");
    }

    if (existing.status !== "balance_due") {
      throw new ClinicError("invalid_transition");
    }

    const r = await tx.patientInvoice.updateMany({
      where: { id: invoiceId, status: "balance_due" },
      data: {
        status: "void",
        voidedAt: new Date(),
      },
    });
    if (r.count === 0) {
      throw new ClinicError("invalid_transition");
    }

    return (await tx.patientInvoice.findUnique({
      where: { id: invoiceId },
      include: INVOICE_WITH_ITEMS_INCLUDE,
    }))!;
  });
}
