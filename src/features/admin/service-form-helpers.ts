import {
  DEFAULT_SERVICE_IMAGE,
  services as seedServices,
  type Service,
  type ServiceExtendedDetails,
  type ServiceLanguageMode,
} from "@/data/mock/catalog";
import { localizedService } from "@/data/mock/localized-copy";
import type { ErrorKey } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";

export const DURATION_PRESETS = [15, 30, 45, 60, 90, 120] as const;
export const DEFAULT_SERVICE_CATEGORY = "Preventive Care";
export const DEFAULT_SERVICE_DURATION = 45;
export const MIN_SERVICE_DURATION = 15;
export const MAX_SERVICE_DURATION = 180;

export type ExtendedDraft = {
  overview: string;
  procedure: string;
  benefits: string;
  aftercare: string;
};

export type ServiceDraft = {
  mode: ServiceLanguageMode;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  category: string;
  duration: string;
  image: string;
  extendedEn: ExtendedDraft;
  extendedAr: ExtendedDraft;
};

export type ServiceFormPayload = Omit<Service, "id"> & { id?: string };

export type ServiceValidationResult =
  | { ok: true; payload: ServiceFormPayload }
  | { ok: false; errorKey?: ErrorKey; customError?: string };

export const EMPTY_EXTENDED: ExtendedDraft = {
  overview: "",
  procedure: "",
  benefits: "",
  aftercare: "",
};

/**
 * Returns a blank bilingual service draft for new service creation or form reset.
 */
export function createEmptyServiceDraft(): ServiceDraft {
  return {
    mode: "bilingual",
    titleEn: "",
    titleAr: "",
    descriptionEn: "",
    descriptionAr: "",
    category: DEFAULT_SERVICE_CATEGORY,
    duration: String(DEFAULT_SERVICE_DURATION),
    image: DEFAULT_SERVICE_IMAGE,
    extendedEn: { ...EMPTY_EXTENDED },
    extendedAr: { ...EMPTY_EXTENDED },
  };
}

/**
 * Normalizes optional clinical guide fields into controlled textarea strings.
 */
export function toExtendedDraft(details?: ServiceExtendedDetails): ExtendedDraft {
  return {
    overview: details?.overview ?? "",
    procedure: details?.procedure ?? "",
    benefits: details?.benefits ?? "",
    aftercare: details?.aftercare ?? "",
  };
}

/**
 * Collapses empty extended guide sections to undefined when nothing was entered.
 */
export function toOptionalExtended(draft: ExtendedDraft): ServiceExtendedDetails | undefined {
  const overview = draft.overview.trim();
  const procedure = draft.procedure.trim();
  const benefits = draft.benefits.trim();
  const aftercare = draft.aftercare.trim();
  if (!overview && !procedure && !benefits && !aftercare) return undefined;
  return { overview, procedure, benefits, aftercare };
}

/**
 * Counts populated sections inside a single language's extended guide draft.
 */
export function countFilledSections(draft: ExtendedDraft): number {
  return [draft.overview, draft.procedure, draft.benefits, draft.aftercare].filter(
    (v) => v.trim().length > 0
  ).length;
}

/**
 * Counts populated extended guide sections for the draft's primary locale.
 */
export function getActiveClinicalFilledCount(draft: ServiceDraft): number {
  return draft.mode === "ar"
    ? countFilledSections(draft.extendedAr)
    : countFilledSections(draft.extendedEn);
}

/**
 * Hydrates an editable form draft from an existing service or returns create defaults.
 */
export function resolveInitialDraft(service?: Service): ServiceDraft {
  if (!service) {
    return createEmptyServiceDraft();
  }

  const mode: ServiceLanguageMode = service.defaultLocale ?? "bilingual";
  const seed = seedServices.find((item) => item.id === service.id);
  const arResolved = localizedService(service, "ar");

  const titleEn = mode === "ar" ? "" : service.title;
  const descriptionEn = mode === "ar" ? "" : service.description;
  const titleAr =
    mode === "en"
      ? ""
      : service.titleAr ?? (seed && service.title === seed.title ? arResolved.title : "");
  const descriptionAr =
    mode === "en"
      ? ""
      : service.descriptionAr ??
        (seed && service.description === seed.description ? arResolved.description : "");

  const extendedEn =
    mode === "ar" ? { ...EMPTY_EXTENDED } : toExtendedDraft(service.extendedDetails);
  const extendedAr =
    mode === "en"
      ? { ...EMPTY_EXTENDED }
      : toExtendedDraft(
          service.extendedDetailsAr ??
            (seed && service.extendedDetails?.overview === seed.extendedDetails?.overview
              ? seed.extendedDetailsAr
              : undefined)
        );

  return {
    mode,
    titleEn,
    titleAr,
    descriptionEn,
    descriptionAr,
    category: service.category || DEFAULT_SERVICE_CATEGORY,
    duration: String(service.durationMinutes ?? DEFAULT_SERVICE_DURATION),
    image: service.image || DEFAULT_SERVICE_IMAGE,
    extendedEn,
    extendedAr,
  };
}

