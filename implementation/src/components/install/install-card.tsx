"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useInstall, type Platform } from "@/components/install/use-install";

/** The steps to put the app on the home screen, for this phone first (051). */
export function InstallSteps({ platform }: { platform: Platform }) {
  const t = useTranslations("install");
  const order: Platform[] = platform === "android" ? ["android", "ios"] : ["ios", "android"];
  return (
    <div className="space-y-3 text-sm">
      {order.map((p) => (
        <div key={p}>
          <p className="font-medium">{t(`${p}.title`)}</p>
          <ol className="ms-5 list-decimal space-y-1 text-muted-foreground">
            {[1, 2, 3].map((n) => (
              <li key={n}>{t(`${p}.step${n}`)}</li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

export function InstallCard() {
  const t = useTranslations("install");
  const { state, prompt } = useInstall();
  const card = useRef<HTMLDivElement>(null);

  // Shown after loading: the browser cannot jump to #installer by itself.
  useEffect(() => {
    if (state && window.location.hash === "#installer") card.current?.scrollIntoView();
  }, [state]);

  if (!state) return null;

  return (
    <Card id="installer" ref={card}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Smartphone className="h-5 w-5" />
          {t("title")}
        </CardTitle>
        <CardDescription>{t("hint")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {state.installed ? (
          <p className="flex items-center gap-2 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            {t("installed")}
          </p>
        ) : (
          <>
            {state.canPrompt && (
              <Button type="button" onClick={() => prompt()}>
                {t("button")}
              </Button>
            )}
            <InstallSteps platform={state.platform} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
