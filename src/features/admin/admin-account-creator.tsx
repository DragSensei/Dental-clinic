"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ArrowLeft, Check, CheckCircle2, Copy, ShieldCheck, Stethoscope, User, UserCheck } from "lucide-react";
import type { AccountRole, AccountStatus } from "@/data/clinic-contracts";
import { localizedService } from "@/data/mock/localized-copy";
import { useClinic } from "@/data/use-clinic";
import { errorKeyFrom } from "@/i18n/errors";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { AppCombobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { PageTitle, Panel } from "@/features/admin/admin-ui";
import { AlertErrorWithEverything } from "@/components/shared/alert-error";
import {
  DoctorProfileFields,
  EMPTY_DOCTOR_PROFILE_FIELDS,
  type DoctorProfileFieldsValue,
} from "@/features/admin/doctor-profile-fields";

const ROLE_OPTIONS_META: readonly {
  role: AccountRole;
  labelKey: "roleDoctor" | "roleReceptionist" | "rolePatient" | "roleAdmin";
  descKey: "roleDoctorDesc" | "roleReceptionistDesc" | "rolePatientDesc" | "roleAdminDesc";
  Icon: typeof User;
}[] = [
  {
    role: "doctor",
    labelKey: "roleDoctor",
    descKey: "roleDoctorDesc",
    Icon: Stethoscope,
  },
  {
    role: "receptionist",
    labelKey: "roleReceptionist",
    descKey: "roleReceptionistDesc",
    Icon: UserCheck,
  },
  {
    role: "patient",
    labelKey: "rolePatient",
    descKey: "rolePatientDesc",
    Icon: User,
  },
  {
    role: "admin",
    labelKey: "roleAdmin",
    descKey: "roleAdminDesc",
    Icon: ShieldCheck,
  },
];

export function AccountCreator() {
  const { locale, t } = useI18n();
  const clinic = useClinic();
  const { services, createAccount } = clinic;

  const [role, setRole] = useState<AccountRole>("doctor");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [bio, setBio] = useState("");
  const [doctorProfileFields, setDoctorProfileFields] = useState<DoctorProfileFieldsValue>(
    EMPTY_DOCTOR_PROFILE_FIELDS
  );
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<AccountStatus>("active");

  const [error, setError] = useState<string>("");
  const [saved, setSaved] = useState<boolean>(false);
  const [pending, setPending] = useState<boolean>(false);
  const [createdName, setCreatedName] = useState<string>("");
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(null);
  const [copiedPassword, setCopiedPassword] = useState<boolean>(false);

  useEffect(() => () => setTemporaryPassword(null), []);

  function resetForm() {
    setName("");
    setEmail("");
    setPhone("");
    setSpecialty("");
    setBio("");
    setDoctorProfileFields(EMPTY_DOCTOR_PROFILE_FIELDS);
    setServiceIds([]);
    setPassword("");
    setStatus("active");
    setSaved(false);
    setTemporaryPassword(null);
    setCopiedPassword(false);
    setError("");
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaved(false);

    if (!name.trim() || !email.trim()) {
      setError(t.admin.accounts.requiredFieldsError);
      return;
    }

    if (role === "doctor" && !specialty.trim()) {
      setError(t.admin.accounts.doctorSpecialtyError);
      return;
    }

    if (password && password.length < 8) {
      setError(t.admin.accounts.passwordMinLengthError);
      return;
    }

    setPending(true);
    try {
      const created = await createAccount({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        ...(password ? { password } : {}),
        role,
        status,
        specialty: role === "doctor" ? specialty.trim() : undefined,
        bio: role === "doctor" ? bio.trim() : undefined,
        image: role === "doctor" ? doctorProfileFields.image.trim() || undefined : undefined,
        credentials:
          role === "doctor" ? doctorProfileFields.credentials.trim() || undefined : undefined,
        experienceBadge:
          role === "doctor" ? doctorProfileFields.experienceBadge.trim() || undefined : undefined,
        experienceSummary:
          role === "doctor"
            ? doctorProfileFields.experienceSummary.trim() || undefined
            : undefined,
        languages:
          role === "doctor" ? doctorProfileFields.languages.trim() || undefined : undefined,
        comfortFocus:
          role === "doctor" ? doctorProfileFields.comfortFocus.trim() || undefined : undefined,
        serviceIds: role === "doctor" ? serviceIds : undefined,
      });
      setCreatedName(name.trim());
      setTemporaryPassword(created.temporaryPassword ?? null);
      setCopiedPassword(false);
      setSaved(true);
    } catch (err) {
      const key = errorKeyFrom(err, "submit_failed");
      setError(t.errors[key] || "Failed to create account. Please check the inputs.");
    } finally {
      setPending(false);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <PageTitle
        title={t.admin.accounts.createTitle}
        description={t.admin.accounts.createBody}
        action={
          <Link
            className={buttonVariants({
              variant: "accent",
              className: "min-h-11 inline-flex items-center gap-2 font-semibold shadow-xs transition-transform active:scale-[0.98]",
            })}
            href="/admin/accounts"
          >
            <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
            {t.admin.accounts.backToAccounts}
          </Link>
        }
      />

      <Panel>
        <AnimatePresence mode="wait" initial={false}>
          {saved ? (
            <motion.div
              key="account-saved"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="py-6 text-center sm:py-8"
            >
              <span className="mx-auto grid size-12 place-items-center rounded-full bg-brand-subtle text-brand-primary">
                <CheckCircle2 aria-hidden="true" className="size-7" />
              </span>
              <h2 className="mt-4 text-xl font-semibold tracking-tight">{t.admin.accounts.saved}</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {interpolate(t.admin.accounts.createdBody, { name: createdName })}
              </p>
              {temporaryPassword ? (
                <div className="mx-auto mt-5 max-w-md rounded-xl border border-border bg-muted/40 p-4 text-start">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t.admin.accounts.temporaryPasswordLabel}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <code
                      dir="ltr"
                      className="flex-1 select-all rounded-md border border-border bg-background px-3 py-2 font-mono text-sm"
                    >
                      {temporaryPassword}
                    </code>
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11 shrink-0 gap-1.5"
                      onClick={() => {
                        navigator.clipboard?.writeText(temporaryPassword).then(
                          () => setCopiedPassword(true),
                          () => {},
                        );
                      }}
                    >
                      {copiedPassword ? (
                        <Check aria-hidden="true" className="size-4" />
                      ) : (
                        <Copy aria-hidden="true" className="size-4" />
                      )}
                      {copiedPassword ? t.admin.accounts.copiedPassword : t.admin.accounts.copyPassword}
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t.admin.accounts.temporaryPasswordNote}
                  </p>
                </div>
              ) : null}
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  className={buttonVariants({ variant: "accent", className: "min-h-11 font-semibold shadow-xs" })}
                  href="/admin/accounts"
                >
                  {t.admin.accounts.backToAccounts}
                </Link>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={resetForm}
                >
                  {t.admin.accounts.createAnother}
                </Button>
              </div>
            </motion.div>
          ) : (
            <motion.form
              key="account-form"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="grid gap-6"
              onSubmit={handleSubmit}
            >
              {/* Account Role Segmented Selector */}
              <fieldset className="grid gap-2">
                <legend className="text-sm font-semibold">{t.admin.accounts.accountRole}</legend>
                <RadioGroup
                  value={role}
                  onValueChange={(val) => setRole(val as AccountRole)}
                  aria-label={t.admin.accounts.accountRole}
                  className="grid gap-3 sm:grid-cols-2"
                >
                  {ROLE_OPTIONS_META.map((opt) => {
                    const Icon = opt.Icon;
                    const selected = role === opt.role;
                    const label = t.admin.accounts[opt.labelKey];
                    const desc = t.admin.accounts[opt.descKey];
                    const radioId = `account-role-${opt.role}`;
                    return (
                      <Label
                        key={opt.role}
                        htmlFor={radioId}
                        className={`flex min-h-16 cursor-pointer flex-col items-start rounded-xl border p-4 text-start font-normal transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring ${
                          selected
                            ? "border-primary bg-primary/5 shadow-xs"
                            : "border-border hover:bg-muted/50"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className={`grid size-7 place-items-center rounded-md ${selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                            <Icon aria-hidden="true" className="size-4" />
                          </span>
                          <RadioGroupItem value={opt.role} id={radioId} />
                        </div>
                        <span className="mt-2 text-sm font-semibold text-foreground">{label}</span>
                        <span className="mt-1 text-xs text-muted-foreground">{desc}</span>
                      </Label>
                    );
                  })}
                </RadioGroup>
              </fieldset>

              {/* Core details */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="account-full-name">{t.admin.accounts.fullName}</Label>
                  <Input
                    id="account-full-name"
                    required
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={role === "doctor" ? "e.g. Dr. Sarah Jenkins" : "e.g. John Smith"}
                  />
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="account-email">{t.admin.accounts.email}</Label>
                  <Input
                    id="account-email"
                    type="email"
                    required
                    maxLength={100}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="account-phone">{t.admin.accounts.phone}</Label>
                  <Input
                    id="account-phone"
                    type="tel"
                    required
                    maxLength={30}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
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
                  onValueChange={(val) => setStatus(val as AccountStatus)}
                  placeholder={t.admin.accounts.statusActive}
                />
              </div>

              {/* Doctor specific fields */}
              <AnimatePresence initial={false}>
                {role === "doctor" && (
                  <motion.div
                    key="doctor-fields"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="grid gap-4 rounded-xl border border-brand-border bg-brand-subtle/30 p-4"
                  >
                    <h3 className="text-sm font-semibold text-brand-primary">
                      Clinician Profile Details
                    </h3>

                    <div className="grid gap-1.5">
                      <Label htmlFor="account-specialty">{t.admin.accounts.specialty}</Label>
                      <Input
                        id="account-specialty"
                        required
                        maxLength={100}
                        value={specialty}
                        onChange={(e) => setSpecialty(e.target.value)}
                        placeholder="e.g. Endodontics & Microscopic Care"
                      />
                    </div>

                    <div className="grid gap-1.5">
                      <Label htmlFor="account-bio">{t.admin.accounts.bio}</Label>
                      <Textarea
                        id="account-bio"
                        className="min-h-24"
                        maxLength={400}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder="Brief clinician background and expertise…"
                      />
                    </div>

                    <DoctorProfileFields
                      compact
                      value={doctorProfileFields}
                      previewName={name}
                      previewSpecialty={specialty}
                      previewBio={bio}
                      onChange={setDoctorProfileFields}
                    />

                    <fieldset className="grid gap-2">
                      <legend className="text-sm font-medium">{t.admin.accounts.linkedServices}</legend>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {services.map((service) => {
                          const checkboxId = `account-service-${service.id}`;
                          return (
                            <Label
                              key={service.id}
                              htmlFor={checkboxId}
                              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-background px-3 text-sm font-normal transition-colors hover:border-primary/40 hover:bg-muted/50"
                            >
                              <Checkbox
                                id={checkboxId}
                                checked={serviceIds.includes(service.id)}
                                onCheckedChange={(checked) =>
                                  setServiceIds(
                                    checked
                                      ? [...serviceIds, service.id]
                                      : serviceIds.filter((id) => id !== service.id)
                                  )
                                }
                              />
                              <span className="truncate">{localizedService(service, locale).title}</span>
                            </Label>
                          );
                        })}
                      </div>
                    </fieldset>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Password (Optional) */}
              <div className="grid gap-1.5">
                <Label htmlFor="account-password">{t.admin.accounts.password}</Label>
                <Input
                  id="account-password"
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
                <span className="text-xs text-muted-foreground">
                  {t.admin.accounts.passwordOptionalHint}
                </span>
              </div>

              <AnimatePresence initial={false}>
                {error && (
                  <motion.div
                    key="account-error"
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

              <Button type="submit" variant="accent" className="min-h-11 font-semibold transition-transform active:scale-[0.99]" disabled={pending}>
                {pending ? t.admin.accounts.saving : t.admin.accounts.saveAccount}
              </Button>
            </motion.form>
          )}
        </AnimatePresence>
      </Panel>
    </MotionConfig>
  );
}
