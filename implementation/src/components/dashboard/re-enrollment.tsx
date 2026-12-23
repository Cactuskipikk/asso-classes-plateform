"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Loader2, RefreshCw, X } from "lucide-react";
import { Link } from "@/i18n/routing";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiFetch, formatPerson } from "@/lib/dashboard-helpers";

type Status = "PENDING" | "CONFIRMED" | "APPROVED" | "DECLINED" | "NO_ANSWER";
type Request = {
  id: string;
  status: Status;
  student: {
    id: string;
    firstName: string;
    lastName: string;
    class: { id: string; name: string; schoolYearId: string } | null;
    parent?: { firstName: string; lastName: string; phone: string | null } | null;
  };
};
type Data = {
  year: { id: string; name: string } | null;
  requests: Request[];
  summary: Record<Status, number> | null;
};

const STATUSES: Status[] = ["CONFIRMED", "APPROVED", "PENDING", "DECLINED", "NO_ANSWER"];
const name = (r: Request) => formatPerson(r.student.firstName, r.student.lastName);

function useReEnrollment() {
  const [data, setData] = useState<Data | null>(null);
  const load = useCallback(async () => {
    setData(await apiFetch<Data>("/api/re-enrollments"));
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  return { data, load };
}

/** The office's view of the campaign of the active year (026). */
export function ReEnrollmentOffice() {
  const t = useTranslations("reEnrollment");
  const { data, load } = useReEnrollment();
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"open" | "close" | null>(null);

  useEffect(() => {
    apiFetch<Array<{ id: string; name: string }>>("/api/classes").then(setClasses);
  }, []);

  if (!data?.year) return null;
  const year = data.year;
  const toPlace = data.requests.filter((r) => r.status === "CONFIRMED");
  const others = data.requests.filter((r) => r.status !== "CONFIRMED");
  const classFor = (r: Request) =>
    chosen[r.id] ?? (r.student.class?.schoolYearId === year.id ? r.student.class.id : "");

  async function place(r: Request) {
    setBusy(r.id);
    try {
      await apiFetch(`/api/re-enrollments/${r.id}`, {
        method: "PUT",
        body: JSON.stringify({ classId: classFor(r) }),
      });
      await load();
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card role="region" aria-label={t("title", { year: year.name })}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <RefreshCw className="h-5 w-5 text-primary" />
          {t("title", { year: year.name })}
        </CardTitle>
        <CardDescription>{t("officeHint")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {data.requests.length === 0 ? (
          <Button onClick={() => setConfirming("open")}>{t("open")}</Button>
        ) : (
          <>
            <div className="flex flex-wrap gap-2" aria-label={t("summary")}>
              {STATUSES.map((s) => (
                <Badge key={s} variant="secondary">
                  {t(`status.${s}`)} : {data.summary?.[s] ?? 0}
                </Badge>
              ))}
            </div>

            {toPlace.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-sm font-medium">{t("toPlace")}</h4>
                {toPlace.map((r) => (
                  <div
                    key={r.id}
                    role="group"
                    aria-label={name(r)}
                    className="flex flex-col gap-2 rounded-lg border p-3 text-sm sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{name(r)}</p>
                      {r.student.parent && (
                        <p className="text-muted-foreground">
                          {formatPerson(r.student.parent.firstName, r.student.parent.lastName)}
                          {r.student.parent.phone ? ` · ${r.student.parent.phone}` : ""}
                        </p>
                      )}
                    </div>
                    <Select
                      value={classFor(r)}
                      onValueChange={(v) => setChosen({ ...chosen, [r.id]: v })}
                    >
                      <SelectTrigger className="sm:w-48" aria-label={t("classFor", { name: name(r) })}>
                        <SelectValue placeholder={t("chooseClass")} />
                      </SelectTrigger>
                      <SelectContent>
                        {classes.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button size="sm" disabled={!classFor(r) || busy === r.id} onClick={() => place(r)}>
                      {busy === r.id && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                      {t("place")}
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {others.length > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer font-medium">{t("allAnswers")}</summary>
                <ul className="mt-2 space-y-1">
                  {others.map((r) => (
                    <li key={r.id} className="flex justify-between gap-2">
                      <span>{name(r)}</span>
                      <span className="text-muted-foreground">
                        {t(`status.${r.status}`)}
                        {r.status === "APPROVED" && r.student.class ? ` · ${r.student.class.name}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirming("open")}>
                {t("addNew")}
              </Button>
              {(data.summary?.PENDING ?? 0) > 0 && (
                <Button variant="outline" size="sm" onClick={() => setConfirming("close")}>
                  {t("close")}
                </Button>
              )}
            </div>
          </>
        )}
      </CardContent>

      <ConfirmDialog
        open={confirming !== null}
        destructive={confirming === "close"}
        title={confirming === "close" ? t("closeConfirm") : t("openConfirm", { year: year.name })}
        description={
          confirming === "close"
            ? t("closeHint", { count: data.summary?.PENDING ?? 0 })
            : t("openHint")
        }
        confirmLabel={confirming === "close" ? t("close") : t("open")}
        onConfirm={async () => {
          await apiFetch(
            confirming === "close" ? "/api/re-enrollments/close" : "/api/re-enrollments",
            { method: "POST" }
          );
          await load();
        }}
        onClose={() => setConfirming(null)}
      />
    </Card>
  );
}

/** The parent answers for each child (026). */
export function ReEnrollmentFamily() {
  const t = useTranslations("reEnrollment");
  const { data, load } = useReEnrollment();
  const [busy, setBusy] = useState<string | null>(null);

  if (!data?.year || data.requests.length === 0) return null;

  async function reply(r: Request, confirm: boolean) {
    setBusy(r.id);
    try {
      await apiFetch(`/api/re-enrollments/${r.id}`, {
        method: "PUT",
        body: JSON.stringify({ confirm }),
      });
      await load();
    } finally {
      setBusy(null);
    }
  }

  const open = (r: Request) => ["PENDING", "NO_ANSWER"].includes(r.status);
  const waiting = data.requests.some(open);

  return (
    <Card
      role="region"
      aria-label={t("title", { year: data.year.name })}
      className={waiting ? "border-primary/40 bg-primary/5" : undefined}
    >
      <CardHeader>
        <CardTitle className="text-base">{t("title", { year: data.year.name })}</CardTitle>
        <CardDescription>{t("familyHint")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {data.requests.map((r) => (
          <div key={r.id} role="group" aria-label={name(r)} className="space-y-2 rounded-lg border bg-background p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{name(r)}</span>
              <Badge variant="secondary">
                {r.status === "APPROVED" && r.student.class
                  ? t("placedIn", { className: r.student.class.name })
                  : t(`familyStatus.${r.status}`)}
              </Badge>
            </div>
            {r.status !== "APPROVED" && (
              <div className="flex flex-wrap items-center gap-2">
                {r.status !== "CONFIRMED" && (
                  <Button size="sm" disabled={busy === r.id} onClick={() => reply(r, true)}>
                    <Check className="me-1 h-4 w-4" />
                    {t("confirm")}
                  </Button>
                )}
                {r.status !== "DECLINED" && (
                  <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => reply(r, false)}>
                    <X className="me-1 h-4 w-4" />
                    {t("decline")}
                  </Button>
                )}
                <Link href={`/dashboard/children/${r.student.id}`} className="text-primary underline-offset-4 hover:underline">
                  {t("checkDetails")}
                </Link>
              </div>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
