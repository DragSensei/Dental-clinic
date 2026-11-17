"use client";

import { createContext, useContext } from "react";

export type ReceptionistSidebarContextValue = {
  collapsed: boolean;
  onToggle: () => void;
  signedInEmail?: string | null;
  userDisplayName?: string | null;
  role?: string | null;
  onSignOut?: () => void;
};

export const ReceptionistSidebarContext = createContext<ReceptionistSidebarContextValue | null>(null);

export function useReceptionistSidebar(): ReceptionistSidebarContextValue | null {
  return useContext(ReceptionistSidebarContext);
}
