"use client";

import { createContext } from "react";
import type { MiniCalendarConfigValue, TransposedConfigValue } from "./calendar-types";

export const TransposedConfigContext = createContext<TransposedConfigValue | null>(null);
export const MiniCalendarContext = createContext<MiniCalendarConfigValue | null>(null);
