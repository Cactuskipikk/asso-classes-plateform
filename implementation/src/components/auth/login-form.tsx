"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useTranslations } from "next-intl";
import { Link, routing, useRouter } from "@/i18n/routing";
import { FlaskConical, GraduationCap, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import type { DemoAccount } from "@/lib/demo";

/**
 * Sign-in form. In demo mode, `demoAccounts` lists the demo accounts, and one
 * click fills the form with one of them.
 */
export function LoginForm({ demoAccounts }: { demoAccounts?: readonly DemoAccount[] }) {
  const t = useTranslations("auth");
  const tCommon = useTranslations("common");
  const tReset = useTranslations("passwordReset");
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const searchParams = useSearchParams();
  const expired = searchParams.get("expired") === "1";
  // After a new password (053): by link, or changed in the settings.
  const notice = searchParams.get("reset") === "1" ? "resetDone" : searchParams.get("changed") === "1" ? "changedDone" : null;
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        const messages: Record<string, string> = {
          rate_limited: t("rateLimited"),
          registration_pending: t("registrationPending"),
          registration_rejected: t("registrationRejected"),
        };
        setError(messages[result.code ?? ""] ?? t("invalidCredentials"));
        return;
      }

      // Each person finds the application in the language they chose (044).
      const me = await fetch("/api/users/me")
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null);
      const saved = routing.locales.find((l) => l === me?.locale);
      router.push("/dashboard", saved ? { locale: saved } : undefined);
      router.refresh();
    } catch {
      setError(t("invalidCredentials"));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-indigo-50 via-white to-blue-100 px-4 py-12 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 top-0 h-72 w-72 rounded-full bg-indigo-300/30 blur-3xl dark:bg-indigo-600/20" />
        <div className="absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-blue-300/30 blur-3xl dark:bg-blue-600/20" />
      </div>

      <div className="absolute end-4 top-4 z-10">
        <LanguageSwitcher variant="outline" showLabel />
      </div>

      <Card className="relative z-10 w-full max-w-md border-white/60 bg-white/80 shadow-xl backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80">
        <CardHeader className="space-y-4 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg">
            <GraduationCap className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <CardTitle className="text-2xl">{t("loginTitle")}</CardTitle>
            <CardDescription>{t("loginSubtitle")}</CardDescription>
          </div>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {expired && !error && (
              <div
                role="status"
                className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
              >
                {t("sessionExpired")}
              </div>
            )}
            {notice && !error && (
              <div
                role="status"
                className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
              >
                {tReset(notice)}
              </div>
            )}
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {error}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">{t("email")}</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="nom@exemple.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isLoading}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <Label htmlFor="password">{t("password")}</Label>
                <Link
                  href="/forgot-password"
                  className="text-sm text-primary underline-offset-4 hover:underline"
                >
                  {t("forgotPassword")}
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={isLoading}
              />
            </div>
          </CardContent>

          <CardFooter className="flex flex-col gap-4">
            <Button type="submit" className="w-full" size="lg" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {tCommon("loading")}
                </>
              ) : (
                t("login")
              )}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              {t("noAccount")}{" "}
              <Link
                href="/register"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("register")}
              </Link>
            </p>
            <Link
              href="/privacy"
              className="text-sm text-muted-foreground underline-offset-4 hover:underline"
            >
              {t("privacyPolicy")}
            </Link>
          </CardFooter>
        </form>

        {demoAccounts && demoAccounts.length > 0 && (
          <div data-testid="demo-accounts" className="border-t px-6 pb-6 pt-4">
            <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <div>
                <p className="font-medium">{t("demoTitle")}</p>
                <p>{t("demoHint")}</p>
              </div>
            </div>
            <ul className="space-y-2">
              {demoAccounts.map((account) => (
                <li
                  key={account.email}
                  className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{t(`demoRoles.${account.label}`)}</p>
                    <p className="truncate text-muted-foreground" dir="ltr">
                      {account.email} · {account.password}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEmail(account.email);
                      setPassword(account.password);
                      setError("");
                    }}
                    disabled={isLoading}
                  >
                    {t("demoUse")}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}
