import { NextRequest, NextResponse } from "next/server";
import { HttpError, requireRole } from "@/lib/authz";
import {
  getReceptionistPatientIntake,
  upsertReceptionistPatientIntake,
} from "@/lib/clinic-db";
import { toIntakeDTO } from "@/lib/clinic-mappers";
import { receptionistIntakeInputSchema } from "@/lib/clinic-schemas";
import { readJsonBody, toErrorResponse } from "@/lib/http";

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ["receptionist", "admin"]);
    const searchParams =
      request.nextUrl?.searchParams ?? new URL(request.url).searchParams;
    const patientId = searchParams.get("patientId")?.trim() || undefined;
    const appointmentId = searchParams.get("appointmentId")?.trim() || undefined;

    if (!patientId && !appointmentId) {
      throw new HttpError(400, "invalid_input");
    }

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
