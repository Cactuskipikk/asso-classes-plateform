"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { ApiError, quietFetch } from "@/lib/dashboard-helpers";

/** New password typed twice, checked against the rules. */
function NewPasswordFields({
  idPrefix,
  password,
  confirm,
  onPassword,
  onConfirm,
}: {
  idPrefix: string;
  password: string;
  confirm: string;
  onPassword: (v: string) => void;
  onConfirm: (v: string) => void;
}) {
  const t = useTranslations("passwordReset");
  const tAuth = useTranslations("auth");
  return (
    <>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-new`}>{t("newPassword")}</Label>
        <PasswordInput id={`${idPrefix}-new`} value={password} onChange={onPassword} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-confirm`}>{tAuth("confirmPassword")}</Label>
        <PasswordInput id={`${idPrefix}-confirm`} value={confirm} onChange={onConfirm} required showRules={false} />
      </div>
    </>
  );
}

/** Changes one's own password; every session then ends, this one too (053). */
export function ChangePasswordCard() {
  const t = useTranslations("passwordReset");
  const tAuth = useTranslations("auth");
  const tSession = useTranslations("session");
  const locale = useLocale();
  const [current, setCurrent] = useState("");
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
      await quietFetch("/api/users/me/password", {
        method: "PUT",
        body: JSON.stringify({ currentPassword: current, password }),
      });
      await signOut({ callbackUrl: `/${locale}/login?changed=1` });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      setError(
        code === "wrong_password"
          ? t("wrongPassword")
          : code === "rate_limited"
            ? tAuth("rateLimited")
            : err instanceof ApiError && err.status === 400
              ? tAuth("passwordTooWeak")
              : tSession("saveError")
      );
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5" />
          {t("changeTitle")}
        </CardTitle>
        <CardDescription>{t("changeHint")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="current-password">{t("currentPassword")}</Label>
            <PasswordInput
              id="current-password"
              value={current}
              onChange={setCurrent}
              required
              showRules={false}
              autoComplete="current-password"
            />
          </div>
          <NewPasswordFields idPrefix="own" password={password} confirm={confirm} onPassword={setPassword} onConfirm={setConfirm} />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {t("changeSave")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** A parent chooses a new password for their child (053). */
export function ChildPasswordCard({ studentId, name }: { studentId: string; name: string }) {
  const t = useTranslations("passwordReset");
  const tAuth = useTranslations("auth");
  const tSession = useTranslations("session");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (password !== confirm) return setMessage({ ok: false, text: tAuth("passwordMismatch") });
    setSaving(true);
    try {
      await quietFetch(`/api/students/${studentId}/password`, {
        method: "PUT",
        body: JSON.stringify({ password }),
      });
      setPassword("");
      setConfirm("");
      setMessage({ ok: true, text: t("childSaved", { name }) });
    } catch (err) {
      setMessage({
        ok: false,
        text: err instanceof ApiError && err.status === 400 ? tAuth("passwordTooWeak") : tSession("saveError"),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5" />
          {t("childTitle", { name })}
        </CardTitle>
        <CardDescription>{t("childHint")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <NewPasswordFields idPrefix="child" password={password} confirm={confirm} onPassword={setPassword} onConfirm={setConfirm} />
          {message && (
            <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm text-emerald-700" : "text-sm text-destructive"}>
              {message.text}
            </p>
          )}
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {t("changeSave")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
