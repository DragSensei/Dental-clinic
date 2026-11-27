import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  clinicSettingsSchema,
  patientIntakeInputSchema,
  receptionistIntakeInputSchema,
  updateAccountSchema,
} from "../../src/lib/clinic-schemas.ts";
import { toAccountDTO, toIntakeDTO } from "../../src/lib/clinic-mappers.ts";
import {
  ALLERGIES_LIST,
  MEDICAL_CONDITIONS,
  NO_KNOWN_ALLERGIES,
  NONE_REPORTED,
} from "../../src/lib/intake-constants.ts";
import {
  DEFAULT_VISIT_INFO,
  buildClinicMapUrls,
} from "../../src/lib/visit-info.ts";

describe("medical history workflow contracts", () => {
  it("exports canonical conditions and allergies constants", () => {
    assert.ok(MEDICAL_CONDITIONS.includes("Diabetes"));
    assert.ok(ALLERGIES_LIST.includes("Latex"));
    assert.equal(NONE_REPORTED, "None reported");
    assert.equal(NO_KNOWN_ALLERGIES, "No known allergies");
  });

  it("supports partial clinicSettingsSchema updates and rejects empty payloads", () => {
    const insuranceOnly = clinicSettingsSchema.parse({ insuranceSectionEnabled: false });
    assert.equal(insuranceOnly.insuranceSectionEnabled, false);

    const windowOnly = clinicSettingsSchema.parse({ attendanceConfirmWindowHours: 12 });
    assert.equal(windowOnly.attendanceConfirmWindowHours, 12);

    const visitOnly = clinicSettingsSchema.parse({ visitInfo: DEFAULT_VISIT_INFO });
    assert.equal(visitOnly.visitInfo?.email, DEFAULT_VISIT_INFO.email);

    const plainMap = buildClinicMapUrls("Synapsys Nasr City Cairo Egypt");
    assert.ok(plainMap.embedUrl.includes("q=Synapsys%20Nasr%20City%20Cairo%20Egypt"));
    assert.ok(!plainMap.embedUrl.includes("iwloc="));
    assert.ok(plainMap.externalUrl.includes("query=Synapsys%20Nasr%20City%20Cairo%20Egypt"));

    const urlMap = buildClinicMapUrls("https://www.google.com/maps/search/?api=1&query=30.0561,31.3301");
    assert.ok(urlMap.embedUrl.includes("q=30.0561%2C31.3301"));

    const jsMap = buildClinicMapUrls("javascript:alert(1)");
    assert.ok(
      jsMap.embedUrl.includes(`q=${encodeURIComponent(DEFAULT_VISIT_INFO.mapQuery)}`),
      `Expected javascript: scheme to fall back to default location; got ${jsMap.embedUrl}`
    );
    assert.ok(
      jsMap.externalUrl.includes(`query=${encodeURIComponent(DEFAULT_VISIT_INFO.mapQuery)}`),
      `Expected externalUrl to fall back to default location; got ${jsMap.externalUrl}`
    );
    assert.ok(!jsMap.embedUrl.toLowerCase().includes("javascript"));
    assert.ok(!jsMap.externalUrl.toLowerCase().includes("javascript"));

    const evilUrlMap = buildClinicMapUrls("https://evil.example/?q=x");
    assert.ok(
      evilUrlMap.embedUrl.startsWith("https://maps.google.com/maps?"),
      `Expected non-Google URL to still produce a Google Maps embed URL; got ${evilUrlMap.embedUrl}`
    );
    assert.ok(!evilUrlMap.embedUrl.includes("evil.example"));

    assert.throws(() => clinicSettingsSchema.parse({}));
  });

  it("validates receptionistIntakeInputSchema and patientIntakeInputSchema", () => {
    const recValid = receptionistIntakeInputSchema.parse({
      appointmentId: "appt-1",
      insuranceEnabled: true,
      insuranceProvider: "AXA",
      insuranceMemberId: "AXA-99",
      conditions: ["Diabetes"],
      allergies: ["Latex"],
      medications: "Metformin 500mg",
      receptionistNotes: "Verified ID card and allergy band at desk.",
      confirmStatus: "confirmed",
    });
    assert.equal(recValid.confirmStatus, "confirmed");
    assert.equal(recValid.receptionistNotes, "Verified ID card and allergy band at desk.");

    assert.throws(() =>
      receptionistIntakeInputSchema.parse({
        conditions: [],
        allergies: [],
        confirmStatus: "pending",
      })
    );

    const patMinimal = patientIntakeInputSchema.parse({
      conditions: ["Asthma"],
      allergies: [],
      consentSigned: true,
      signedByName: "Patient Test",
    });
    assert.equal(patMinimal.phone, "");
    assert.equal(patMinimal.emergencyContact, "");

    const accUpdate = updateAccountSchema.parse({ allowMedicalHistoryEdit: true });
    assert.equal(accUpdate.allowMedicalHistoryEdit, true);
  });

  it("maps reception confirmation metadata, notes, and account edit permission in DTOs", () => {
    const confirmedAt = new Date("2026-11-25T10:15:00.000Z");
    const updatedAt = new Date("2026-11-25T10:15:00.000Z");
    const dto = toIntakeDTO({
      patientEmail: "pat@example.com",
      phone: "+20 10 0000 0000",
      emergencyContact: "Sister",
      noChangesVerified: false,
      insuranceEnabled: true,
      insuranceProvider: "MetLife",
      insuranceMemberId: "ML-1",
      conditions: ["Asthma"],
      allergies: ["Latex"],
      medications: "Inhaler",
      receptionistNotes: "Updated after phone screening",
      receptionConfirmed: true,
      receptionConfirmedAt: confirmedAt,
      receptionConfirmedByName: "Nadia Desk",
      lastUpdatedByRole: "receptionist",
      lastUpdatedByName: "Nadia Desk",
      consentSigned: true,
      updatedAt,
    });

    assert.equal(dto.receptionistNotes, "Updated after phone screening");
    assert.equal(dto.receptionConfirmed, true);
    assert.equal(dto.receptionConfirmedAt, confirmedAt.toISOString());
    assert.equal(dto.receptionConfirmedByName, "Nadia Desk");
    assert.equal(dto.lastUpdatedByRole, "receptionist");
    assert.equal(dto.lastUpdatedByName, "Nadia Desk");

    const acc = toAccountDTO({
      id: "user-1",
      name: "Patient One",
      email: "pat@example.com",
      role: "patient",
      status: "active",
      allowMedicalHistoryEdit: true,
      createdAt: updatedAt,
    });
    assert.equal(acc.allowMedicalHistoryEdit, true);
  });
});
