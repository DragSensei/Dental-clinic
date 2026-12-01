import { NextRequest, NextResponse } from "next/server";
import { assertDoctorPatientRelation, requireDoctorRecord, requireRole } from "@/lib/authz";
import { getDoctorPatientChart } from "@/lib/clinic-db";
import {
  toAppointmentDTO,
  toCareSummaryDTO,
  toIntakeDTO,
  toTreatmentPlanDTO,
} from "@/lib/clinic-mappers";
import { paginationQuerySchema, patientIdQuerySchema } from "@/lib/clinic-schemas";
import { getSearchParams, toErrorResponse } from "@/lib/http";
import { resolvePatientEmailFromId } from "@/server/clinic-db/shared";

export async function GET(request: NextRequest) {
  try {
    // Require doctor role and profile before loading patient chart.
    const user = await requireRole(request, ["doctor"]);
    const doctor = await requireDoctorRecord(user);
    const searchParams = getSearchParams(request);
    const { patientId } = patientIdQuerySchema.parse({
      patientId: searchParams.get("patientId") ?? "",
    });

    const rawPatientEmail = await resolvePatientEmailFromId(patientId);
    const patientScope = await assertDoctorPatientRelation(doctor.id, rawPatientEmail);
    const chart = await getDoctorPatientChart(doctor.id, patientScope, {
      limit: paginationQuerySchema.shape.limit.parse(searchParams.get("limit") ?? undefined),
      appointmentsCursor: paginationQuerySchema.shape.cursor.parse(searchParams.get("appointmentsCursor") ?? undefined),
      careSummariesCursor: paginationQuerySchema.shape.cursor.parse(searchParams.get("careSummariesCursor") ?? undefined),
    });

    return NextResponse.json({
      patient: chart.patient,
      intakeForm: chart.intakeForm ? toIntakeDTO(chart.intakeForm) : null,
      treatmentPlan: chart.treatmentPlan ? toTreatmentPlanDTO(chart.treatmentPlan) : null,
      appointments: chart.appointments.map(toAppointmentDTO),
      careSummaries: chart.careSummaries.map(toCareSummaryDTO),
      nextAppointmentsCursor: chart.nextAppointmentsCursor,
      nextCareSummariesCursor: chart.nextCareSummariesCursor,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