/**
 * Builds a fallback-safe Service object for the live expandable preview card.
 */
export function buildPreviewService(
  draft: ServiceDraft,
  uiLocale: Locale,
  serviceId?: string
): Service {
  const durationNum = Number(draft.duration);
  const titleEn = draft.titleEn.trim();
  const titleAr = draft.titleAr.trim();
  const descriptionEn = draft.descriptionEn.trim();
  const descriptionAr = draft.descriptionAr.trim();

  return {
    id: serviceId ?? "preview-service",
    title:
      draft.mode === "ar"
        ? titleAr || (uiLocale === "ar" ? "عنوان الخدمة" : "Service title")
        : titleEn || "Service title",
    titleAr:
      draft.mode === "en"
        ? undefined
        : titleAr || (draft.mode === "bilingual" ? undefined : "عنوان الخدمة"),
    description:
      draft.mode === "ar"
        ? descriptionAr || "وصف مختصر يوضح تفاصيل الزيارة والخطوات التالية."
        : descriptionEn ||
          "Clear summary explaining what this consultation covers and next steps.",
    descriptionAr:
      draft.mode === "en"
        ? undefined
        : descriptionAr ||
          (draft.mode === "bilingual"
            ? undefined
            : "وصف مختصر يوضح تفاصيل الزيارة والخطوات التالية."),
    defaultLocale: draft.mode,
    durationMinutes:
      Number.isInteger(durationNum) &&
      durationNum >= MIN_SERVICE_DURATION &&
      durationNum <= MAX_SERVICE_DURATION
        ? durationNum
        : DEFAULT_SERVICE_DURATION,
    category: draft.category,
    image: draft.image.trim() || DEFAULT_SERVICE_IMAGE,
    extendedDetails: toOptionalExtended(draft.extendedEn),
    extendedDetailsAr: toOptionalExtended(draft.extendedAr),
  };
}

/**
 * Validates form inputs according to the active language mode and builds the save payload.
 */
export function validateAndBuildServicePayload({
  draft,
  serviceId,
  missingBilingualError,
}: {
  draft: ServiceDraft;
  serviceId?: string;
  missingBilingualError: string;
}): ServiceValidationResult {
  const minutes = Number(draft.duration);
  if (
    !Number.isInteger(minutes) ||
    minutes < MIN_SERVICE_DURATION ||
    minutes > MAX_SERVICE_DURATION
  ) {
    return { ok: false, errorKey: "duration_range" };
  }

  const titleEn = draft.titleEn.trim();
  const titleAr = draft.titleAr.trim();
  const descriptionEn = draft.descriptionEn.trim();
  const descriptionAr = draft.descriptionAr.trim();

  if (draft.mode === "bilingual") {
    if (!titleEn || !descriptionEn || !titleAr || !descriptionAr) {
      return { ok: false, customError: missingBilingualError };
    }
  } else if (draft.mode === "en") {
    if (!titleEn || !descriptionEn) {
      return { ok: false, errorKey: "invalid_service" };
    }
  } else if (!titleAr || !descriptionAr) {
    return { ok: false, errorKey: "invalid_service" };
  }

  const payload: ServiceFormPayload = {
    ...(serviceId ? { id: serviceId } : {}),
    title: draft.mode === "ar" ? titleAr : titleEn,
    description: draft.mode === "ar" ? descriptionAr : descriptionEn,
    titleAr: draft.mode === "en" ? undefined : titleAr,
    descriptionAr: draft.mode === "en" ? undefined : descriptionAr,
    defaultLocale: draft.mode,
    durationMinutes: minutes,
    category: draft.category.trim() || DEFAULT_SERVICE_CATEGORY,
    image: draft.image.trim() || DEFAULT_SERVICE_IMAGE,
    extendedDetails:
      draft.mode === "ar"
        ? toOptionalExtended(draft.extendedAr)
        : toOptionalExtended(draft.extendedEn),
    extendedDetailsAr:
      draft.mode === "en" ? undefined : toOptionalExtended(draft.extendedAr),
  };

  return { ok: true, payload };
}
