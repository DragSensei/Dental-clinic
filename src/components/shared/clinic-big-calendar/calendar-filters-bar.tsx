"use client";

import { Phone, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppCombobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type FilterOption = {
  value: string;
  label: string;
};

export function CalendarFiltersBar({
  showAccountPhoneFilters,
  showDoctor,
  doctorsCount,
  accountOptions,
  accountFilter,
  onAccountFilterChange,
  phoneFilter,
  onPhoneFilterChange,
  searchQuery,
  onSearchQueryChange,
  doctorOptions,
  doctorFilter,
  onDoctorFilterChange,
  categoryOptions,
  categoryFilter,
  onCategoryFilterChange,
  hasActiveFilters,
  onClearFilters,
  labels,
}: {
  showAccountPhoneFilters: boolean;
  showDoctor: boolean;
  doctorsCount: number;
  accountOptions: FilterOption[];
  accountFilter: string;
  onAccountFilterChange: (value: string) => void;
  phoneFilter: string;
  onPhoneFilterChange: (value: string) => void;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  doctorOptions: FilterOption[];
  doctorFilter: string;
  onDoctorFilterChange: (value: string) => void;
  categoryOptions: FilterOption[];
  categoryFilter: string;
  onCategoryFilterChange: (value: string) => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  labels: {
    accountLabel: string;
    accountPlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    searchLabel: string;
    searchPlaceholder: string;
    doctorLabel: string;
    allDoctors: string;
    categoryLabel: string;
    allActive: string;
    clearFilters: string;
  };
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3.5 shadow-xs">
      <div
        className={cn(
          "grid gap-3",
          showAccountPhoneFilters
            ? showDoctor && doctorsCount > 1
              ? "sm:grid-cols-2 lg:grid-cols-4"
              : "sm:grid-cols-2 lg:grid-cols-3"
            : showDoctor && doctorsCount > 1
            ? "sm:grid-cols-3"
            : "sm:grid-cols-2"
        )}
      >
        {showAccountPhoneFilters ? (
          <>
            <AppCombobox
              label={labels.accountLabel}
              options={accountOptions}
              value={accountFilter}
              onValueChange={onAccountFilterChange}
              placeholder={labels.accountPlaceholder}
            />
            <div className="grid min-w-0 gap-1.5 text-sm font-medium">
              <Label htmlFor="calendar-phone-filter">{labels.phoneLabel}</Label>
              <div className="relative">
                <Phone
                  aria-hidden="true"
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="calendar-phone-filter"
                  type="search"
                  value={phoneFilter}
                  onChange={(e) => onPhoneFilterChange(e.target.value)}
                  placeholder={labels.phonePlaceholder}
                  className="min-h-11 ps-9 pe-9"
                />
                {phoneFilter && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={labels.clearFilters}
                    onClick={() => onPhoneFilterChange("")}
                    className="absolute end-1 top-1/2 -translate-y-1/2 rounded-lg text-muted-foreground hover:text-foreground"
                  >
                    <X aria-hidden="true" className="size-4" />
                  </Button>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="grid min-w-0 gap-1.5 text-sm font-medium">
            <Label htmlFor="calendar-search-filter">{labels.searchLabel}</Label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="calendar-search-filter"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder={labels.searchPlaceholder}
                className="min-h-11 ps-9"
              />
            </div>
          </div>
        )}

        {showDoctor && doctorsCount > 1 && (
          <AppCombobox
            label={labels.doctorLabel}
            options={doctorOptions}
            value={doctorFilter}
            onValueChange={onDoctorFilterChange}
            placeholder={labels.allDoctors}
            readOnly
          />
        )}

        <AppCombobox
          label={labels.categoryLabel}
          options={categoryOptions}
          value={categoryFilter}
          onValueChange={onCategoryFilterChange}
          placeholder={labels.allActive}
          readOnly
        />
      </div>

      {hasActiveFilters && (
        <div className="mt-2.5 flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClearFilters}
            className="min-h-11 gap-1.5 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <X aria-hidden="true" className="size-3.5" />
            {labels.clearFilters}
          </Button>
        </div>
      )}
    </div>
  );
}
