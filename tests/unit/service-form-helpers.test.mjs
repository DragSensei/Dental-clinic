import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SERVICE_IMAGE } from "../../src/data/clinic-contracts.ts";
import { services as seedServices } from "../../src/data/mock/catalog.ts";
import {
  buildPreviewService,
  countFilledSections,
  createEmptyServiceDraft,
  getActiveClinicalFilledCount,
  resolveInitialDraft,
  toExtendedDraft,
  toOptionalExtended,
  validateAndBuildServicePayload,
} from "../../src/features/admin/service-form-helpers.ts";

describe("service-form pure draft, preview, and payload helpers", () => {
  it("normalizes and counts extended clinical guide drafts accurately", () => {
    const empty = toExtendedDraft();
    assert.deepEqual(empty, {
      overview: "",
      procedure: "",
      benefits: "",
      aftercare: "",
    });
    assert.equal(toOptionalExtended({ ...empty, overview: "   " }), undefined);
    assert.deepEqual(
      toOptionalExtended({
        overview: "  Routine exam  ",
        procedure: "",
        benefits: " Early detection ",
        aftercare: "",
      }),
      {
        overview: "Routine exam",
        procedure: "",
        benefits: "Early detection",
        aftercare: "",
      }
    );
    assert.equal(
      countFilledSections({
        overview: "a",
        procedure: "   ",
        benefits: "b",
        aftercare: "c",
      }),
      3
    );

    const draft = createEmptyServiceDraft();
    draft.extendedEn.overview = "EN overview";
    draft.extendedAr.overview = "AR overview";
    draft.extendedAr.aftercare = "AR aftercare";
    assert.equal(getActiveClinicalFilledCount(draft), 1);
    assert.equal(getActiveClinicalFilledCount({ ...draft, mode: "ar" }), 2);
  });

  it("resolves create defaults and hydrates edit drafts across language modes", () => {
    const fresh = resolveInitialDraft();
    assert.equal(fresh.mode, "bilingual");
    assert.equal(fresh.category, "Preventive Care");
    assert.equal(fresh.duration, "45");
    assert.equal(fresh.image, DEFAULT_SERVICE_IMAGE);

    const seed = seedServices[0];
    assert.ok(seed, "Expected at least one seeded service");
    const hydratedSeed = resolveInitialDraft(seed);
    assert.equal(hydratedSeed.mode, "bilingual");
    assert.equal(hydratedSeed.titleEn, seed.title);
    assert.ok(hydratedSeed.titleAr.length > 0);
    assert.ok(hydratedSeed.descriptionAr.length > 0);

    const customService = {
      id: "srv-custom",
      title: "Custom Checkup",
      titleAr: "فحص مخصص",
      description: "English description",
      descriptionAr: "وصف عربي",
      defaultLocale: "en",
      durationMinutes: 60,
      category: "Preventive Care",
      image: "/images/custom.jpg",
      extendedDetails: {
        overview: "En overview",
        procedure: "",
        benefits: "",
        aftercare: "",
      },
      extendedDetailsAr: {
        overview: "Ar overview",
        procedure: "",
        benefits: "",
        aftercare: "",
      },
    };

    const enOnlyDraft = resolveInitialDraft(customService);
    assert.equal(enOnlyDraft.mode, "en");
    assert.equal(enOnlyDraft.titleEn, "Custom Checkup");
    assert.equal(enOnlyDraft.titleAr, "");
    assert.equal(enOnlyDraft.descriptionAr, "");
    assert.equal(enOnlyDraft.extendedEn.overview, "En overview");
    assert.equal(enOnlyDraft.extendedAr.overview, "");

    const arOnlyDraft = resolveInitialDraft({
      ...customService,
      defaultLocale: "ar",
      title: "فحص عربي",
      titleAr: undefined,
      description: "وصف عربي فقط",
      descriptionAr: undefined,
    });
    assert.equal(arOnlyDraft.mode, "ar");
    assert.equal(arOnlyDraft.titleEn, "");
    assert.equal(arOnlyDraft.descriptionEn, "");
    assert.equal(arOnlyDraft.titleAr, "");
    assert.equal(arOnlyDraft.extendedEn.overview, "");
    assert.equal(arOnlyDraft.extendedAr.overview, "Ar overview");
  });

  it("builds preview Service objects with safe fallbacks", () => {
    const draft = createEmptyServiceDraft();
    draft.duration = "999";
    draft.image = "  ";
    const fallbackEn = buildPreviewService(draft, "en");
    assert.equal(fallbackEn.id, "preview-service");
    assert.equal(fallbackEn.title, "Service title");
    assert.equal(fallbackEn.durationMinutes, 45);
    assert.equal(fallbackEn.image, DEFAULT_SERVICE_IMAGE);
    assert.equal(fallbackEn.titleAr, undefined);

    const arPreview = buildPreviewService(
      { ...draft, mode: "ar", duration: "60" },
      "ar",
      "srv-42"
    );
    assert.equal(arPreview.id, "srv-42");
    assert.equal(arPreview.title, "عنوان الخدمة");
    assert.equal(arPreview.titleAr, "عنوان الخدمة");
    assert.equal(arPreview.durationMinutes, 60);
  });

  it("validates duration and required locale fields before building save payloads", () => {
    const missingBilingualError = "Missing bilingual fields";

    for (const badDuration of ["10", "181", "45.5", "abc"]) {
      const res = validateAndBuildServicePayload({
        draft: { ...createEmptyServiceDraft(), duration: badDuration },
        missingBilingualError,
      });
      assert.deepEqual(res, { ok: false, errorKey: "duration_range" });
    }

    const missingArInBilingual = validateAndBuildServicePayload({
      draft: {
        ...createEmptyServiceDraft(),
        titleEn: "Exam",
        descriptionEn: "Full exam",
        titleAr: " ",
        descriptionAr: "وصف",
      },
      missingBilingualError,
    });
    assert.deepEqual(missingArInBilingual, {
      ok: false,
      customError: missingBilingualError,
    });

    const missingEnOnly = validateAndBuildServicePayload({
      draft: {
        ...createEmptyServiceDraft(),
        mode: "en",
        titleEn: "Exam",
        descriptionEn: " ",
      },
      missingBilingualError,
    });
    assert.deepEqual(missingEnOnly, { ok: false, errorKey: "invalid_service" });

    const missingArOnly = validateAndBuildServicePayload({
      draft: {
        ...createEmptyServiceDraft(),
        mode: "ar",
        titleAr: "فحص",
        descriptionAr: "",
      },
      missingBilingualError,
    });
    assert.deepEqual(missingArOnly, { ok: false, errorKey: "invalid_service" });

    const validEn = validateAndBuildServicePayload({
      draft: {
        ...createEmptyServiceDraft(),
        mode: "en",
        titleEn: "  Checkup  ",
        descriptionEn: "  Comprehensive exam ",
        titleAr: "Ignored Arabic",
        descriptionAr: "Ignored Arabic Desc",
        category: "  ",
        duration: "30",
        image: "  ",
        extendedEn: {
          overview: " En overview ",
          procedure: "",
          benefits: "",
          aftercare: "",
        },
        extendedAr: {
          overview: " Ignored Ar overview ",
          procedure: "",
          benefits: "",
          aftercare: "",
        },
      },
      serviceId: "srv-edit-1",
      missingBilingualError,
    });

    assert.equal(validEn.ok, true);
    if (validEn.ok) {
      assert.deepEqual(validEn.payload, {
        id: "srv-edit-1",
        title: "Checkup",
        description: "Comprehensive exam",
        titleAr: undefined,
        descriptionAr: undefined,
        defaultLocale: "en",
        durationMinutes: 30,
        category: "Preventive Care",
        image: DEFAULT_SERVICE_IMAGE,
        extendedDetails: {
          overview: "En overview",
          procedure: "",
          benefits: "",
          aftercare: "",
        },
        extendedDetailsAr: undefined,
      });
    }

    const validArCreate = validateAndBuildServicePayload({
      draft: {
        ...createEmptyServiceDraft(),
        mode: "ar",
        titleAr: "  فحص شامل ",
        descriptionAr: " وصف واضح ",
        duration: "90",
        extendedAr: {
          overview: " نظرة ",
          procedure: "",
          benefits: "",
          aftercare: "",
        },
      },
      missingBilingualError,
    });

    assert.equal(validArCreate.ok, true);
    if (validArCreate.ok) {
      assert.equal("id" in validArCreate.payload, false);
      assert.equal(validArCreate.payload.title, "فحص شامل");
      assert.equal(validArCreate.payload.titleAr, "فحص شامل");
      assert.equal(validArCreate.payload.extendedDetails?.overview, "نظرة");
      assert.equal(validArCreate.payload.extendedDetailsAr?.overview, "نظرة");
    }
  });
});
