"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { intlLocale } from "@/components/dashboard/use-dates";
import { CENTER_TIME_ZONE } from "@/lib/center-time";
import { ApiError, quietFetch } from "@/lib/dashboard-helpers";

type EmailState = {
  provider: "brevo" | "test";
  from: string;
  configured: boolean;
  sent: number;
  pending: number;
  failed: number;
  lastError: string | null;
  lastErrorAt: string | null;
};

/** How the app's emails go out, and a test email to check it (029). */
export function EmailCard() {
  const t = useTranslations("emailSettings");
  const tSession = useTranslations("session");
  const locale = useLocale();
  const [state, setState] = useState<EmailState | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const load = () =>
    quietFetch<EmailState>("/api/email")
      .then(setState)
      .catch(() => setLoadFailed(true));
  useEffect(() => {
    load();
  }, []);

  async function sendTest() {
    setSending(true);
    setResult(null);
    try {
      const sent = await quietFetch<{ to: string; provider: string }>("/api/email/test", { method: "POST" });
      setResult({ ok: true, text: sent.provider === "test" ? t("sentTest") : t("sent", { email: sent.to }) });
    } catch (error) {
      const detail = error instanceof ApiError ? String((error.body as { error?: string })?.error ?? error.status) : "-";
      setResult({ ok: false, text: t("failed", { error: detail }) });
    } finally {
      setSending(false);
      load();
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mail className="h-5 w-5" />
          {t("title")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {loadFailed && (
          <p role="alert" className="text-destructive">
            {tSession("loadError")}
          </p>
        )}
        {state && (
          <>
            <p className={state.configured ? "" : "text-destructive"}>
              {state.provider === "test"
                ? t("modeTest")
                : state.configured
                  ? t("modeBrevo", { from: state.from })
                  : t("notConfigured")}
            </p>
            <p className="text-muted-foreground">
              {t("week", { sent: state.sent, pending: state.pending, failed: state.failed })}
            </p>
            {state.lastError && state.lastErrorAt && (
              <p className="text-destructive">
                {t("lastError", {
                  date: new Date(state.lastErrorAt).toLocaleString(intlLocale(locale), {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: CENTER_TIME_ZONE,
                  }),
                  error: state.lastError,
                })}
              </p>
            )}
          </>
        )}
        <Button type="button" variant="outline" onClick={sendTest} disabled={sending}>
          {sending && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
          {t("send")}
        </Button>
        {result && (
          <p role="status" className={result.ok ? "text-emerald-700" : "text-destructive"}>
            {result.text}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
