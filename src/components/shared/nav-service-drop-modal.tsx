"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import {
  EXPANDABLE_CARD_SPRING,
  ExpandableCardDialog,
} from "@/components/shared/expandable-card";
import {
  SERVICE_CARD_EXPANDED_CLASS,
  SERVICE_FALLBACK_IMAGE,
  ServiceDetailBody,
} from "@/components/shared/service-detail-body";
import { localizedService } from "@/data/mock/localized-copy";
import { useI18n } from "@/i18n/locale-provider";
import type { Service } from "@/data/clinic-contracts";

export interface NavDropOrigin {
  top: number;
  left: number;
}

interface NavServiceDropModalProps {
  service: Service | null;
  origin: NavDropOrigin | null;
  onClose: () => void;
}

export function NavServiceDropModal({
  service,
  origin,
  onClose,
}: NavServiceDropModalProps) {
  const { locale } = useI18n();
  const prefersReducedMotion = useReducedMotion();
  const [expandedServiceId, setExpandedServiceId] = useState<string | null>(null);

  useEffect(() => {
    if (!service) return;

    const timer = setTimeout(
      () => setExpandedServiceId(service.id),
      prefersReducedMotion ? 0 : 220
    );

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [service, prefersReducedMotion, onClose]);

  if (!service) return null;

  const isExpanded = expandedServiceId === service.id;
  const copy = localizedService(service, locale);
  const src = service.image || SERVICE_FALLBACK_IMAGE;
  const layoutIdPrefix = `nav-${service.id}`;
  const dropTop = origin?.top ?? 76;
  const dropLeft = origin?.left ?? 24;

  return (
    <LayoutGroup id="nav-service-drop-expand">
      {!isExpanded &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed z-[95] pointer-events-none"
            style={{ top: dropTop, left: dropLeft, width: 300 }}
          >
            <motion.div
              layoutId={`card-${layoutIdPrefix}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: -28, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 380, damping: 28, mass: 0.8 }}
              style={{ borderRadius: 20 }}
              className="flex flex-col overflow-hidden border border-brand-border bg-card p-4 shadow-xl"
            >
              <motion.div
                layoutId={`image-${layoutIdPrefix}`}
                transition={EXPANDABLE_CARD_SPRING}
                style={{ borderRadius: 14 }}
                className="relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-muted"
              >
                <img
                  src={src}
                  alt={copy.title}
                  className="h-full w-full object-cover object-center"
                />
                {copy.categoryLabel && (
                  <motion.span
                    layout="position"
                    layoutId={`category-${layoutIdPrefix}`}
                    transition={EXPANDABLE_CARD_SPRING}
                    className="absolute top-3 start-3 z-10 rounded-full bg-background/90 px-2.5 py-0.5 text-[11px] font-semibold text-brand-primary shadow-xs backdrop-blur-md"
                  >
                    {copy.categoryLabel}
                  </motion.span>
                )}
              </motion.div>

              <motion.div
                layout="position"
                layoutId={`heading-${layoutIdPrefix}`}
                transition={EXPANDABLE_CARD_SPRING}
                className="pt-3"
              >
                <p className="line-clamp-2 text-xs font-medium leading-relaxed text-muted-foreground">
                  {copy.description}
                </p>
                <h3 className="mt-1 text-base font-bold text-foreground">
                  {copy.title}
                </h3>
              </motion.div>
            </motion.div>
          </div>,
          document.body
        )}

      <ExpandableCardDialog
        open={isExpanded}
        onClose={() => {
          setExpandedServiceId(null);
          onClose();
        }}
        layoutIdPrefix={layoutIdPrefix}
        title={copy.title}
        src={src}
        description={copy.description}
        category={copy.categoryLabel}
        duration={service.durationMinutes}
        classNameExpanded={SERVICE_CARD_EXPANDED_CLASS}
      >
        <ServiceDetailBody
          serviceId={service.id}
          durationMinutes={service.durationMinutes}
          description={copy.description}
          extendedDetails={copy.extendedDetails}
          onBookClick={() => {
            setExpandedServiceId(null);
            onClose();
          }}
        />
      </ExpandableCardDialog>
    </LayoutGroup>
  );
}
