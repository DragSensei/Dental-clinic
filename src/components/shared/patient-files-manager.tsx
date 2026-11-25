"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileImage,
  FileText,
  FolderOpen,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ALLOWED_PATIENT_FILE_MIME_TYPES,
  formatBytesLabel,
  MAX_PATIENT_FILE_BYTES,
  PATIENT_FILE_CATEGORIES,
  type PatientFileCategory,
} from "@/lib/upload-validation";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AppCombobox, type ComboboxOption } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HoldButton } from "@/components/ui/hold-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

export type PatientFileItem = {
  id: string;
  patientEmail: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  category: PatientFileCategory;
  notes?: string;
  uploadedById?: string;
  uploadedByRole: string;
  createdAt: string;
};

export type PatientFilesManagerProps = {
  patientId?: string;
  patientEmail?: string;
  canUpload?: boolean;
  canDelete?: boolean;
  defaultCategory?: PatientFileCategory;
  title?: string;
  description?: string;
  onFilesChanged?: (count: number) => void;
};

type CategoryFilter = "all" | PatientFileCategory;

async function requestPatientFiles(target: {
  patientId?: string;
  email?: string;
}): Promise<{ files: PatientFileItem[]; errorCode?: string; failed?: boolean }> {
  try {
    const query = target.patientId
      ? `patientId=${encodeURIComponent(target.patientId)}`
      : `email=${encodeURIComponent(target.email ?? "")}`;
    const res = await fetch(`/api/patient-files?${query}`, {
      credentials: "include",
      cache: "no-store",
    });
    const body = (await res.json().catch(() => ({}))) as {
      files?: PatientFileItem[];
      error?: string;
    };
    if (!res.ok) {
      return { files: [], errorCode: body.error, failed: true };
    }
    return { files: Array.isArray(body.files) ? body.files : [] };
  } catch {
    return { files: [], failed: true };
  }
}

