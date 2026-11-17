"use client";

import { usePathname } from "next/navigation";
import { CalendarDays, CreditCard, LayoutDashboard, Users } from "lucide-react";
import { useI18n } from "@/i18n/locale-provider";
import { useSession } from "@/data/use-session";
import { DashboardSidebar, type DashboardNavItem } from "@/components/shared/dashboard-sidebar";
import { useReceptionistSidebar } from "./receptionist-sidebar-context";

const RECEPTIONIST_NAV_ITEMS = [
  { key: "overview", href: "/receptionist/overview", icon: LayoutDashboard },
  { key: "calendar", href: "/receptionist/schedule", icon: CalendarDays },
  { key: "patients", href: "/receptionist/patients", icon: Users },
  { key: "billing", href: "/receptionist/billing", icon: CreditCard },
] as const;

export function ReceptionistNavigationClient(props?: {
  collapsed?: boolean;
  onToggle?: () => void;
  signedInEmail?: string | null;
  userDisplayName?: string | null;
  role?: string | null;
  onSignOut?: () => void;
}) {
  const context = useReceptionistSidebar();
  const session = useSession();
  const collapsed = props?.collapsed ?? context?.collapsed ?? false;
  const onToggle = props?.onToggle ?? context?.onToggle ?? (() => {});
  const signedInEmail =
    props?.signedInEmail !== undefined ? props.signedInEmail : context?.signedInEmail;
  const userDisplayName =
    props?.userDisplayName !== undefined ? props.userDisplayName : context?.userDisplayName;
  const role = props?.role ?? context?.role ?? session.role;
  const onSignOut = props?.onSignOut ?? context?.onSignOut;

  const pathname = usePathname();
  const { t } = useI18n();
  const copy = t.receptionist;

  const items: DashboardNavItem[] = RECEPTIONIST_NAV_ITEMS.map((item) => {
    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
    return {
      key: item.href,
      label: copy[item.key],
      href: item.href,
      icon: item.icon,
      active,
    };
  });

  const roleLabel = role === "admin" ? t.admin.accounts.roleAdmin : copy.roleLabel;

  return (
    <DashboardSidebar
      items={items}
      workspaceLabel={copy.portalTitle}
      navAriaLabel={copy.navAriaLabel}
      collapsed={collapsed}
      onToggle={onToggle}
      expandLabel={copy.expandSidebar}
      collapseLabel={copy.collapseSidebar}
      expandTitle={copy.expandTitle}
      collapseTitle={copy.collapseTitle}
      signedInEmail={signedInEmail}
      userDisplayName={userDisplayName ?? signedInEmail ?? copy.defaultUserName}
      roleLabel={roleLabel}
      signOutLabel={copy.signOut}
      onSignOut={onSignOut}
    />
  );
}

export default ReceptionistNavigationClient;
