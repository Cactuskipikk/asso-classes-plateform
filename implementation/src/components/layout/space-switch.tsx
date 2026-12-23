"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeftRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DashboardUser } from "@/components/layout/sidebar";

/**
 * For a teacher or a parent with administration rights: moves between their
 * own space and the admin space. The server checks the rights again.
 */
export function SpaceSwitch({ user }: { user: DashboardUser }) {
  const t = useTranslations("admins");
  const locale = useLocale();
  const { update } = useSession();
  const [busy, setBusy] = useState(false);

  if (!user.canAdmin || user.baseRole === "ADMIN") return null;
  const inAdminSpace = user.role === "ADMIN";

  async function toggle() {
    setBusy(true);
    try {
      await update({ space: inAdminSpace ? "OWN" : "ADMIN" });
      // A full reload: every screen and menu follows the new space.
      window.location.assign(`/${locale}/dashboard`);
    } catch {
      setBusy(false);
    }
  }

  return (
    <Button variant="outline" size="sm" className="w-full" disabled={busy} onClick={toggle}>
      {busy ? (
        <Loader2 className="me-2 h-4 w-4 animate-spin" />
      ) : (
        <ArrowLeftRight className="me-2 h-4 w-4" />
      )}
      {inAdminSpace ? t("switchToOwn") : t("switchToAdmin")}
    </Button>
  );
}