export function PatientFilesManager({
  patientId,
  patientEmail,
  canUpload = true,
  canDelete = true,
  defaultCategory = "medical_history",
  title,
  description,
  onFilesChanged,
}: PatientFilesManagerProps) {
  const { formatDate, t } = useI18n();
  const copy = t.patientFiles;
  const fileInputId = useId();
  const notesInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const onFilesChangedRef = useRef(onFilesChanged);
  useEffect(() => {
    onFilesChangedRef.current = onFilesChanged;
  }, [onFilesChanged]);

  const normalizedId = patientId?.trim() ?? "";
  const normalizedEmail = patientEmail?.trim().toLowerCase() ?? "";
  const hasTarget = Boolean(normalizedId || normalizedEmail);
  const [files, setFiles] = useState<PatientFileItem[]>([]);
  const [loading, setLoading] = useState(() => hasTarget);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [filter, setFilter] = useState<CategoryFilter>("all");

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [category, setCategory] = useState<PatientFileCategory>(defaultCategory);
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const [previewFile, setPreviewFile] = useState<PatientFileItem | null>(null);

  useEffect(() => {
    let active = true;
    if (!hasTarget) {
      return () => {
        active = false;
      };
    }
    void requestPatientFiles({
      patientId: normalizedId || undefined,
      email: normalizedEmail || undefined,
    }).then((result) => {
      if (!active) return;
      if (result.failed) {
        setErrorMsg(
          result.errorCode && result.errorCode in t.errors
            ? t.errors[result.errorCode as keyof typeof t.errors]
            : t.patientFiles.loadFailed
        );
        setLoading(false);
        return;
      }
      setErrorMsg("");
      setFiles(result.files);
      onFilesChangedRef.current?.(result.files.length);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [hasTarget, normalizedId, normalizedEmail, t]);

  const handleRetryLoad = async () => {
    if (!hasTarget) return;
    setLoading(true);
    setErrorMsg("");
    const result = await requestPatientFiles({
      patientId: normalizedId || undefined,
      email: normalizedEmail || undefined,
    });
    if (result.failed) {
      setErrorMsg(
        result.errorCode && result.errorCode in t.errors
          ? t.errors[result.errorCode as keyof typeof t.errors]
          : copy.loadFailed
      );
      setLoading(false);
      return;
    }
    setFiles(result.files);
    onFilesChangedRef.current?.(result.files.length);
    setLoading(false);
  };

  const categoryLabels: Record<PatientFileCategory, string> = useMemo(
    () => ({
      medical_history: copy.categoryMedicalHistory,
      xray_scan: copy.categoryXrayScan,
      lab_report: copy.categoryLabReport,
      other: copy.categoryOther,
    }),
    [copy]
  );

  const categoryOptions: ComboboxOption[] = useMemo(
    () =>
      PATIENT_FILE_CATEGORIES.map((cat) => ({
        value: cat,
        label: categoryLabels[cat],
      })),
    [categoryLabels]
  );

  const roleLabels: Record<string, string> = {
    patient: copy.rolePatient,
    receptionist: copy.roleReceptionist,
    doctor: copy.roleDoctor,
    admin: copy.roleAdmin,
  };

  const filteredFiles = useMemo(
    () =>
      filter === "all"
        ? files
        : files.filter((item) => item.category === filter),
    [files, filter]
  );

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg("");
    setSuccessMsg("");
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_PATIENT_FILE_BYTES) {
      setSelectedFile(null);
      event.target.value = "";
      setErrorMsg(copy.fileTooLargeError);
      return;
    }
    if (
      file.type &&
      !(ALLOWED_PATIENT_FILE_MIME_TYPES as readonly string[]).includes(file.type)
    ) {
      setSelectedFile(null);
      event.target.value = "";
      setErrorMsg(copy.invalidTypeError);
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async () => {
    setErrorMsg("");
    setSuccessMsg("");
    if (!selectedFile) {
      setErrorMsg(copy.fileRequiredError);
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      if (normalizedId) {
        formData.append("patientId", normalizedId);
      } else if (normalizedEmail) {
        formData.append("patientEmail", normalizedEmail);
      }
      formData.append("category", category);
      if (notes.trim()) {
        formData.append("notes", notes.trim());
      }

      const res = await fetch("/api/patient-files", {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      const body = (await res.json().catch(() => ({}))) as {
        file?: PatientFileItem;
        error?: string;
      };

      if (!res.ok || !body.file) {
        const errCode = body.error;
        setErrorMsg(
          errCode && errCode in t.errors
            ? t.errors[errCode as keyof typeof t.errors]
            : copy.uploadFailed
        );
        return;
      }

      const nextList = [body.file, ...files];
      setFiles(nextList);
      onFilesChanged?.(nextList.length);
      setSelectedFile(null);
      setNotes("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setSuccessMsg(copy.uploadSuccess);
    } catch {
      setErrorMsg(copy.uploadFailed);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (fileId: string) => {
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const res = await fetch(`/api/patient-files/${encodeURIComponent(fileId)}`, {
        method: "DELETE",
        credentials: "include",
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        const errCode = body.error;
        setErrorMsg(
          errCode && errCode in t.errors
            ? t.errors[errCode as keyof typeof t.errors]
            : copy.deleteFailed
        );
        return;
      }
      const nextList = files.filter((item) => item.id !== fileId);
      setFiles(nextList);
      onFilesChanged?.(nextList.length);
      if (previewFile?.id === fileId) setPreviewFile(null);
    } catch {
      setErrorMsg(copy.deleteFailed);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="border-b border-border pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-subtle text-brand-primary">
              <FolderOpen aria-hidden="true" className="size-5" />
            </span>
            <div>
              <CardTitle className="text-lg sm:text-xl">
                {title || copy.title}
              </CardTitle>
              <CardDescription className="mt-1 text-sm">
                {description || copy.subtitle}
              </CardDescription>
            </div>
          </div>
          <Badge variant="secondary" className="tabular-nums text-xs font-semibold">
            {interpolate(copy.fileCountBadge, { count: files.length })}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {errorMsg && (
          <AlertErrorWithEverything
            description={errorMsg}
            onRetry={() => void handleRetryLoad()}
            onDismiss={() => setErrorMsg("")}
            retryLabel={t.doctor.chart.retry}
            dismissLabel={t.doctor.chart.dismiss}
          />
        )}

        {successMsg && (
          <Alert className="border-primary/30 bg-brand-subtle text-foreground">
            <CheckCircle2 aria-hidden="true" className="size-4 text-brand-primary" />
            <AlertTitle className="text-sm font-semibold">{successMsg}</AlertTitle>
          </Alert>
        )}

        {canUpload && (
          <div className="space-y-4 rounded-2xl border border-dashed border-border bg-muted/25 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">{copy.uploadTitle}</h3>
              <span className="text-xs text-muted-foreground">{copy.uploadHint}</span>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={fileInputId} className="text-sm font-medium">
                  {copy.chooseFile}
                </Label>
                <Input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  disabled={uploading}
                  className="min-h-11 cursor-pointer bg-background file:me-3 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-foreground"
                />
                {selectedFile && (
                  <p className="text-xs font-medium text-brand-primary">
                    {interpolate(copy.selectedFileLabel, {
                      name: selectedFile.name,
                      size: formatBytesLabel(selectedFile.size),
                    })}
                  </p>
                )}
              </div>

              <AppCombobox
                label={copy.categoryLabel}
                options={categoryOptions}
                value={category}
                readOnly
                disabled={uploading}
                onValueChange={(next) => {
                  if ((PATIENT_FILE_CATEGORIES as readonly string[]).includes(next)) {
                    setCategory(next as PatientFileCategory);
                  }
                }}
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1 space-y-1.5">
                <Label htmlFor={notesInputId} className="text-sm font-medium">
                  {copy.notesLabel}
                </Label>
                <Input
                  id={notesInputId}
                  value={notes}
                  maxLength={500}
                  disabled={uploading}
                  placeholder={copy.notesPlaceholder}
                  onChange={(e) => setNotes(e.target.value)}
                  className="min-h-11 bg-background"
                />
              </div>

              <Button
                type="button"
                variant="accent"
                disabled={uploading || !selectedFile}
                onClick={() => void handleUpload()}
                className="min-h-11 shrink-0 gap-2 rounded-xl px-5 font-semibold"
              >
                <Upload aria-hidden="true" className="size-4" />
                <span>{uploading ? copy.uploadingBtn : copy.uploadBtn}</span>
              </Button>
            </div>
          </div>
        )}

        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {(["all", ...PATIENT_FILE_CATEGORIES] as const).map((cat) => {
            const active = filter === cat;
            const label = cat === "all" ? copy.filterAll : categoryLabels[cat];
            return (
              <Button
                key={cat}
                type="button"
                size="sm"
                variant={active ? "default" : "outline"}
                aria-pressed={active}
                onClick={() => setFilter(cat)}
                className="min-h-11 rounded-full px-4 text-xs font-semibold"
              >
                {label}
              </Button>
            );
          })}
        </div>

        {/* File List */}
        {loading ? (
          <div role="status" aria-busy="true" className="space-y-3">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-4 py-10 text-center">
            <p className="text-sm font-semibold text-foreground">{copy.emptyTitle}</p>
            <p className="mt-1 text-xs text-muted-foreground">{copy.emptyDesc}</p>
          </div>
        ) : (
          <div className="space-y-3">
            <AnimatePresence mode="popLayout">
            {filteredFiles.map((item, idx) => {
              const isPdf = item.contentType === "application/pdf";
              const Icon = isPdf ? FileText : FileImage;
              const fileUrl = `/api/patient-files/${encodeURIComponent(item.id)}/download`;
              const createdDate = formatDate(item.createdAt.slice(0, 10), {
                month: "short",
                day: "numeric",
                year: "numeric",
              });

              return (
                <motion.article
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, delay: Math.min(idx, 6) * 0.03, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-col gap-3 rounded-2xl border border-border bg-background/70 p-4 transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                      <Icon aria-hidden="true" className="size-5" />
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {item.fileName}
                        </p>
                        <Badge variant="outline" className="text-xs">
                          {isPdf ? copy.pdfBadge : copy.imageBadge}
                        </Badge>
                        <Badge variant="secondary" className="text-xs">
                          {categoryLabels[item.category]}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="tabular-nums">{formatBytesLabel(item.sizeBytes)}</span>
                        <span>{createdDate}</span>
                        <span>
                          {interpolate(copy.uploadedByRoleLabel, {
                            role: roleLabels[item.uploadedByRole] ?? item.uploadedByRole,
                          })}
                        </span>
                      </div>
                      {item.notes && (
                        <p className="text-xs text-muted-foreground">{item.notes}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPreviewFile(item)}
                      className="min-h-11 gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                    >
                      <Eye aria-hidden="true" className="size-4" />
                      <span>{copy.previewBtn}</span>
                    </Button>
                    <a
                      href={`${fileUrl}?download=1`}
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                        className: "min-h-11 gap-1.5 rounded-xl px-3.5 text-xs font-semibold",
                      })}
                    >
                      <Download aria-hidden="true" className="size-4" />
                      <span>{copy.downloadBtn}</span>
                    </a>
                    {canDelete && (
                      <HoldButton
                        variant="destructive"
                        icon={Trash2}
                        holdDuration={1100}
                        holdingLabel={copy.deleteHoldBtn}
                        completeLabel={copy.deleteHoldBtn}
                        onHoldComplete={() => void handleDelete(item.id)}
                        className="min-h-11 gap-1.5 rounded-xl px-3 text-xs font-semibold"
                      >
                        {copy.deleteHoldBtn}
                      </HoldButton>
                    )}
                  </div>
                </motion.article>
              );
            })}
            </AnimatePresence>
          </div>
        )}
      </CardContent>

      <Dialog open={Boolean(previewFile)} onOpenChange={(open) => !open && setPreviewFile(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="truncate text-base sm:text-lg">
              {previewFile?.fileName}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {previewFile ? `${categoryLabels[previewFile.category]} · ${formatBytesLabel(previewFile.sizeBytes)}` : ""}
            </DialogDescription>
          </DialogHeader>

          {previewFile && (
            <div className="space-y-3">
              {previewFile.contentType === "application/pdf" ? (
                <iframe
                  src={`/api/patient-files/${encodeURIComponent(previewFile.id)}/download`}
                  title={previewFile.fileName}
                  className="h-96 w-full rounded-xl border border-border bg-background sm:h-128"
                />
              ) : (
                <div className="overflow-hidden rounded-xl border border-border bg-muted/30 p-2">
                  <img
                    src={`/api/patient-files/${encodeURIComponent(previewFile.id)}/download`}
                    alt={previewFile.fileName}
                    className="mx-auto max-h-96 w-auto rounded-lg object-contain sm:max-h-128"
                  />
                </div>
              )}
              {previewFile.notes && (
                <p className="rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground">
                  {previewFile.notes}
                </p>
              )}
            </div>
          )}

          <DialogFooter className="gap-2 sm:justify-between">
            {previewFile && (
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/api/patient-files/${encodeURIComponent(previewFile.id)}/download`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({
                    variant: "outline",
                    className: "min-h-11 gap-1.5 text-xs font-semibold",
                  })}
                >
                  <ExternalLink aria-hidden="true" className="size-4" />
                  <span>{copy.openNewTabBtn}</span>
                </a>
                <a
                  href={`/api/patient-files/${encodeURIComponent(previewFile.id)}/download?download=1`}
                  className={buttonVariants({
                    variant: "accent",
                    className: "min-h-11 gap-1.5 text-xs font-semibold",
                  })}
                >
                  <Download aria-hidden="true" className="size-4" />
                  <span>{copy.downloadBtn}</span>
                </a>
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => setPreviewFile(null)}
              className="min-h-11"
            >
              {copy.closePreview}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
    </MotionConfig>
  );
}
