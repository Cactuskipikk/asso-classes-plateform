"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiFetch, formatPerson } from "@/lib/dashboard-helpers";
import { intlLocale } from "@/components/dashboard/use-dates";

type Person = { id: string; firstName: string; lastName: string; role: string };
type Change = {
  id: string;
  granted: boolean;
  createdAt: string;
  user: Person;
  changedBy: Person | null;
};
type Data = { admins: Person[]; candidates: Person[]; history: Change[] };

const name = (p: Person) => formatPerson(p.firstName, p.lastName);

/** Who administers the platform; rights given to a teacher or a parent (041). */
export function AdminsCard() {
  const t = useTranslations("admins");
  const tCommon = useTranslations("common");
  const tRoles = useTranslations("roles");
  const locale = useLocale();
  const [data, setData] = useState<Data | null>(null);
  const [candidate, setCandidate] = useState("");
  const [pending, setPending] = useState<{ person: Person; granted: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setData(await apiFetch<Data>("/api/admins"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    try {
      await apiFetch(`/api/users/${pending.person.id}/admin-rights`, {
        method: "PUT",
        body: JSON.stringify({ granted: pending.granted, confirm: true }),
      });
      setPending(null);
      setCandidate("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (!data) return null;
  const day = (date: string) =>
    new Date(date).toLocaleDateString(intlLocale(locale), { dateStyle: "long" });
  const chosen = data.candidates.find((c) => c.id === candidate);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />
          {t("title")}
        </CardTitle>
        <CardDescription>{t("hint")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="space-y-2">
          {data.admins.map((admin) => (
            <li
              key={admin.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
            >
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{name(admin)}</span>
                <Badge variant="secondary">
                  {admin.role === "ADMIN"
                    ? tRoles("ADMIN")
                    : t("alsoAdmin", { role: tRoles(admin.role as "TEACHER" | "PARENT") })}
                </Badge>
              </span>
              {admin.role !== "ADMIN" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPending({ person: admin, granted: false })}
                >
                  {t("revoke")}
                </Button>
              )}
            </li>
          ))}
        </ul>

        {data.candidates.length > 0 && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1">
              <Label htmlFor="admin-candidate">{t("grantTo")}</Label>
              <Select value={candidate} onValueChange={setCandidate}>
                <SelectTrigger id="admin-candidate">
                  <SelectValue placeholder={t("choose")} />
                </SelectTrigger>
                <SelectContent>
                  {data.candidates.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {name(c)} ({tRoles(c.role as "TEACHER" | "PARENT")})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              disabled={!chosen}
              onClick={() => chosen && setPending({ person: chosen, granted: true })}
            >
              {t("grant")}
            </Button>
          </div>
        )}

        {data.history.length > 0 && (
          <div className="space-y-1">
            <h4 className="text-sm font-medium">{t("history")}</h4>
            <ul className="space-y-1 text-sm text-muted-foreground">
              {data.history.map((change) => (
                <li key={change.id}>
                  {t(change.granted ? "granted" : "revoked", {
                    user: name(change.user),
                    by: change.changedBy ? name(change.changedBy) : "—",
                    date: day(change.createdAt),
                  })}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>

      <Dialog open={!!pending} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pending &&
                t(pending.granted ? "confirmGrant" : "confirmRevoke", { name: name(pending.person) })}
            </DialogTitle>
            <DialogDescription>
              {pending && t(pending.granted ? "confirmGrantHint" : "confirmRevokeHint")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPending(null)}>
              {tCommon("cancel")}
            </Button>
            <Button
              variant={pending?.granted ? "default" : "destructive"}
              disabled={busy}
              onClick={confirm}
            >
              {busy && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {pending && t(pending.granted ? "grant" : "revoke")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
