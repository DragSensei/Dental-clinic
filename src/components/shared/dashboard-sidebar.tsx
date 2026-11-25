"use client";
/* eslint-disable @next/next/no-img-element */

import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { MotionConfig, motion } from "motion/react";
import { Loader2, LogOut, PanelLeftClose, PanelLeftOpen, User, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePortalNavigation } from "@/components/shared/portal-navigation-context";
import { useSession } from "@/data/use-session";
import { DashboardBottomNav } from "./dashboard-bottom-nav";
import type { BottomNavItem } from "@/components/ui/bottom-nav-bar";

function SidebarPendingSpinner({ forcePending }: { forcePending: boolean }) {
  const { pending } = useLinkStatus();
  const visible = forcePending || pending;
  return (
    <span
      aria-hidden="true"
      className={`ms-auto relative z-10 inline-flex size-4 shrink-0 items-center justify-center transition-opacity duration-150 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      {visible ? (
        <Loader2 className="size-3.5 animate-spin text-primary motion-reduce:animate-none" />
      ) : null}
    </span>
  );
}

export type DashboardNavItem = {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  active: boolean;
};

export type DashboardSidebarProps = {
  items: DashboardNavItem[];
  workspaceLabel: string;
  navAriaLabel: string;
  collapsed: boolean;
  onToggle: () => void;
  expandLabel: string;
  collapseLabel: string;
  expandTitle: string;
  collapseTitle: string;
  signedInEmail?: string | null;
  userDisplayName?: string | null;
  userImage?: string | null;
  roleLabel: string;
  signOutLabel: string;
  onSignOut?: () => void;
};

export function DashboardSidebar({
  items,
  workspaceLabel,
  navAriaLabel,
  collapsed,
  onToggle,
  expandLabel,
  collapseLabel,
  expandTitle,
  collapseTitle,
  signedInEmail,
  userDisplayName,
  userImage,
  roleLabel,
  signOutLabel,
  onSignOut,
}: DashboardSidebarProps) {
  const router = useRouter();
  const { isPendingHref } = usePortalNavigation();
  const { image: sessionImage } = useSession();
  const resolvedUserImage = userImage !== undefined ? userImage : sessionImage;
  const hasPendingSidebarItem = items.some((item) => isPendingHref(item.href));
  const resolvedItems = items.map((item) => {
    const isPending = isPendingHref(item.href);
    return {
      ...item,
      isPending,
      visualActive: isPending || (item.active && !hasPendingSidebarItem),
    };
  });
  const mobileItems: BottomNavItem[] = resolvedItems.map((item) => ({
    key: item.href,
    label: item.label,
    icon: item.icon,
    href: item.href,
    active: item.visualActive,
  }));

  const userInitial = userDisplayName
    ? userDisplayName.charAt(0).toUpperCase()
    : signedInEmail
    ? signedInEmail.charAt(0).toUpperCase()
    : "A";

  return (
    <MotionConfig reducedMotion="user">
      <DashboardBottomNav items={mobileItems} ariaLabel={navAriaLabel} />

      <aside
        className={`hidden self-start p-3 transition-[width] duration-300 motion-reduce:transition-none md:sticky md:top-14 md:flex md:flex-col md:h-[calc(100vh-3.5rem)] ${
          collapsed ? "md:w-[88px]" : "md:w-[272px]"
        }`}
      >
        <div
          className={`flex h-full min-h-0 flex-col rounded-[2rem] border border-border bg-card shadow-sm ${
            collapsed ? "p-1.5" : "p-3"
          }`}
        >
          <div
            className={`mb-2 flex h-12 shrink-0 items-center ${
              collapsed ? "justify-center" : "justify-between px-2"
            }`}
          >
            {!collapsed && (
              <span className="truncate text-sm font-semibold tracking-tight text-foreground">
                {workspaceLabel}
              </span>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onToggle}
              aria-expanded={!collapsed}
              aria-label={collapsed ? expandLabel : collapseLabel}
              title={collapsed ? expandTitle : collapseTitle}
              className="size-10 min-h-11 min-w-11 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
            >
              <span className="sr-only">{collapsed ? expandLabel : collapseLabel}</span>
              {collapsed ? (
                <PanelLeftOpen aria-hidden="true" className="size-5 rtl:-scale-x-100" />
              ) : (
                <PanelLeftClose aria-hidden="true" className="size-5 rtl:-scale-x-100" />
              )}
            </Button>
          </div>

          <nav
            aria-label={navAriaLabel}
            className={`min-h-0 flex-1 overflow-y-auto py-2 ${collapsed ? "space-y-3" : "space-y-1.5"}`}
          >
            {resolvedItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                prefetch
                onMouseEnter={() => {
                  if (!item.active) router.prefetch(item.href);
                }}
                onFocus={() => {
                  if (!item.active) router.prefetch(item.href);
                }}
                aria-current={item.active ? "page" : undefined}
                aria-busy={item.isPending || undefined}
                title={collapsed ? item.label : undefined}
                className={`group relative flex min-h-11 items-center overflow-hidden text-sm font-medium transition-[color,background-color] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  collapsed
                    ? "h-11 w-11 justify-center gap-0 px-0 mx-auto rounded-xl"
                    : "w-full gap-3 px-3 py-2.5 rounded-xl"
                } ${
                  item.visualActive
                    ? "text-foreground font-semibold"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                }`}
              >
                {item.visualActive ? (
                  <motion.span
                    layoutId={`sidebar-active-pill-${navAriaLabel}`}
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="pointer-events-none absolute inset-0 rounded-xl bg-secondary ring-1 ring-primary/15"
                  />
                ) : null}
                <span
                  className={`relative z-10 grid size-9 shrink-0 place-items-center rounded-lg transition-[background-color,color,transform] duration-300 ease-out group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${
                    item.visualActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground group-hover:text-foreground"
                  }`}
                >
                  <item.icon aria-hidden="true" className="size-5" />
                </span>
                <span
                  className={`relative z-10 overflow-hidden whitespace-nowrap transition-[max-width,opacity,transform] duration-200 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 ${
                    collapsed ? "max-w-0 opacity-0" : "max-w-40 opacity-100"
                  }`}
                >
                  {item.label}
                </span>
                {!collapsed ? <SidebarPendingSpinner forcePending={item.isPending} /> : null}
              </Link>
            ))}
          </nav>

          <div className="mt-auto shrink-0 border-t border-border pt-3">
            {collapsed ? (
              <div className="flex flex-col items-center gap-2">
                <div
                  className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/15 text-brand-link font-semibold text-sm"
                  title={signedInEmail ?? undefined}
                  aria-label={signedInEmail ?? undefined}
                >
                  {resolvedUserImage ? (
                    <img
                      src={resolvedUserImage}
                      alt={userDisplayName ?? signedInEmail ?? "Profile"}
                      className="size-full object-cover object-top"
                    />
                  ) : signedInEmail || userDisplayName ? (
                    userInitial
                  ) : (
                    <User aria-hidden="true" className="size-5" />
                  )}
                </div>
                {onSignOut && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={onSignOut}
                    title={signOutLabel}
                    aria-label={signOutLabel}
                    className="group/logout size-10 min-h-11 min-w-11 shrink-0 rounded-full border border-transparent text-muted-foreground transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-destructive/30 hover:bg-destructive/15 hover:text-destructive hover:shadow-xs active:translate-y-0 active:scale-95 dark:hover:border-destructive/40 dark:hover:bg-destructive/25 dark:hover:text-destructive"
                  >
                    <LogOut
                      aria-hidden="true"
                      className="size-4 transition-transform duration-200 ease-out group-hover/logout:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover/logout:-translate-x-0.5"
                    />
                    <span className="sr-only">{signOutLabel}</span>
                  </Button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-2xl border border-border/70 bg-muted/40 p-2.5">
                <div
                  className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/15 text-brand-link font-semibold text-sm"
                  aria-hidden="true"
                >
                  {resolvedUserImage ? (
                    <img
                      src={resolvedUserImage}
                      alt=""
                      className="size-full object-cover object-top"
                    />
                  ) : signedInEmail || userDisplayName ? (
                    userInitial
                  ) : (
                    <User className="size-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-xs font-semibold text-foreground"
                    title={userDisplayName || signedInEmail || undefined}
                  >
                    {userDisplayName || signedInEmail || "User"}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {roleLabel}
                  </p>
                </div>
                {onSignOut && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={onSignOut}
                    title={signOutLabel}
                    aria-label={signOutLabel}
                    className="group/logout shrink-0 rounded-xl border border-transparent text-muted-foreground transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-destructive/30 hover:bg-destructive/15 hover:text-destructive hover:shadow-xs active:translate-y-0 active:scale-95 dark:hover:border-destructive/40 dark:hover:bg-destructive/25 dark:hover:text-destructive"
                  >
                    <LogOut
                      aria-hidden="true"
                      className="size-4 transition-transform duration-200 ease-out group-hover/logout:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover/logout:-translate-x-0.5"
                    />
                    <span className="sr-only">{signOutLabel}</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </aside>
    </MotionConfig>
  );
}

export default DashboardSidebar;
