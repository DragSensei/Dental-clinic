"use client";

import { createContext, useContext } from "react";

export type DoctorSidebarContextValue = {
  collapsed: boolean;
  onToggle: () => void;
  signedInEmail?: string | null;
  doctorName?: string | null;
  onSignOut?: () => void;
};

export const DoctorSidebarContext = createContext<DoctorSidebarContextValue | null>(null);

export function useDoctorSidebar(): DoctorSidebarContextValue | null {
  return useContext(DoctorSidebarContext);
}
