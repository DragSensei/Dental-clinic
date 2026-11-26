"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";

export const DASHBOARD_EASE = [0.22, 1, 0.36, 1] as const;

export const dashboardFadeUp = {
  hidden: { opacity: 0, y: 10 },
  visible: (index = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.24,
      delay: Math.min(index, 8) * 0.04,
      ease: DASHBOARD_EASE,
    },
  }),
};

export function DashboardMotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
