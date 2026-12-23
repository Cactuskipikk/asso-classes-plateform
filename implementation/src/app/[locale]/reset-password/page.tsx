"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { Button } from "@/components/ui/button";
import { CardContent, CardFooter } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Link, useRouter } from "@/i18n/routing";

// Reading the address (?token=) needs a Suspense boundary.
export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  );
}

/** Chooses a new password with the link received by email (053). */
function ResetForm() {
  const t = useTranslations("passwordReset");
  const tAuth = useTranslations("auth");
  const tSession = useTranslations("session");
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) return setError(tAuth("passwordMismatch"));
    setSaving(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      if (res.ok) {
        router.push("/login?reset=1");
        return;
      }
      const body = await res.json().catch(() => ({}));
      setError(body.error === "invalid_token" ? t("resetInvalid") : tAuth("passwordTooWeak"));
    } catch {
      setError(tSession("saveError"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthFrame title={t("resetTitle")}>
      <form onSubmit={submit}>
        <CardContent className="space-y-4">
          {error && (
            <div role="alert" className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <p>{error}</p>
              {error === t("resetInvalid") && (
                <Link href="/forgot-password" className="font-medium underline">
                  {t("askAgain")}
                </Link>
              )}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="new-password">{t("newPassword")}</Label>
            <PasswordInput id="new-password" value={password} onChange={setPassword} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm-password">{tAuth("confirmPassword")}</Label>
            <PasswordInput id="confirm-password" value={confirm} onChange={setConfirm} required showRules={false} />
          </div>
        </CardContent>
        <CardFooter className="flex flex-col gap-4">
          <Button type="submit" className="w-full" disabled={saving || !token}>
            {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {t("resetSave")}
          </Button>
          <Link href="/login" className="text-sm text-primary underline-offset-4 hover:underline">
            {t("backToLogin")}
          </Link>
        </CardFooter>
      </form>
    </AuthFrame>
  );
}
