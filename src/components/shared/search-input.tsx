"use client";

import type { ChangeEvent, ComponentProps } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface SearchInputProps
  extends Omit<ComponentProps<typeof Input>, "onChange" | "value"> {
  value: string;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  onValueChange?: (value: string) => void;
  onClear?: () => void;
  clearLabel?: string;
  showClear?: boolean;
  containerClassName?: string;
}

/**
 * RTL-safe search input with leading icon and an accessible 44px clear action.
 */
export function SearchInput({
  value,
  onChange,
  onValueChange,
  onClear,
  clearLabel = "Clear search",
  showClear = true,
  containerClassName,
  className,
  type = "text",
  ...props
}: SearchInputProps) {
  const canClear = showClear && Boolean(value) && Boolean(onClear || onValueChange);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange?.(event);
    onValueChange?.(event.target.value);
  };

  const handleClear = () => {
    if (onClear) {
      onClear();
    } else {
      onValueChange?.("");
    }
  };

  return (
    <div className={cn("relative", containerClassName)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type={type}
        value={value}
        onChange={handleChange}
        className={cn("min-h-11 ps-10", canClear && "pe-11", className)}
        {...props}
      />
      {canClear && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={clearLabel}
          onClick={handleClear}
          className="absolute end-1 top-1/2 -translate-y-1/2 rounded-full text-muted-foreground hover:text-foreground"
        >
          <X aria-hidden="true" className="size-4" />
        </Button>
      )}
    </div>
  );
}
