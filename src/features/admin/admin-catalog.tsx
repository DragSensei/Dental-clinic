"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import type { Account, AccountStatus, Doctor, Service } from "@/data/mock/catalog";
import { getServiceCategoryLabel, localizedDoctor, localizedService } from "@/data/mock/localized-copy";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowRight, Clock3, Plus, Search, Stethoscope, X } from "lucide-react";
import { interpolate } from "@/i18n/format";
import { useI18n } from "@/i18n/locale-provider";
import { PageTitle, Panel } from "@/features/admin/admin-ui";
import { AccountForm } from "@/features/admin/account-form";
import { DoctorForm } from "@/features/admin/doctor-form";
import { ServiceForm } from "@/features/admin/service-form";

export function Doctors({ doctors }: { doctors: readonly Doctor[] }) {
  const { locale, t } = useI18n();
  return (
    <MotionConfig reducedMotion="user">
      <PageTitle title={t.admin.doctors.title} description={t.admin.doctors.description} />
      <div className="grid gap-4 md:grid-cols-2">
        {doctors.map((doctor, index) => {
          const copy = localizedDoctor(doctor, locale);
          return (
            <motion.div
              key={doctor.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.2,
                delay: Math.min(index * 0.04, 0.18),
                ease: "easeOut",
              }}
              whileHover={{ y: -3 }}
              className="h-full"
            >
              <Panel className="group flex h-full flex-col justify-between gap-4 transition-[border-color,box-shadow] duration-200 hover:border-primary/45 hover:shadow-md">
                <div>
                  <h2 className="text-lg font-semibold transition-colors duration-200 group-hover:text-brand-primary">
                    {copy.name}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">{copy.specialty}</p>
                  <p className="mt-4 text-sm leading-6">{copy.bio}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {interpolate(t.admin.doctors.linked, { count: doctor.serviceIds.length })}
                  </p>
                  <Link
                    className={buttonVariants({
                      variant: "outline",
                      className: "group/btn min-h-11 inline-flex items-center gap-1.5 transition-colors group-hover:border-primary/40",
                    })}
                    href={`/admin/doctors/${doctor.id}`}
                    prefetch
                  >
                    <span>{t.admin.doctors.editProfile}</span>
                    <ArrowRight
                      aria-hidden="true"
                      className="size-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5 rtl:rotate-180 rtl:group-hover/btn:-translate-x-0.5"
                    />
                  </Link>
                </div>
              </Panel>
            </motion.div>
          );
        })}
      </div>
    </MotionConfig>
  );
}

export function DoctorEditor({
  id,
  doctors,
  accounts = [],
  services,
  save,
  saveAccount,
  hydrateAccounts,
}: {
  id: string;
  doctors: readonly Doctor[];
  accounts?: readonly Account[];
  services: readonly Service[];
  save: (doctor: Doctor) => Promise<unknown>;
  saveAccount?: (
    id: string,
    input: {
      name?: string;
      phone?: string | null;
      status?: AccountStatus;
      password?: string;
      allowMedicalHistoryEdit?: boolean;
    }
  ) => Promise<unknown>;
  hydrateAccounts?: () => Promise<void>;
}) {
  const { t } = useI18n();
  const doctor = doctors.find((person) => person.id === id || person.userId === id);
  const account = accounts.find(
    (acc) => (acc.id === id || acc.doctorId === id) && !acc.id.startsWith("patient-apt-")
  );

  useEffect(() => {
    if (!doctor && !account && hydrateAccounts) {
      void hydrateAccounts();
    }
  }, [account, doctor, hydrateAccounts]);

  if (doctor) {
    return <DoctorForm key={doctor.id} doctor={doctor} services={services} save={save} />;
  }
  if (account && saveAccount) {
    return (
      <AccountForm
        key={account.id}
        account={account}
        save={(input) => saveAccount(account.id, input)}
      />
    );
  }
  return (
    <PageTitle
      title={t.admin.accounts.accountNotFoundTitle}
      description={t.admin.accounts.accountNotFoundBody}
    />
  );
}

function serviceLanguageBadge(service: Service, t: ReturnType<typeof useI18n>["t"]) {
  if (service.defaultLocale === "en") return t.admin.services.badgeEnDefault;
  if (service.defaultLocale === "ar") return t.admin.services.badgeArDefault;
  return service.titleAr?.trim() ? t.admin.services.badgeBilingual : t.admin.services.badgeEnDefault;
}

