"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ArrowLeft, CheckCircle2, ShieldCheck, User, UserCheck } from "lucide-react";
import type { Account, AccountStatus } from "@/data/clinic-contracts";
import { errorKeyFrom } from "@/i18n/errors";
import { useI18n } from "@/i18n/locale-provider";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { AppCombobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PageTitle, Panel } from "@/features/admin/admin-ui";

export function AccountForm({
  account,
  save,
}: {
  account: Account;
  save: (input: {
    name?: string;
    phone?: string | null;
    status?: AccountStatus;
    password?: string;
    allowMedicalHistoryEdit?: boolean;
  }) => Promise<unknown>;
}) {
  const { locale, t } = useI18n();

  const [name, setName] = useState(account.name);
  const [phone, setPhone] = useState(account.phone ?? "");
  const [status, setStatus] = useState<AccountStatus>(account.status);
  const [allowMedicalHistoryEdit, setAllowMedicalHistoryEdit] = useState(
    Boolean(account.allowMedicalHistoryEdit)
  );
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  const roleLabel =
    account.role === "admin"
      ? t.admin.accounts.roleAdmin
      : account.role === "receptionist"
      ? t.admin.accounts.roleReceptionist
      : t.admin.accounts.rolePatient;

  const RoleIcon =
    account.role === "admin"
      ? ShieldCheck
      : account.role === "receptionist"
      ? UserCheck
      : User;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaved(false);

    if (!name.trim()) {
      setError(t.admin.accounts.requiredFieldsError);
      return;
    }

    if (password && password.length < 8) {
      setError(t.admin.accounts.passwordMinLengthError);
      return;
    }

    setPending(true);
    try {
      await save({
        name: name.trim(),
        phone: phone.trim() || null,
        status,
        ...(account.role === "patient" ? { allowMedicalHistoryEdit } : {}),
        ...(password ? { password } : {}),
      });
      setPassword("");
      setSaved(true);
    } catch (cause) {
      const key = errorKeyFrom(cause, "save_profile_failed");
      setError(t.errors[key] || t.errors.save_profile_failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <PageTitle
        title={t.admin.accounts.editAccountTitle}
        description={t.admin.accounts.editAccountBody}
        action={
          <Link
            className={buttonVariants({
              variant: "outline",
              className: "min-h-11 inline-flex items-center gap-2",
            })}
            href="/admin/accounts"
          >
            <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
            {t.admin.accounts.backToAccounts}
          </Link>
        }
      />

      <Panel>
        <form className="grid gap-6" onSubmit={handleSubmit}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">{account.email}</p>
              <p className="text-xs text-muted-foreground">ID: {account.id}</p>
            </div>
            <Badge variant="secondary" className="gap-1.5 font-medium">
              <RoleIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
              {roleLabel}
            </Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="account-edit-name">{t.admin.accounts.fullName}</Label>
              <Input
                id="account-edit-name"
                required
                maxLength={80}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setSaved(false);
                }}
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="account-edit-email">{t.admin.accounts.email}</Label>
              <Input id="account-edit-email" type="email" value={account.email} disabled readOnly />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="account-edit-phone">{t.admin.accounts.phone}</Label>
              <Input
                id="account-edit-phone"
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setSaved(false);
                }}
                placeholder="+20 10 0000 0000"
              />
            </div>

            <AppCombobox
              label={t.admin.accounts.accountStatus}
              options={[
                { value: "active", label: t.admin.accounts.statusActive },
                { value: "inactive", label: t.admin.accounts.statusInactive },
              ]}
              value={status}
              onValueChange={(val) => {
                setStatus(val as AccountStatus);
                setSaved(false);
              }}
              placeholder={t.admin.accounts.statusActive}
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="account-edit-password">{t.admin.accounts.password}</Label>
            <Input
              id="account-edit-password"
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setSaved(false);
              }}
              placeholder="••••••••"
            />
            <span className="text-xs text-muted-foreground">
              {t.admin.accounts.passwordLeaveBlankHint}
            </span>
          </div>

          {account.role === "patient" && (
            <div className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/30 p-4">
              <div className="space-y-1">
                <Label htmlFor="account-allow-medical-edit" className="cursor-pointer text-sm font-medium">
                  {t.admin.accounts.medicalHistoryEditLabel}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {t.admin.accounts.medicalHistoryEditHint}
                </p>
              </div>
              <Switch
                id="account-allow-medical-edit"
                checked={allowMedicalHistoryEdit}
                onCheckedChange={(checked) => {
                  setAllowMedicalHistoryEdit(checked);
                  setSaved(false);
                }}
                aria-label={t.admin.accounts.medicalHistoryEditLabel}
              />
            </div>
          )}

          <AnimatePresence initial={false}>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
              >
                <AlertErrorWithEverything
                  description={error}
                  onDismiss={() => setError("")}
                  dismissLabel={locale === "ar" ? "إغلاق" : "Dismiss"}
                />
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {saved && (
              <motion.div
                role="status"
                aria-live="polite"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="flex items-center gap-2 rounded-xl border border-brand-primary/30 bg-brand-subtle px-4 py-3 text-sm font-medium text-brand-primary"
              >
                <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                <span>{t.admin.accounts.accountSaved}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <Link
              href="/admin/accounts"
              className={buttonVariants({ variant: "outline", className: "min-h-11" })}
            >
              {t.admin.accounts.backToAccounts}
            </Link>
            <Button
              type="submit"
              variant="accent"
              className="min-h-11 min-w-44 font-semibold shadow-xs"
              disabled={pending}
            >
              {pending ? t.admin.accounts.saving : t.admin.accounts.saveAccount}
            </Button>
          </div>
        </form>
      </Panel>
    </MotionConfig>
  );
}
