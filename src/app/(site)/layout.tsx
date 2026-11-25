import type { ReactNode } from "react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import {
  NavigationProgressProvider,
  PortalNavigationFrame,
  SiteMainContent,
} from "@/components/shared/portal-navigation-context";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <NavigationProgressProvider>
      <PortalNavigationFrame className="contents">
        <SiteNav />
        <SiteMainContent>{children}</SiteMainContent>
        <SiteFooter />
      </PortalNavigationFrame>
    </NavigationProgressProvider>
  );
}
