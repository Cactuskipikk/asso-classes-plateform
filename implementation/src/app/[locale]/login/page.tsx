import { Suspense } from "react";
import { setRequestLocale } from "next-intl/server";
import { LoginForm } from "@/components/auth/login-form";
import { DEMO_ACCOUNTS, isDemoMode } from "@/lib/demo";

// DEMO_MODE is read when the page is served, not when the site is built.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }> };

export default async function LoginPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // Reading the address (?expired=1) needs a Suspense boundary.
    <Suspense>
      <LoginForm demoAccounts={isDemoMode() ? DEMO_ACCOUNTS : undefined} />
    </Suspense>
  );
}
