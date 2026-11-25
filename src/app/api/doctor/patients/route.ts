import { NextRequest, NextResponse } from "next/server";
import { HttpError, requireDoctorRecord, requireRole } from "@/lib/authz";
import { getDoctorPatientChart } from "@/lib/clinic-db";
import {
  toAppointmentDTO,
  toCareSummaryDTO,
  toIntakeDTO,
  toTreatmentPlanDTO,
} from "@/lib/clinic-mappers";
import { toErrorResponse } from "@/lib/http";
import { resolvePatientEmailFromId } from "@/server/clinic-db/shared";

export async function GET(request: NextRequest) {
  try {
    // Require doctor role and profile before loading patient chart.
    const user = await requireRole(request, ["doctor"]);
    const doctor = await requireDoctorRecord(user);
    const searchParams =
      request.nextUrl?.searchParams ?? new URL(request.url).searchParams;
    const rawPatientId = searchParams.get("patientId")?.trim() ?? "";
    if (!rawPatientId) {
      throw new HttpError(400, "invalid_input");
    }

    const patientEmail = await resolvePatientEmailFromId(rawPatientId);
    const chart = await getDoctorPatientChart(doctor.id, patientEmail);

    return NextResponse.json({
      patient: chart.patient,
      intakeForm: chart.intakeForm ? toIntakeDTO(chart.intakeForm) : null,
      treatmentPlan: chart.treatmentPlan ? toTreatmentPlanDTO(chart.treatmentPlan) : null,
      appointments: chart.appointments.map(toAppointmentDTO),
      careSummaries: chart.careSummaries.map(toCareSummaryDTO),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
