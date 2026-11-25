"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { ArrowDown, ArrowRight, ArrowUp, Plus, Search, ShieldCheck, Stethoscope, User, UserCheck, X } from "lucide-react";
import type { Account, AccountRole, AccountStatus } from "@/data/mock/catalog";
import { useClinic } from "@/data/use-clinic";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { DataTable, type DataTableColumn, type DataTableSort } from "@/components/shared/data-table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { AppCombobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Empty, PageTitle, Panel } from "@/features/admin/admin-ui";
import { filterAndSortAccounts } from "@/lib/clinic-view-filters";

function RoleBadge({ role }: { role: AccountRole }) {
  const { t } = useI18n();
  const configs: Record<AccountRole, { label: string; Icon: typeof User }> = {
    doctor: {
      label: t.admin.accounts.roleDoctor,
      Icon: Stethoscope,
    },
    patient: {
      label: t.admin.accounts.rolePatient,
      Icon: User,
    },
    admin: {
      label: t.admin.accounts.roleAdmin,
      Icon: ShieldCheck,
    },
    receptionist: {
      label: t.admin.accounts.roleReceptionist,
      Icon: UserCheck,
    },
  };
  const config = configs[role] ?? configs.patient;
  const Icon = config.Icon;
  return (
    <Badge variant="secondary" className="gap-1.5 font-medium">
      <Icon aria-hidden="true" className="size-3.5 text-muted-foreground" />
      {config.label}
    </Badge>
  );
}

function StatusBadge({ status }: { status: AccountStatus }) {
  const { t } = useI18n();
  const isActive = status === "active";
  return (
    <Badge variant={isActive ? "outline" : "secondary"} className="gap-1.5 font-medium">
      <span className={`size-1.5 rounded-full ${isActive ? "bg-primary" : "bg-muted-foreground/50"}`} aria-hidden="true" />
      <span className={isActive ? "text-foreground" : "text-muted-foreground"}>
        {isActive ? t.admin.accounts.statusActive : t.admin.accounts.statusInactive}
      </span>
    </Badge>
  );
}

