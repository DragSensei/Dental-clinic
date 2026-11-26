import { NextRequest, NextResponse } from "next/server";
import { HttpError, requireRole } from "@/lib/authz";
import {
  getReceptionistPatientIntake,
  upsertReceptionistPatientIntake,
} from "@/lib/clinic-db";
import { toIntakeDTO } from "@/lib/clinic-mappers";
import {
  idParamSchema,
  patientIdQuerySchema,
  receptionistIntakeInputSchema,
} from "@/lib/clinic-schemas";
import { getSearchParams, readJsonBody, toErrorResponse } from "@/lib/http";

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ["receptionist", "admin"]);
    const searchParams = getSearchParams(request);
    const rawPatientId = searchParams.get("patientId")?.trim() || undefined;
    const rawAppointmentId = searchParams.get("appointmentId")?.trim() || undefined;

    if (!rawPatientId && !rawAppointmentId) {
      throw new HttpError(400, "invalid_input");
    }

    const patientId = rawPatientId
      ? patientIdQuerySchema.parse({ patientId: rawPatientId }).patientId
      : undefined;
    const appointmentId = rawAppointmentId
      ? idParamSchema.parse(rawAppointmentId)
      : undefined;

    const data = await getReceptionistPatientIntake({ patientId, appointmentId });
    return NextResponse.json({
      patientId: data.patientId,
      patientName: data.patientName,
      patientPhone: data.patientPhone,
      hasAccount: data.hasAccount,
      allowMedicalHistoryEdit: data.allowMedicalHistoryEdit,
      insuranceSectionEnabled: data.insuranceSectionEnabled,
      intakeForm: data.intakeForm ? toIntakeDTO(data.intakeForm) : null,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await requireRole(request, ["receptionist", "admin"]);
    const body = await readJsonBody(request);
    const parsed = receptionistIntakeInputSchema.parse(body);

    const updated = await upsertReceptionistPatientIntake({
      ...parsed,
      actorRole: user.role === "admin" ? "admin" : "receptionist",
      actorName: user.name || (user.role === "admin" ? "Administrator" : "Receptionist"),
    });

    return NextResponse.json({ intakeForm: toIntakeDTO(updated) });
  } catch (err) {
    return toErrorResponse(err);
  }
}
