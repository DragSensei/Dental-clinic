"use client";

import { usePathname } from "next/navigation";
import { CalendarDays, Clock, LayoutDashboard } from "lucide-react";
import { useI18n } from "@/i18n/locale-provider";
import { DashboardSidebar, type DashboardNavItem } from "@/components/shared/dashboard-sidebar";
import { useDoctorSidebar } from "./doctor-sidebar-context";

const DOCTOR_NAV_ITEMS = [
  { key: "overview", href: "/doctor/overview", icon: LayoutDashboard },
  { key: "schedule", href: "/doctor/schedule", icon: CalendarDays },
  { key: "hours", href: "/doctor/hours", icon: Clock },
] as const;

export function DoctorNavigationClient(props?: {
  collapsed?: boolean;
  onToggle?: () => void;
  signedInEmail?: string | null;
  doctorName?: string | null;
  onSignOut?: () => void;
}) {
  const context = useDoctorSidebar();
  const collapsed = props?.collapsed ?? context?.collapsed ?? false;
  const onToggle = props?.onToggle ?? context?.onToggle ?? (() => {});
  const signedInEmail =
    props?.signedInEmail !== undefined ? props.signedInEmail : context?.signedInEmail;
  const doctorName =
    props?.doctorName !== undefined ? props.doctorName : context?.doctorName;
  const onSignOut = props?.onSignOut ?? context?.onSignOut;

  const pathname = usePathname();
  const { t } = useI18n();
  const copy = t.doctor.schedule;

  const items: DashboardNavItem[] = DOCTOR_NAV_ITEMS.map((item) => {
    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
    return {
      key: item.href,
      label: copy[item.key],
      href: item.href,
      icon: item.icon,
      active,
    };
  });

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
      userDisplayName={doctorName ?? signedInEmail ?? copy.defaultDoctorName}
      roleLabel={copy.roleLabel}
      signOutLabel={copy.signOut}
      onSignOut={onSignOut}
    />
  );
}

export default DoctorNavigationClient;
