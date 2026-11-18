"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/i18n/locale-provider";

export function NotFoundBody() {
  const { t } = useI18n();
  return (
    <main className="page-shell flex-1">
      <Card className="mx-auto max-w-2xl p-8 text-center shadow-none">
        <p className="eyebrow">{t.system.notFoundEyebrow}</p>
        <h1 className="page-title">{t.system.notFoundTitle}</h1>
        <p className="mt-4 text-muted-foreground">{t.system.notFoundBody}</p>
        <Link
          className={buttonVariants({
            variant: "default",
            className: "mt-6 mx-auto min-h-11 w-fit px-5 font-semibold",
          })}
          href="/"
        >
          {t.system.returnHome}
        </Link>
      </Card>
    </main>
  );
}
