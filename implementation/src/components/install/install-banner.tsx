"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link, usePathname } from "@/i18n/routing";
import { useInstall } from "@/components/install/use-install";

const DISMISSED = "install-banner-dismissed";

/** On a phone, until installed or dismissed: a short invitation to install (051). */
export function InstallBanner() {
  const t = useTranslations("install");
  const { state, prompt } = useInstall();
  const home = usePathname() === "/dashboard";
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setDismissed(localStorage.getItem(DISMISSED) === "1");
  }, []);

  if (!home || !state || dismissed || state.installed || !state.phone) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED, "1");
    setDismissed(true);
  };

  return (
    <div role="region" aria-label={t("title")} className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm">
      <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
      <div className="flex-1 space-y-2">
        <p>{t("banner")}</p>
        <div className="flex flex-wrap gap-2">
          {state.canPrompt ? (
            <Button type="button" size="sm" onClick={() => prompt()}>
              {t("button")}
            </Button>
          ) : (
            <Button asChild size="sm">
              <Link href="/dashboard/settings#installer">{t("howTo")}</Link>
            </Button>
          )}
          <Button type="button" size="sm" variant="ghost" onClick={dismiss}>
            {t("later")}
          </Button>
        </div>
      </div>
      <button type="button" aria-label={t("later")} onClick={dismiss} className="text-muted-foreground">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
