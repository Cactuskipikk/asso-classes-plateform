"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { Button } from "@/components/ui/button";
import { CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/routing";

/** Asks for a link to choose a new password (053). */
export default function ForgotPasswordPage() {
  const t = useTranslations("passwordReset");
  const tAuth = useTranslations("auth");
  const tSession = useTranslations("session");
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, locale }),
      });
      setState(res.ok ? "sent" : "failed");
    } catch {
      setState("failed");
    }
  }

  return (
    <AuthFrame title={t("forgotTitle")} subtitle={t("forgotHint")}>
      <form onSubmit={submit}>
        <CardContent className="space-y-4">
          {state === "sent" ? (
            <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              {t("forgotSent")}
            </p>
          ) : (
            <>
              {state === "failed" && (
                <p role="alert" className="text-sm text-destructive">
                  {tSession("saveError")}
                </p>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">{tAuth("email")}</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </>
          )}
        </CardContent>
        <CardFooter className="flex flex-col gap-4">
          {state !== "sent" && (
            <Button type="submit" className="w-full" disabled={state === "sending"}>
              {state === "sending" && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {t("forgotSend")}
            </Button>
          )}
          <Link href="/login" className="text-sm text-primary underline-offset-4 hover:underline">
            {t("backToLogin")}
          </Link>
        </CardFooter>
      </form>
    </AuthFrame>
  );
}
