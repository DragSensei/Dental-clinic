"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/i18n/locale-provider";

export function BookingFaq() {
  const { t } = useI18n();

  return (
    <div aria-labelledby="faq-title" className="scroll-mt-28 lg:col-span-7" data-reveal="content" id="faq">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-primary">
          {t.landing.faq.eyebrow}
        </p>
        <h2
          className="font-display mt-3 text-3xl font-semibold leading-[1.08] tracking-tight text-foreground sm:text-4xl lg:text-5xl"
          id="faq-title"
        >
          {t.landing.faq.titleLine1} {t.landing.faq.titleLine2}
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          {t.landing.faq.lead}
        </p>
      </div>

      <Card className="overflow-hidden rounded-2xl px-5 py-0 shadow-xs sm:px-7" data-reveal="card">
        <Accordion>
          {t.landing.faq.items.map(({ question, answer }) => (
            <AccordionItem key={question} value={question} className="border-border">
              <AccordionTrigger className="min-h-14 cursor-pointer py-4 text-sm font-semibold text-foreground hover:no-underline sm:text-base">
                {question}
              </AccordionTrigger>
              <AccordionContent className="pb-5 pe-6 text-sm leading-relaxed text-muted-foreground">
                {answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Card>
    </div>
  );
}