export function Services({ services, doctors = [] }: { services: readonly Service[]; doctors?: readonly Doctor[] }) {
  const { locale, t } = useI18n();
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [query, setQuery] = useState("");

  const categories = ["all", ...Array.from(new Set(services.map((s) => s.category || "Preventive Care")))];
  const categoryCounts = categories.reduce<Record<string, number>>((acc, cat) => {
    acc[cat] = cat === "all"
      ? services.length
      : services.filter((s) => (s.category || "Preventive Care") === cat).length;
    return acc;
  }, {});

  const normalizedQuery = query.trim().toLowerCase();

  const filteredServices = services.filter((service) => {
    const category = service.category || "Preventive Care";
    if (selectedCategory !== "all" && category !== selectedCategory) return false;
    if (!normalizedQuery) return true;
    const copy = localizedService(service, locale);
    const haystack = [
      service.title,
      service.titleAr ?? "",
      service.description,
      service.descriptionAr ?? "",
      category,
      copy.categoryLabel,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });

  return (
    <MotionConfig reducedMotion="user">
      <PageTitle
        title={t.admin.services.title}
        description={t.admin.services.description}
        action={
          <Link
            className={buttonVariants({ variant: "accent", className: "min-h-11 inline-flex items-center gap-2 font-semibold shadow-xs transition-transform active:scale-[0.98]" })}
            href="/admin/services/new"
            prefetch
          >
            <Plus aria-hidden="true" className="size-4" />
            {t.admin.services.createService}
          </Link>
        }
      />

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        className="mb-6 grid gap-4"
      >
        <div className="relative max-w-md">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t.admin.services.searchPlaceholder}
            aria-label={t.admin.services.searchPlaceholder}
            className="ps-10 pe-11"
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

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <Button
                key={cat}
                type="button"
                variant={active ? "default" : "outline"}
                size="sm"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat)}
                className="min-h-11 gap-2 rounded-full px-4 text-xs font-medium"
              >
                <span>
                  {cat === "all" ? (locale === "ar" ? "جميع التخصصات" : "All categories") : getServiceCategoryLabel(cat, locale)}
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                    active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {categoryCounts[cat]}
                </span>
              </Button>
            );
          })}
        </div>
      </motion.div>

      <AnimatePresence mode="wait" initial={false}>
        {filteredServices.length === 0 ? (
          <motion.div
            key={`services-empty-${selectedCategory}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
          >
            <Panel>
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <p className="text-sm text-muted-foreground">{t.admin.services.emptySearch}</p>
                {(query || selectedCategory !== "all") && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => {
                      setQuery("");
                      setSelectedCategory("all");
                    }}
                  >
                    {locale === "ar" ? "إعادة ضبط التصفية" : "Reset filters"}
                  </Button>
                )}
              </div>
            </Panel>
          </motion.div>
        ) : (
          <motion.div
            key={`services-grid-${selectedCategory}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="grid gap-4 md:grid-cols-2"
          >
            {filteredServices.map((service, index) => {
              const copy = localizedService(service, locale);
              const assignedCount = doctors.filter((doctor) => doctor.serviceIds.includes(service.id)).length;
              const secondaryTitle =
                service.defaultLocale !== "en" &&
                service.defaultLocale !== "ar" &&
                service.titleAr?.trim()
                  ? locale === "ar"
                    ? service.title
                    : service.titleAr
                  : "";

              return (
                <motion.div
                  key={service.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.2,
                    delay: Math.min(index * 0.03, 0.18),
                    ease: "easeOut",
                  }}
                  whileHover={{ y: -4 }}
                  className="h-full"
                >
                  <Panel className="group flex h-full flex-col justify-between gap-4 transition-[border-color,box-shadow] duration-200 hover:border-primary/45 hover:shadow-md">
                    <div className="flex items-start gap-4">
                      {service.image ? (
                        <div className="hidden size-20 shrink-0 overflow-hidden rounded-xl border border-border bg-muted sm:block">
                          <img
                            src={service.image}
                            alt=""
                            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                          />
                        </div>
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <Badge variant="accent" className="rounded-full font-semibold">
                            {copy.categoryLabel}
                          </Badge>
                          <Badge variant="outline" className="rounded-full bg-muted/50 text-[11px] text-muted-foreground">
                            {serviceLanguageBadge(service, t)}
                          </Badge>
                        </div>
                        <h2 className="text-lg font-semibold leading-snug transition-colors duration-200 group-hover:text-brand-primary">
                          {copy.title}
                        </h2>
                        {secondaryTitle ? (
                          <p className="mt-0.5 text-xs text-muted-foreground" dir={locale === "ar" ? "ltr" : "rtl"}>
                            {secondaryTitle}
                          </p>
                        ) : null}
                        <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{copy.description}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 tabular-nums">
                          <Clock3 aria-hidden="true" className="size-3.5" />
                          {interpolate(t.admin.services.minutes, { count: service.durationMinutes })}
                        </span>
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <Stethoscope aria-hidden="true" className="size-3.5" />
                          {assignedCount}
                        </span>
                      </div>
                      <Link
                        className={buttonVariants({
                          variant: "outline",
                          className: "group/btn min-h-11 inline-flex items-center gap-1.5 transition-colors group-hover:border-primary/40",
                        })}
                        href={`/admin/services/${service.id}`}
                        prefetch
                      >
                        <span>{t.admin.services.editService}</span>
                        <ArrowRight aria-hidden="true" className="size-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5 rtl:rotate-180 rtl:group-hover/btn:-translate-x-0.5" />
                      </Link>
                    </div>
                  </Panel>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

export function ServiceCreator({ save }: { save: (service: Omit<Service, "id">) => Promise<unknown> }) {
  return <ServiceForm mode="create" onSave={save} />;
}

export function ServiceEditor({
  id,
  services,
  doctors = [],
  save,
}: {
  id: string;
  services: readonly Service[];
  doctors?: readonly Doctor[];
  save: (service: Service) => Promise<unknown>;
}) {
  const { t } = useI18n();
  const service = services.find((item) => item.id === id);

  if (!service) {
    return <PageTitle title={t.admin.services.notFoundTitle} description={t.admin.services.notFoundBody} />;
  }

  return (
    <ServiceForm
      key={service.id}
      mode="edit"
      service={service}
      doctors={doctors}
      onSave={(payload) => save({ ...service, ...payload, id: service.id })}
    />
  );
}
