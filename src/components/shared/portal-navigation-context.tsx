"use client";

import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  PortalRouteSkeleton,
  type PortalSkeletonVariant,
} from "@/components/shared/portal-route-skeleton";
import { cn } from "@/lib/utils";

type PendingTarget = {
  pathname: string;
  fullHref: string;
};

type NavigationProgressContextValue = {
  pendingHref: string | null;
  pendingPathname: string | null;
  beginNavigation: (href: string) => void;
  navigate: (href: string) => void;
  prefetch: (href: string) => void;
  isPendingHref: (href: string) => boolean;
};

const NavigationProgressContext = createContext<NavigationProgressContextValue | null>(null);

const DETAIL_PATH_PATTERN =
  /\/(?:patients(?:\/files)?|appointments\/[^/]+|billing\/[^/]+|doctors\/[^/]+|services\/[^/]+|accounts\/[^/]+)$/;

function resolveTarget(href: string): PendingTarget | null {
  if (typeof window === "undefined") return null;
  const trimmed = href.trim();
  if (
    !trimmed ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("tel:") ||
    trimmed.startsWith("javascript:")
  ) {
    return null;
  }
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.origin !== window.location.origin) return null;
    return {
      pathname: parsed.pathname,
      fullHref: `${parsed.pathname}${parsed.search}`,
    };
  } catch {
    return null;
  }
}

function SearchParamsObserver({ onChange }: { onChange: (search: string) => void }) {
  const searchParams = useSearchParams();
  const serialized = searchParams.toString();

  useEffect(() => {
    onChange(serialized ? `?${serialized}` : "");
  }, [onChange, serialized]);

  return null;
}

export function NavigationProgressProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [search, setSearch] = useState("");
  const [pendingNav, setPendingNav] = useState<{
    startedAtUrl: string;
    target: PendingTarget;
  } | null>(null);

  const currentFullHref = `${pathname}${search}`;
  if (pendingNav && pendingNav.startedAtUrl !== currentFullHref) {
    setPendingNav(null);
  }
  const pendingTarget =
    pendingNav && pendingNav.startedAtUrl === currentFullHref ? pendingNav.target : null;

  useEffect(() => {
    if (!pendingTarget) return;
    const handlePopState = () => setPendingNav(null);
    const timeout = window.setTimeout(() => setPendingNav(null), 15_000);
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [pendingTarget]);

  const beginNavigation = useCallback(
    (href: string) => {
      const target = resolveTarget(href);
      if (!target) return;
      const liveFullHref =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : currentFullHref;
      if (target.fullHref === liveFullHref) return;
      setPendingNav({ startedAtUrl: currentFullHref, target });
    },
    [currentFullHref]
  );

  const navigate = useCallback(
    (href: string) => {
      beginNavigation(href);
      router.push(href);
    },
    [beginNavigation, router]
  );

  const prefetch = useCallback(
    (href: string) => {
      if (!href.trim().startsWith("/")) return;
      router.prefetch(href);
    },
    [router]
  );

  const isPendingHref = useCallback(
    (href: string) => {
      if (!pendingTarget) return false;
      const resolved = resolveTarget(href);
      if (!resolved) return false;
      return (
        resolved.fullHref === pendingTarget.fullHref ||
        resolved.pathname === pendingTarget.pathname
      );
    },
    [pendingTarget]
  );

  const value = useMemo<NavigationProgressContextValue>(
    () => ({
      pendingHref: pendingTarget?.fullHref ?? null,
      pendingPathname: pendingTarget?.pathname ?? null,
      beginNavigation,
      navigate,
      prefetch,
      isPendingHref,
    }),
    [beginNavigation, isPendingHref, navigate, pendingTarget, prefetch]
  );

  return (
    <NavigationProgressContext.Provider value={value}>
      <Suspense fallback={null}>
        <SearchParamsObserver onChange={setSearch} />
      </Suspense>
      {pendingTarget && (
        <div
          aria-hidden="true"
          data-nav-pending="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-1 overflow-hidden bg-primary/15"
        >
          <div className="h-full w-2/3 animate-pulse rounded-e-full bg-primary motion-reduce:animate-none" />
        </div>
      )}
      {children}
    </NavigationProgressContext.Provider>
  );
}

export function usePortalNavigation(): NavigationProgressContextValue {
  const ctx = useContext(NavigationProgressContext);
  const router = useRouter();

  return useMemo(() => {
    if (ctx) return ctx;
    return {
      pendingHref: null,
      pendingPathname: null,
      beginNavigation: () => {},
      navigate: (href: string) => router.push(href),
      prefetch: (href: string) => {
        if (href.trim().startsWith("/")) router.prefetch(href);
      },
      isPendingHref: () => false,
    };
  }, [ctx, router]);
}

function shouldIgnoreAnchorClick(event: MouseEvent<HTMLElement>): string | null {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return null;
  }
  const target = event.target;
  if (!(target instanceof Element)) return null;
  const anchor = target.closest("a[href]");
  if (!(anchor instanceof HTMLAnchorElement)) return null;
  if (
    anchor.hasAttribute("download") ||
    anchor.hasAttribute("data-no-nav-skeleton") ||
    (anchor.target && anchor.target !== "_self")
  ) {
    return null;
  }
  return anchor.getAttribute("href");
}

export function PortalNavigationFrame({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const { beginNavigation } = usePortalNavigation();

  return (
    <div
      className={className}
      onClickCapture={(event) => {
        const href = shouldIgnoreAnchorClick(event);
        if (href) {
          beginNavigation(href);
        }
      }}
    >
      {children}
    </div>
  );
}

export function PortalMainContent({
  children,
  loadingLabel,
  defaultVariant = "overview",
}: {
  children: ReactNode;
  loadingLabel: string;
  defaultVariant?: PortalSkeletonVariant;
}) {
  const { pendingHref, pendingPathname } = usePortalNavigation();
  const isNavigating = pendingHref !== null;
  const activeVariant: PortalSkeletonVariant =
    defaultVariant === "site"
      ? "site"
      : pendingPathname && DETAIL_PATH_PATTERN.test(pendingPathname)
        ? "detail"
        : defaultVariant;

  return (
    <>
      {isNavigating ? (
        <PortalRouteSkeleton variant={activeVariant} label={loadingLabel} />
      ) : null}
      <div className={cn(isNavigating ? "hidden" : "contents")} aria-hidden={isNavigating || undefined}>
        <Suspense fallback={<PortalRouteSkeleton variant={defaultVariant} label={loadingLabel} />}>
          {children}
        </Suspense>
      </div>
    </>
  );
}

export function SiteMainContent({ children }: { children: ReactNode }) {
  const { pendingHref } = usePortalNavigation();
  const isNavigating = pendingHref !== null;

  return (
    <>
      {isNavigating ? <PortalRouteSkeleton variant="site" /> : null}
      <div className={cn(isNavigating ? "hidden" : "contents")} aria-hidden={isNavigating || undefined}>
        {children}
      </div>
    </>
  );
}
