"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { apiFetch, formatPerson } from "@/lib/dashboard-helpers";
import { intlLocale } from "@/components/dashboard/use-dates";

type Pending = {
  id: string;
  requestedAt: string;
  dueAt: string;
  student: { firstName: string; lastName: string };
  requestedBy: { firstName: string; lastName: string } | null;
};

const WARNING_DAYS = 7;

export function daysLeft(dueAt: string) {
  return Math.ceil((new Date(dueAt).getTime() - Date.now()) / 86400000);
}

/** Erasure requests for the office, nearest deadline first. */
export function ErasureRequests() {
  const t = useTranslations("erasure");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [pending, setPending] = useState<Pending[]>([]);
  const [erasing, setErasing] = useState<Pending | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setPending((await apiFetch<{ pending: Pending[] }>("/api/erasure-requests")).pending);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function erase() {
    if (!erasing) return;
    setBusy(true);
    try {
      await apiFetch(`/api/erasure-requests/${erasing.id}`, {
        method: "POST",
        body: JSON.stringify({ confirm: true }),
      });
      setErasing(null);
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (pending.length === 0) return null;
  const day = (date: string) =>
    new Date(date).toLocaleDateString(intlLocale(locale), { dateStyle: "long" });

  return (
    <Card className="border-red-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-red-600" />
          {t("title")}
        </CardTitle>
        <CardDescription>{t("hint")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {pending.map((r) => {
          const left = daysLeft(r.dueAt);
          const name = formatPerson(r.student.firstName, r.student.lastName);
          return (
            <div
              key={r.id}
              role="group"
              aria-label={name}
              className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="text-sm">
                <p className="font-medium">{name}</p>
                <p className="text-muted-foreground">
                  {t("requestedBy", {
                    parent: r.requestedBy
                      ? formatPerson(r.requestedBy.firstName, r.requestedBy.lastName)
                      : "—",
                    date: day(r.requestedAt),
                  })}
                </p>
                <Badge
                  variant={left <= WARNING_DAYS ? "destructive" : "outline"}
                  className="mt-1"
                >
                  {left < 0 ? t("overdue", { date: day(r.dueAt) }) : t("dueOn", { date: day(r.dueAt), count: left })}
                </Badge>
              </div>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  setConfirmed(false);
                  setErasing(r);
                }}
              >
                {t("erase")}
              </Button>
            </div>
          );
        })}
      </CardContent>

      <Dialog open={!!erasing} onOpenChange={(open) => !open && setErasing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {erasing && t("confirmTitle", { name: formatPerson(erasing.student.firstName, erasing.student.lastName) })}
            </DialogTitle>
            <DialogDescription>{t("confirmHint")}</DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2">
            <Checkbox
              id="erase-confirm"
              checked={confirmed}
              onCheckedChange={(v) => setConfirmed(v === true)}
            />
            <Label htmlFor="erase-confirm" className="font-normal">
              {t("confirmCheck")}
            </Label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setErasing(null)}>
              {tCommon("cancel")}
            </Button>
            <Button variant="destructive" disabled={!confirmed || busy} onClick={erase}>
              {busy && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {t("confirmErase")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/** For a parent, on the child's page: ask for erasure, or see where it stands. */
export function ErasureRequestButton({ studentId }: { studentId: string }) {
  const t = useTranslations("erasure");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [request, setRequest] = useState<{ requestedAt: string; dueAt: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch<{ requestedAt: string; dueAt: string } | null>(
      `/api/students/${studentId}/erasure`
    ).then(setRequest);
  }, [studentId]);

  async function send() {
    setBusy(true);
    try {
      setRequest(
        await apiFetch(`/api/students/${studentId}/erasure`, { method: "POST", body: "{}" })
      );
      setAsking(false);
    } finally {
      setBusy(false);
    }
  }

  const day = (date: string) =>
    new Date(date).toLocaleDateString(intlLocale(locale), { dateStyle: "long" });

  if (request) {
    return (
      <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        {t("requested", { date: day(request.requestedAt), due: day(request.dueAt) })}
      </p>
    );
  }

  return (
    <>
      <Button variant="link" className="h-auto p-0 text-destructive" onClick={() => setAsking(true)}>
        {t("ask")}
      </Button>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("askTitle")}</DialogTitle>
            <DialogDescription>{t("askHint")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAsking(false)}>
              {tCommon("cancel")}
            </Button>
            <Button variant="destructive" disabled={busy} onClick={send}>
              {busy && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {t("confirmAsk")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
