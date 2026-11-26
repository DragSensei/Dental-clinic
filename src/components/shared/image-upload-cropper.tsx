"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import Cropper, { type Area, type Point } from "react-easy-crop";
import {
  ImagePlus,
  Loader2,
  LogOut,
  RotateCcw,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n/locale-provider";
import type { ErrorKey } from "@/i18n/dictionaries";
import {
  cropAndCompressImage,
  renderCroppedPreviewDataUrl,
  type CropPixelArea,
} from "@/lib/image-processing";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_RAW_IMAGE_BYTES,
  type UploadFolder,
} from "@/lib/upload-validation";

export interface ImageUploadCropperProps {
  value: string;
  onChange: (nextUrl: string) => void;
  folder?: UploadFolder;
  aspect?: number;
  maxDimension?: number;
  maxBytes?: number;
  label?: string;
  hint?: string;
  emptyLabel?: string;
  previewVariant?: "doctor" | "service";
  previewName?: string;
  previewSpecialty?: string;
  previewBio?: string;
  previewBadge?: string;
}

export function ImageUploadCropper({
  value,
  onChange,
  folder = "doctors",
  aspect = 1,
  maxDimension = 800,
  maxBytes = 250 * 1024,
  label,
  hint,
  emptyLabel,
  previewVariant = "doctor",
  previewName,
  previewSpecialty,
  previewBio,
  previewBadge,
}: ImageUploadCropperProps) {
  const { locale, t } = useI18n();
  const inputId = useId();
  const zoomInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewSeqRef = useRef(0);
  const sessionUploadsRef = useRef<Set<string>>(new Set());
  const prevValueRef = useRef(value.trim());

  const labels = t.admin.doctors;
  const resolvedLabel = label ?? labels.portraitUrl;
  const resolvedHint = hint ?? labels.portraitUploadHint;
  const resolvedEmptyLabel = emptyLabel ?? labels.noPhotoSelected;
  const isServicePreview = previewVariant === "service";
  const dismissLabel = locale === "ar" ? "إغلاق" : "Dismiss";

  const [dialogOpen, setDialogOpen] = useState(false);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedPixels, setCroppedPixels] = useState<CropPixelArea | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string>("");

  const cleanupSourceUrl = useCallback((url: string | null) => {
    if (url && url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupSourceUrl(sourceUrl);
    };
  }, [cleanupSourceUrl, sourceUrl]);

  const deleteUnsavedUpload = useCallback((urlToDelete: string) => {
    const trimmed = urlToDelete.trim();
    if (!trimmed || !sessionUploadsRef.current.has(trimmed)) return;
    sessionUploadsRef.current.delete(trimmed);
    void fetch("/api/uploads/image", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: trimmed }),
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const next = value.trim();
    const prev = prevValueRef.current;
    if (prev && prev !== next) {
      deleteUnsavedUpload(prev);
    }
    prevValueRef.current = next;
  }, [deleteUnsavedUpload, value]);

  const handleCloseDialog = useCallback(() => {
    if (uploading) return;
    setDialogOpen(false);
    cleanupSourceUrl(sourceUrl);
    setSourceUrl(null);
    setPreviewDataUrl(null);
    setCroppedPixels(null);
    setError("");
  }, [cleanupSourceUrl, sourceUrl, uploading]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError("");
    if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
      setError(t.errors.invalid_image_type);
      return;
    }
    if (file.size > MAX_RAW_IMAGE_BYTES) {
      setError(t.errors.payload_too_large);
      return;
    }

    cleanupSourceUrl(sourceUrl);
    const nextUrl = URL.createObjectURL(file);
    setSourceUrl(nextUrl);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedPixels(null);
    setPreviewDataUrl(null);
    setDialogOpen(true);
  };

  const handleCropComplete = useCallback(
    (_croppedArea: Area, croppedAreaPixels: Area) => {
      const nextCrop: CropPixelArea = {
        x: croppedAreaPixels.x,
        y: croppedAreaPixels.y,
        width: croppedAreaPixels.width,
        height: croppedAreaPixels.height,
      };
      setCroppedPixels(nextCrop);

      if (!sourceUrl) return;
      const seq = ++previewSeqRef.current;
      void renderCroppedPreviewDataUrl(sourceUrl, nextCrop)
        .then((dataUrl) => {
          if (previewSeqRef.current === seq) {
            setPreviewDataUrl(dataUrl);
          }
        })
        .catch(() => {
          // Preview failures stay non-fatal while crop coordinates remain valid.
        });
    },
    [sourceUrl]
  );

  const handleConfirmUpload = async () => {
    if (!sourceUrl || !croppedPixels || uploading) return;
    setError("");
    setUploading(true);
    try {
      const compressed = await cropAndCompressImage(sourceUrl, croppedPixels, {
        maxDimension,
        maxBytes,
      });

      const ext = compressed.mimeType === "image/webp" ? "webp" : "jpg";
      const file = new File([compressed.blob], `upload.${ext}`, {
        type: compressed.mimeType,
      });
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", folder);

      const response = await fetch("/api/uploads/image", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };

      if (!response.ok || !payload.url) {
        const key = (payload.error ?? "upload_failed") as ErrorKey;
        setError(t.errors[key] ?? t.errors.upload_failed);
        return;
      }

      const previousUrl = value.trim();
      sessionUploadsRef.current.add(payload.url);
      if (previousUrl && previousUrl !== payload.url) {
        deleteUnsavedUpload(previousUrl);
      }

      onChange(payload.url);
      setDialogOpen(false);
      cleanupSourceUrl(sourceUrl);
      setSourceUrl(null);
      setPreviewDataUrl(null);
      setCroppedPixels(null);
    } catch {
      setError(t.errors.upload_failed);
    } finally {
      setUploading(false);
    }
  };

  const trimmedValue = value.trim();
  const cardTitle =
    previewName?.trim() ||
    (isServicePreview
      ? locale === "ar"
        ? "اسم الخدمة"
        : "Service title"
      : locale === "ar"
      ? "د. اسم الطبيب"
      : "Dr. Clinician");
  const cardCategory =
    previewSpecialty?.trim() ||
    (isServicePreview
      ? locale === "ar"
        ? "رعاية وقائية"
        : "Preventive Care"
      : locale === "ar"
      ? "طب الأسنان"
      : "General Dentistry");
  const cardBio =
    previewBio?.trim() ||
    (isServicePreview
      ? locale === "ar"
        ? "وصف مختصر يوضح تفاصيل الزيارة والخطوات التالية."
        : "Clear summary explaining what this consultation covers and next steps."
      : locale === "ar"
      ? "استشارات لطيفة ورعاية أسنان دقيقة تركز على راحة المريض."
      : "Gentle explain-first consultations and precision clinical care.");
  const cardBadge =
    previewBadge?.trim() ||
    (isServicePreview
      ? locale === "ar"
        ? "45 دقيقة"
        : "45 min"
      : locale === "ar"
      ? "خبرة سريرية"
      : "10 yrs exp");

  return (
    <div className="space-y-2.5">
      <div className="space-y-1">
        <Label htmlFor={inputId}>{resolvedLabel}</Label>
        <p className="text-xs text-muted-foreground">{resolvedHint}</p>
      </div>

      <input
        ref={fileInputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="sr-only"
      />

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-background/60 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          {trimmedValue ? (
            <img
              src={trimmedValue}
              alt={resolvedLabel}
              className={
                isServicePreview
                  ? "h-14 w-24 shrink-0 rounded-xl border border-border bg-muted object-cover object-center"
                  : "size-16 shrink-0 rounded-2xl border border-border bg-muted object-cover object-top"
              }
            />
          ) : (
            <span
              className={
                isServicePreview
                  ? "grid h-14 w-24 shrink-0 place-items-center rounded-xl border border-dashed border-border bg-muted/50 text-muted-foreground"
                  : "grid size-16 shrink-0 place-items-center rounded-2xl border border-dashed border-border bg-muted/50 text-muted-foreground"
              }
            >
              <ImagePlus aria-hidden="true" className="size-6" />
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {trimmedValue ? labels.replacePhotoBtn : resolvedEmptyLabel}
            </p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">JPG, PNG, WebP</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-11 gap-2 rounded-xl px-4 text-sm font-semibold"
          >
            <Upload aria-hidden="true" className="size-4" />
            <span>{trimmedValue ? labels.replacePhotoBtn : labels.uploadPhotoBtn}</span>
          </Button>
          {trimmedValue && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setError("");
                deleteUnsavedUpload(trimmedValue);
                onChange("");
              }}
              className="min-h-11 gap-1.5 rounded-xl px-3.5 text-sm"
            >
              <Trash2 aria-hidden="true" className="size-4" />
              <span>{labels.removePhotoBtn}</span>
            </Button>
          )}
        </div>
      </div>

      {!dialogOpen && error && (
        <AlertErrorWithEverything
          description={error}
          onDismiss={() => setError("")}
          dismissLabel={dismissLabel}
        />
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) handleCloseDialog();
        }}
      >
        <DialogContent className="max-h-dvh overflow-y-auto rounded-2xl p-6 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{labels.cropDialogTitle}</DialogTitle>
            <DialogDescription>{labels.cropDialogDesc}</DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            {/* Cropper Stage & Zoom Controls */}
            <div className="space-y-3">
              <div className="relative h-72 w-full overflow-hidden rounded-xl border border-border bg-muted sm:h-80">
                {sourceUrl && (
                  <Cropper
                    image={sourceUrl}
                    crop={crop}
                    zoom={zoom}
                    aspect={aspect}
                    showGrid
                    onCropChange={setCrop}
                    onZoomChange={setZoom}
                    onCropComplete={handleCropComplete}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/30 px-3 py-2">
                <Label htmlFor={zoomInputId} className="text-xs font-medium text-muted-foreground">
                  {labels.cropZoomLabel}
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Zoom out"
                  onClick={() => setZoom((prev) => Math.max(1, Number((prev - 0.15).toFixed(2))))}
                >
                  <ZoomOut aria-hidden="true" className="size-4" />
                </Button>
                <input
                  id={zoomInputId}
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="h-2 min-w-28 flex-1 cursor-pointer accent-primary"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Zoom in"
                  onClick={() => setZoom((prev) => Math.min(3, Number((prev + 0.15).toFixed(2))))}
                >
                  <ZoomIn aria-hidden="true" className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCrop({ x: 0, y: 0 });
                    setZoom(1);
                  }}
                  className="gap-1.5 rounded-lg text-xs"
                >
                  <RotateCcw aria-hidden="true" className="size-3.5" />
                  <span>{labels.cropResetBtn}</span>
                </Button>
              </div>
            </div>

            {/* Live Previews Under Cropper */}
            <section className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-primary">
                {labels.cropPreviewHeading}
              </p>

              {isServicePreview ? (
                <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
                  {/* 1. Service Landing Card Preview */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      {labels.cropCardPreviewLabel}
                    </p>
                    <div className="rounded-2xl border border-brand-border bg-card p-3 shadow-xs">
                      <div className="relative aspect-16/10 w-full overflow-hidden rounded-xl bg-muted">
                        {previewDataUrl ? (
                          <img
                            src={previewDataUrl}
                            alt={labels.cropCardPreviewLabel}
                            className="h-full w-full object-cover object-center"
                          />
                        ) : (
                          <div className="grid h-full w-full place-items-center text-muted-foreground">
                            <Loader2 className="size-5 animate-spin" />
                          </div>
                        )}
                        <span className="absolute top-2.5 start-2.5 rounded-full bg-background/90 px-2.5 py-0.5 text-xs font-semibold text-brand-primary shadow-xs backdrop-blur-md">
                          {cardCategory}
                        </span>
                      </div>
                      <div className="mt-3 min-w-0">
                        <p className="line-clamp-2 text-xs text-muted-foreground">{cardBio}</p>
                        <p className="mt-1 truncate text-sm font-bold text-foreground">
                          {cardTitle}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 2. Expanded Details Banner Preview */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t.admin.services.cropExpandedPreviewLabel}
                    </p>
                    <div className="overflow-hidden rounded-2xl border border-brand-border bg-card shadow-xs">
                      <div className="relative aspect-2/1 w-full overflow-hidden bg-muted before:pointer-events-none before:absolute before:inset-x-0 before:bottom-0 before:z-10 before:h-10 before:bg-gradient-to-t before:from-card/90 before:to-transparent">
                        {previewDataUrl ? (
                          <img
                            src={previewDataUrl}
                            alt={t.admin.services.cropExpandedPreviewLabel}
                            className="h-full w-full object-cover object-center"
                          />
                        ) : (
                          <div className="grid h-full w-full place-items-center text-muted-foreground">
                            <Loader2 className="size-5 animate-spin" />
                          </div>
                        )}
                        <span className="absolute top-2.5 start-2.5 z-20 rounded-full bg-background/90 px-2.5 py-0.5 text-xs font-semibold text-brand-primary shadow-xs backdrop-blur-md">
                          {cardCategory}
                        </span>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                            {cardBio}
                          </p>
                          <span className="shrink-0 rounded-full bg-brand-subtle px-2 py-0.5 text-xs font-semibold text-brand-primary">
                            {cardBadge}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-sm font-bold text-foreground">
                          {cardTitle}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
                  {/* 1. Landing Page Card Preview */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      {labels.cropCardPreviewLabel}
                    </p>
                    <div className="rounded-2xl border border-brand-border bg-card p-3 shadow-xs">
                      <div className="relative aspect-4/3 w-full overflow-hidden rounded-xl bg-muted">
                        {previewDataUrl ? (
                          <img
                            src={previewDataUrl}
                            alt={labels.cropCardPreviewLabel}
                            className="h-full w-full object-cover object-top"
                          />
                        ) : (
                          <div className="grid h-full w-full place-items-center text-muted-foreground">
                            <Loader2 className="size-5 animate-spin" />
                          </div>
                        )}
                        <span className="absolute top-2.5 start-2.5 rounded-full bg-background/90 px-2.5 py-0.5 text-xs font-semibold text-brand-primary shadow-xs backdrop-blur-md">
                          {cardCategory}
                        </span>
                      </div>
                      <div className="mt-3 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-foreground">{cardTitle}</p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                            {cardBio}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                          {cardBadge}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 2. Dashboard Sidebar Bottom-Left Chip Preview */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      {labels.cropSidebarPreviewLabel}
                    </p>
                    <div className="rounded-3xl border border-border bg-card p-3 shadow-xs">
                      <div className="border-t border-border pt-3">
                        <div className="flex items-center gap-3 rounded-2xl border border-border/70 bg-muted/40 p-2.5">
                          <div className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/15">
                            {previewDataUrl ? (
                              <img
                                src={previewDataUrl}
                                alt={labels.cropSidebarPreviewLabel}
                                className="size-full object-cover object-top"
                              />
                            ) : (
                              <Loader2 className="size-4 animate-spin text-brand-link" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-foreground">
                              {cardTitle}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {t.doctor.schedule.roleLabel}
                            </p>
                          </div>
                          <span
                            aria-hidden="true"
                            className="grid size-8 shrink-0 place-items-center rounded-xl text-muted-foreground"
                          >
                            <LogOut className="size-4 rtl:-scale-x-100" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>

          {error && (
            <AlertErrorWithEverything
              description={error}
              onDismiss={() => setError("")}
              dismissLabel={dismissLabel}
            />
          )}

          <DialogFooter className="-mx-6 -mb-6 mt-2 px-6">
            <Button
              type="button"
              variant="outline"
              onClick={handleCloseDialog}
              disabled={uploading}
              className="min-h-11"
            >
              {labels.cropCancel}
            </Button>
            <Button
              type="button"
              variant="accent"
              onClick={handleConfirmUpload}
              disabled={uploading || !croppedPixels}
              className="min-h-11 gap-2 font-semibold"
            >
              {uploading ? (
                <>
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                  <span>{labels.cropUploading}</span>
                </>
              ) : (
                <>
                  <Upload aria-hidden="true" className="size-4" />
                  <span>{labels.cropUploadSubmit}</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
