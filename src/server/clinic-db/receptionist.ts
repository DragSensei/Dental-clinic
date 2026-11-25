import prisma from "@/lib/prisma";
import { clinicInstant } from "@/lib/clinic-time";
import { ACTIVE_APPOINTMENT_STATUSES } from "@/lib/appointment-transitions";
import { ClinicError } from "@/lib/clinic-errors";
import { getClinicSettings } from "@/server/clinic-db/catalog";
import {
  loadPatientAlertsByEmail,
  loadPatientIdsByEmail,
  resolvePatientEmailFromId,
} from "@/server/clinic-db/shared";

// 11. Receptionist Front-Desk & Billing Workflows
export async function getReceptionistAppointments(filter?: {
  doctorId?: string;
  date?: string;
  fromDate?: string;
  toDate?: string;
  status?: string;
}) {
  const dateFilter = filter?.date
    ? filter.date
    : filter?.fromDate || filter?.toDate
    ? {
        ...(filter?.fromDate ? { gte: filter.fromDate } : {}),
        ...(filter?.toDate ? { lte: filter.toDate } : {}),
      }
    : undefined;

  const appointments = await prisma.appointment.findMany({
    where: {
      ...(filter?.doctorId ? { doctorId: filter.doctorId } : {}),
      ...(dateFilter ? { date: dateFilter } : {}),
      ...(filter?.status ? { status: filter.status } : {}),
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

  return { appointments, alertsByEmail, patientIdsByEmail };
}

export async function getReceptionistAppointmentById(appointmentId: string) {
  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: { service: true, doctor: true },
  });
  if (!appointment) {
    throw new ClinicError("appointment_not_found");
  }

  const normalizedEmail = appointment.email.trim().toLowerCase();
  const [alertsByEmail, patientIdsByEmail, invoices, intakeForm, patientUser, settings] =
    await Promise.all([
      loadPatientAlertsByEmail([appointment.email]),
      loadPatientIdsByEmail(
        [appointment.email],
        new Map([[normalizedEmail, appointment.id]])
      ),
      prisma.patientInvoice.findMany({
        where: { appointmentId },
        include: { doctor: true, items: true },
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
    patientEmail = await resolvePatientEmailFromId(target.patientId);
    if (target.patientId.startsWith("guest-")) {
      const apptId = target.patientId.slice(6);
      const appt = await prisma.appointment.findUnique({
        where: { id: apptId },
        select: { id: true, patientName: true, phone: true },
      });
      if (appt) {
        apptMeta = { id: appt.id, patientName: appt.patientName, phone: appt.phone };
      }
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

export async function getReceptionistPatients(query?: string) {
  const q = query?.trim() ?? "";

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
      take: 200,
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
      take: 200,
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

  const emails = Array.from(directoryMap.keys()).slice(0, 200);
  if (emails.length === 0) {
    return { patients: [] };
  }

  const [alertsByEmail, patientAppointments, patientInvoices] = await Promise.all([
    loadPatientAlertsByEmail(emails),
    prisma.appointment.findMany({
      where: { email: { in: emails } },
      select: {
        id: true,
        email: true,
        date: true,
        time: true,
        status: true,
        doctorId: true,
        serviceId: true,
      },
      take: 500,
      orderBy: [{ date: "asc" }, { time: "asc" }],
    }),
    prisma.patientInvoice.findMany({
      where: { patientEmail: { in: emails } },
      select: { id: true, patientEmail: true, status: true, balanceEgp: true },
      take: 500,
    }),
  ]);

  const apptsByEmail = new Map<string, typeof patientAppointments>();
  for (const appt of patientAppointments) {
    const key = appt.email.toLowerCase();
    const list = apptsByEmail.get(key) ?? [];
    list.push(appt);
    apptsByEmail.set(key, list);
  }

  const invoicesByEmail = new Map<string, typeof patientInvoices>();
  for (const inv of patientInvoices) {
    const key = inv.patientEmail.toLowerCase();
    const list = invoicesByEmail.get(key) ?? [];
    list.push(inv);
    invoicesByEmail.set(key, list);
  }

  const nowMs = Date.now();
  const patients = emails.map((email) => {
    const base = directoryMap.get(email)!;
    const appts = apptsByEmail.get(email) ?? [];
    const invoices = invoicesByEmail.get(email) ?? [];

    const nextVisit =
      appts.find(
        (a) =>
          (ACTIVE_APPOINTMENT_STATUSES as readonly string[]).includes(a.status) &&
          clinicInstant(a.date, a.time) >= nowMs
      ) ?? null;

    const pastCandidates = appts.filter(
      (a) =>
        a.status === "completed" ||
        (a.status !== "cancelled" && clinicInstant(a.date, a.time) < nowMs)
    );
    const latestVisit = pastCandidates.length > 0 ? pastCandidates[pastCandidates.length - 1] : null;

    const unpaidInvoices = invoices.filter((inv) => inv.status === "balance_due");
    const unpaidBalanceEgp = unpaidInvoices.reduce((sum, inv) => sum + inv.balanceEgp, 0);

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
      unpaidBalanceEgp,
      unpaidInvoiceCount: unpaidInvoices.length,
    };
  });

  return { patients };
}

export async function getReceptionistBillingData(filter?: {
  patientEmail?: string;
  status?: string;
}) {
  const invoices = await prisma.patientInvoice.findMany({
    where: {
      ...(filter?.patientEmail ? { patientEmail: filter.patientEmail.trim().toLowerCase() } : {}),
      ...(filter?.status ? { status: filter.status } : {}),
    },
    include: {
      doctor: true,
      items: true,
      user: { select: { name: true, email: true } },
    },
    take: 200,
    orderBy: [{ issuedDate: "desc" }, { createdAt: "desc" }],
  });

  const patientNamesByEmail: Record<string, string> = {};
  for (const inv of invoices) {
    if (inv.user?.name) {
      patientNamesByEmail[inv.patientEmail.toLowerCase()] = inv.user.name;
    }
  }

  return { invoices, patientNamesByEmail };
}

export async function getReceptionistInvoiceById(invoiceId: string) {
  const invoice = await prisma.patientInvoice.findUnique({
    where: { id: invoiceId },
    include: {
      doctor: true,
      items: true,
      user: { select: { name: true, email: true, phone: true } },
      appointment: { include: { service: true, doctor: true } },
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
    const issuedDate = input.issuedDate || new Date().toISOString().slice(0, 10);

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
      include: { doctor: true, items: true },
    });
  });
}

export async function updateReceptionistInvoice(
  invoiceId: string,
  action:
    | { action: "record_payment"; paymentMethod: "cash" | "card" | "other" }
    | { action: "void" }
) {
  return await prisma.$transaction(async (tx) => {
    const existing = await tx.patientInvoice.findUnique({ where: { id: invoiceId } });
    if (!existing) {
      throw new ClinicError("invoice_not_found");
    }

    if (existing.status === "paid") {
      throw new ClinicError(
        action.action === "record_payment" ? "already_paid" : "invalid_transition"
      );
    }

    if (existing.status !== "balance_due") {
      throw new ClinicError("invalid_transition");
    }

    if (action.action === "void") {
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
    } else {
      const receiptNumber = `REC-${Date.now().toString().slice(-6)}`;
      const r = await tx.patientInvoice.updateMany({
        where: { id: invoiceId, status: "balance_due" },
        data: {
          paidAmountEgp: existing.totalFeeEgp,
          balanceEgp: 0,
          status: "paid",
          paymentMethod: action.paymentMethod,
          receiptNumber,
          paidAt: new Date(),
        },
      });
      if (r.count === 0) {
        const latest = await tx.patientInvoice.findUnique({ where: { id: invoiceId } });
        if (latest?.status === "paid") {
          throw new ClinicError("already_paid");
        }
        throw new ClinicError("invalid_transition");
      }
    }

    return (await tx.patientInvoice.findUnique({
      where: { id: invoiceId },
      include: { doctor: true, items: true },
    }))!;
  });
}
