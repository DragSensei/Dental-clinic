import * as React from "react"
import { cn } from "@/lib/utils"

export interface SkeletonProps extends React.ComponentProps<"div"> {
  /**
   * When true (default), enables an animated luminous glowing shimmer sheen.
   */
  glow?: boolean
  /**
   * Optional accessible loading announcement rendered inside a live status region.
   */
  label?: string
}

function Skeleton({ className, glow = true, label, children, ...props }: SkeletonProps) {
  return (
    <div
      data-slot="skeleton"
      role={label ? "status" : undefined}
      aria-live={label ? "polite" : undefined}
      aria-busy={label ? true : undefined}
      className={cn(
        "rounded-md bg-muted/80 animate-pulse motion-reduce:animate-none",
        glow && "skeleton-glow",
        className
      )}
      {...props}
    >
      {label ? <span className="sr-only">{label}</span> : children}
    </div>
  )
}

export { Skeleton }