export function Accounts({ initialRole = "all" }: { initialRole?: "all" | AccountRole }) {
  const { t } = useI18n();
  const clinic = useClinic();
  const { accounts, doctors, appointments, hydrateAccounts } = clinic;

  useEffect(() => {
    void hydrateAccounts();
  }, [hydrateAccounts]);

  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>(initialRole);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sort, setSort] = useState<DataTableSort | null>(null);
  const [togglingAccountId, setTogglingAccountId] = useState<string | null>(null);
  const [medicalEditNotice, setMedicalEditNotice] = useState<string | null>(null);
  const [medicalEditError, setMedicalEditError] = useState<string | null>(null);

  const handleToggleMedicalHistoryEdit = useCallback(
    async (account: Account, next: boolean) => {
      setTogglingAccountId(account.id);
      setMedicalEditNotice(null);
      setMedicalEditError(null);
      try {
        await clinic.updateAccount(account.id, { allowMedicalHistoryEdit: next });
        setMedicalEditNotice(t.admin.accounts.medicalHistoryEditUpdated);
      } catch {
        setMedicalEditError(t.errors.save_profile_failed);
      } finally {
        setTogglingAccountId(null);
      }
    },
    [clinic, t.admin.accounts.medicalHistoryEditUpdated, t.errors.save_profile_failed]
  );

  // Merge registered accounts with any dynamic patients from appointments
  const allAccounts = useMemo(() => {
    const list: Account[] = [...accounts];
    const existingEmails = new Set(list.map((a) => a.email.toLowerCase()));

    appointments.forEach((apt) => {
      const email = apt.email.toLowerCase();
      if (!existingEmails.has(email)) {
        existingEmails.add(email);
        list.push({
          id: `patient-apt-${apt.id}`,
          name: apt.patientName,
          email: apt.email,
          phone: apt.phone,
          role: "patient",
          status: "active",
          createdAt: apt.date,
        });
      }
    });

    return list;
  }, [accounts, appointments]);

  const filteredAccounts = useMemo(
    () => filterAndSortAccounts(allAccounts, { query, roleFilter, statusFilter, sort }),
    [allAccounts, query, roleFilter, statusFilter, sort]
  );

  const doctorMatch = useCallback(
    (account: Account) => {
      if (account.role !== "doctor") return null;
      return (
        doctors.find(
          (d) =>
            (account.doctorId && d.id === account.doctorId) ||
            d.userId === account.id ||
            d.id === account.id ||
            d.name.toLowerCase() === account.name.toLowerCase()
        ) ?? null
      );
    },
    [doctors]
  );

  const editHrefFor = useCallback(
    (account: Account): string | null => {
      const doc = doctorMatch(account);
      if (doc) return `/admin/accounts/${doc.id}`;
      if (account.id.startsWith("patient-apt-")) return null;
      return `/admin/accounts/${account.id}`;
    },
    [doctorMatch]
  );

  const columns = useMemo<DataTableColumn<Account>[]>(() => [
    {
      id: "account",
      header: t.admin.accounts.columns[0],
      sortKey: "name",
      headerClassName: "w-[22%]",
      cell: (account) => (
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-foreground">
            {account.name.slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0">
            <span className="block truncate font-medium text-foreground">{account.name}</span>
            <span className="block text-xs text-muted-foreground">ID: {account.id}</span>
          </div>
        </div>
      ),
    },
    {
      id: "role",
      header: t.admin.accounts.columns[1],
      sortKey: "role",
      headerClassName: "w-[13%]",
      cell: (account) => <RoleBadge role={account.role} />,
    },
    {
      id: "email",
      header: t.admin.accounts.columns[2],
      headerClassName: "w-[18%]",
      cellClassName: "break-all text-muted-foreground",
      cell: (account) => account.email,
    },
    {
      id: "contact",
      header: t.admin.accounts.columns[3],
      headerClassName: "w-[14%]",
      cell: (account) => (
        <div className="min-w-0">
          <p className="truncate tabular-nums text-foreground">{account.phone || "—"}</p>
          {account.specialty && (
            <p className="truncate text-xs text-muted-foreground">{account.specialty}</p>
          )}
        </div>
      ),
    },
    {
      id: "medicalHistory",
      header: t.admin.accounts.medicalHistoryEditColumn,
      headerClassName: "w-[15%]",
      cell: (account) => {
        const isRegisteredPatient =
          account.role === "patient" && !account.id.startsWith("patient-apt-");
        if (!isRegisteredPatient) {
          return <span className="text-xs text-muted-foreground/60">—</span>;
        }
        const enabled = Boolean(account.allowMedicalHistoryEdit);
        const switchId = `medical-edit-desktop-${account.id}`;
        return (
          <div className="flex min-h-11 items-center gap-2">
            <Switch
              id={switchId}
              checked={enabled}
              disabled={togglingAccountId === account.id}
              onCheckedChange={(checked) => void handleToggleMedicalHistoryEdit(account, checked)}
              aria-label={interpolate(t.admin.accounts.medicalHistoryEditToggleAria, {
                name: account.name,
              })}
            />
            <Label
              htmlFor={switchId}
              className="inline-flex min-h-11 cursor-pointer items-center text-xs text-muted-foreground"
            >
              {enabled
                ? t.admin.accounts.medicalHistoryEditEnabled
                : t.admin.accounts.medicalHistoryEditLocked}
            </Label>
          </div>
        );
      },
    },
    {
      id: "status",
      header: t.admin.accounts.columns[4],
      sortKey: "status",
      headerClassName: "w-[8%]",
      cell: (account) => <StatusBadge status={account.status} />,
    },
    {
      id: "actions",
      header: t.admin.accounts.columns[5],
      align: "end",
      headerClassName: "w-[10%]",
      cell: (account) => {
        const href = editHrefFor(account);
        return href ? (
          <Link
            className="group/link inline-flex min-h-11 min-w-11 items-center justify-end gap-1.5 font-medium text-brand-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            href={href}
            prefetch
          >
            <span>{t.admin.accounts.editProfile}</span>
            <ArrowRight aria-hidden="true" className="size-3.5 transition-transform duration-200 group-hover/link:translate-x-0.5 rtl:rotate-180 rtl:group-hover/link:-translate-x-0.5" />
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground/60">—</span>
        );
      },
    },
  ], [
    t.admin.accounts.columns,
    t.admin.accounts.editProfile,
    t.admin.accounts.medicalHistoryEditColumn,
    t.admin.accounts.medicalHistoryEditEnabled,
    t.admin.accounts.medicalHistoryEditLocked,
    t.admin.accounts.medicalHistoryEditToggleAria,
    editHrefFor,
    togglingAccountId,
    handleToggleMedicalHistoryEdit,
  ]);

  const rolePills = useMemo(() => [
    { id: "all", label: t.admin.accounts.roleAll, count: allAccounts.length },
    { id: "doctor", label: t.admin.accounts.roleDoctor, count: allAccounts.filter((a) => a.role === "doctor").length },
    { id: "receptionist", label: t.admin.accounts.roleReceptionist, count: allAccounts.filter((a) => a.role === "receptionist").length },
    { id: "patient", label: t.admin.accounts.rolePatient, count: allAccounts.filter((a) => a.role === "patient").length },
    { id: "admin", label: t.admin.accounts.roleAdmin, count: allAccounts.filter((a) => a.role === "admin").length },
  ], [allAccounts, t]);

  return (
    <MotionConfig reducedMotion="user">
      <PageTitle
        title={t.admin.accounts.title}
        description={t.admin.accounts.description}
        action={
          <Link
            className={buttonVariants({
              variant: "accent",
              className: "min-h-11 inline-flex items-center gap-2 font-semibold shadow-xs transition-transform active:scale-[0.98]",
            })}
            href="/admin/accounts/new"
            prefetch
          >
            <Plus aria-hidden="true" className="size-4" />
            {t.admin.accounts.createAccount}
          </Link>
        }
      />

      <Panel>
        {/* Filters and search */}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_220px_200px] xl:gap-x-6">
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="admin-accounts-search">{t.admin.accounts.search}</Label>
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="admin-accounts-search"
                className="ps-10 pe-11"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.admin.accounts.searchPlaceholder}
              />
              {query && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                  className="absolute end-1 top-1/2 -translate-y-1/2 rounded-full text-muted-foreground hover:text-foreground"
                >
                  <X aria-hidden="true" className="size-4" />
                </Button>
              )}
            </div>
          </div>

          <AppCombobox
            label={t.admin.accounts.role}
            options={[
              { value: "all", label: t.admin.accounts.roleAll },
              { value: "doctor", label: t.admin.accounts.roleDoctor },
              { value: "receptionist", label: t.admin.accounts.roleReceptionist },
              { value: "patient", label: t.admin.accounts.rolePatient },
              { value: "admin", label: t.admin.accounts.roleAdmin },
            ]}
            value={roleFilter}
            onValueChange={(val) => setRoleFilter(val || "all")}
            placeholder={t.admin.accounts.roleAll}
            readOnly
          />

          <AppCombobox
            label={t.admin.accounts.status}
            options={[
              { value: "all", label: t.admin.accounts.statusAll },
              { value: "active", label: t.admin.accounts.statusActive },
              { value: "inactive", label: t.admin.accounts.statusInactive },
            ]}
            value={statusFilter}
            onValueChange={(val) => setStatusFilter(val || "all")}
            placeholder={t.admin.accounts.statusAll}
            readOnly
          />
        </div>

        {/* Mobile/tablet sorting parity (< xl where desktop table headers are hidden) */}
        <div className="mt-4 flex flex-wrap items-end gap-2 xl:hidden">
          <AppCombobox
            label={t.admin.accounts.sortBy}
            options={[
              { value: "default", label: t.admin.accounts.sortDefault },
              { value: "name", label: t.admin.accounts.sortName },
              { value: "role", label: t.admin.accounts.sortRole },
              { value: "status", label: t.admin.accounts.sortStatus },
            ]}
            value={sort?.key ?? "default"}
            onValueChange={(val) => {
              if (!val || val === "default") {
                setSort(null);
              } else {
                setSort((prev) => ({
                  key: val,
                  direction: prev?.key === val ? prev.direction : "asc",
                }));
              }
            }}
            readOnly
            className="min-w-[180px] flex-1 sm:max-w-xs"
          />
          {sort && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={
                sort.direction === "asc"
                  ? t.admin.accounts.sortDirectionAsc
                  : t.admin.accounts.sortDirectionDesc
              }
              title={
                sort.direction === "asc"
                  ? t.admin.accounts.sortDirectionAsc
                  : t.admin.accounts.sortDirectionDesc
              }
              onClick={() =>
                setSort((prev) =>
                  prev
                    ? { key: prev.key, direction: prev.direction === "asc" ? "desc" : "asc" }
                    : null
                )
              }
              className="min-h-11 min-w-11 shrink-0 rounded-lg"
            >
              {sort.direction === "asc" ? (
                <ArrowUp aria-hidden="true" className="size-4" />
              ) : (
                <ArrowDown aria-hidden="true" className="size-4" />
              )}
            </Button>
          )}
        </div>

        {/* Counts summary pills */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-b border-border pb-4">
          <span className="text-xs text-muted-foreground">{t.admin.accounts.role}:</span>
          {rolePills.map((pill) => {
            const active = roleFilter === pill.id;
            return (
              <Button
                key={pill.id}
                type="button"
                variant={active ? "default" : "outline"}
                size="sm"
                aria-pressed={active}
                onClick={() => setRoleFilter(pill.id)}
                className="relative min-h-11 gap-1.5 rounded-full px-3.5 text-xs font-medium"
              >
                <span>{pill.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums font-semibold ${
                    active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {pill.count}
                </span>
              </Button>
            );
          })}
        </div>

        {/* Accounts presentation */}
        <div className="mt-5">
          {medicalEditError && (
            <Alert variant="destructive" className="mb-4 border-destructive/30 bg-destructive/10">
              <AlertDescription className="text-sm font-medium text-destructive">
                {medicalEditError}
              </AlertDescription>
            </Alert>
          )}
          {medicalEditNotice && (
            <Alert role="status" aria-live="polite" className="mb-4 border-brand-border bg-brand-subtle">
              <AlertDescription className="text-sm font-medium text-foreground">
                {medicalEditNotice}
              </AlertDescription>
            </Alert>
          )}
          <DataTable
            ariaLabel={t.admin.accounts.tableLabel}
            columns={columns}
            data={filteredAccounts}
            getRowId={(account) => account.id}
            tableClassName="min-w-[980px] table-fixed"
            sort={sort}
            onSortChange={setSort}
            emptyState={<Empty>{t.admin.accounts.empty}</Empty>}
            renderMobileCard={(account, index) => {
              const href = editHrefFor(account);
              return (
                <motion.article
                  key={account.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.18,
                    delay: Math.min(index * 0.025, 0.15),
                    ease: "easeOut",
                  }}
                  whileHover={{ y: -2 }}
                  className="group min-w-0 rounded-xl border border-border bg-card/60 p-4 shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-md"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold text-foreground">
                        {account.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold [overflow-wrap:anywhere]">{account.name}</h3>
                        <p className="truncate text-xs text-muted-foreground">{account.email}</p>
                      </div>
                    </div>
                    <RoleBadge role={account.role} />
                  </div>

                  <dl className="mt-3 grid min-w-0 gap-2 border-t border-border/60 pt-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="shrink-0 text-muted-foreground">{t.admin.accounts.phone}:</dt>
                      <dd className="truncate text-end tabular-nums text-foreground">{account.phone || "—"}</dd>
                    </div>
                    {account.specialty && (
                      <div className="flex justify-between gap-3">
                        <dt className="shrink-0 text-muted-foreground">{t.admin.accounts.specialty}:</dt>
                        <dd className="truncate text-end text-foreground">{account.specialty}</dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-3">
                      <dt className="shrink-0 text-muted-foreground">{t.admin.accounts.status}:</dt>
                      <dd className="text-end">
                        <StatusBadge status={account.status} />
                      </dd>
                    </div>
                    {account.role === "patient" && !account.id.startsWith("patient-apt-") && (
                      <div className="flex items-center justify-between gap-3">
                        <dt className="shrink-0 text-muted-foreground">
                          {t.admin.accounts.medicalHistoryEditColumn}:
                        </dt>
                        <dd className="flex items-center justify-end gap-2">
                          <Label
                            htmlFor={`medical-edit-mobile-${account.id}`}
                            className="inline-flex min-h-11 cursor-pointer items-center text-xs text-muted-foreground"
                          >
                            {account.allowMedicalHistoryEdit
                              ? t.admin.accounts.medicalHistoryEditEnabled
                              : t.admin.accounts.medicalHistoryEditLocked}
                          </Label>
                          <Switch
                            id={`medical-edit-mobile-${account.id}`}
                            checked={Boolean(account.allowMedicalHistoryEdit)}
                            disabled={togglingAccountId === account.id}
                            onCheckedChange={(checked) =>
                              void handleToggleMedicalHistoryEdit(account, checked)
                            }
                            aria-label={interpolate(t.admin.accounts.medicalHistoryEditToggleAria, {
                              name: account.name,
                            })}
                          />
                        </dd>
                      </div>
                    )}
                  </dl>

                  {href && (
                    <div className="mt-3 border-t border-border/60 pt-2 text-end">
                      <Link
                        className="group/link inline-flex min-h-11 items-center gap-1.5 font-medium text-brand-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        href={href}
                      >
                        <span>{t.admin.accounts.editProfile}</span>
                        <ArrowRight aria-hidden="true" className="size-3.5 transition-transform duration-200 group-hover/link:translate-x-0.5 rtl:rotate-180 rtl:group-hover/link:-translate-x-0.5" />
                      </Link>
                    </div>
                  )}
                </motion.article>
              );
            }}
          />
        </div>
      </Panel>
    </MotionConfig>
  );
}
