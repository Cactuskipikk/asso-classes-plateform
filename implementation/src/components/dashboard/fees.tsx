"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, Loader2, Mail, Pencil, Phone } from "lucide-react";
import { useDates } from "@/components/dashboard/use-dates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiFetch, formatPerson } from "@/lib/dashboard-helpers";

export type FeeRhythm = "MONTHLY" | "QUARTERLY" | "YEARLY";
export type FeeStatus = "free" | "unset" | "upToDate" | "due" | "late";

export type StudentFeeRow = {
  studentId: string;
  firstName: string;
  lastName: string;
  className: string | null;
  tariff: "NORMAL" | "REDUCED" | "FREE";
  reducedAmount: number | null;
  startDate: string;
  perPeriod: number | null;
  paid: number;
  amountDue: number;
  monthsLate: number;
  status: FeeStatus;
  parent: { firstName: string; lastName: string; phone: string | null; email: string } | null;
};

export type FeesData = {
  year: {
    id: string;
    closed: boolean;
    feeRhythm: FeeRhythm;
    feeAmount: number | null;
    feeMonths: number[];
    periods: Array<{ from: string; to: string }>;
  } | null;
  students: StudentFeeRow[];
  late: StudentFeeRow[];
};

/** School-year order, September first. */
const MONTHS = [9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8];
const euros = (amount: number) => `${amount.toFixed(2)} €`;

export function FeeStatusBadge({ status }: { status: FeeStatus | null | undefined }) {
  const t = useTranslations("payments.status");
  if (!status) return <span className="text-muted-foreground">—</span>;
  const style: Record<FeeStatus, string> = {
    upToDate: "bg-emerald-100 text-emerald-800",
    due: "bg-amber-100 text-amber-800",
    late: "bg-red-100 text-red-800",
    free: "bg-blue-100 text-blue-800",
    unset: "bg-muted text-muted-foreground",
  };
  return <Badge className={style[status]}>{t(status)}</Badge>;
}

/** How the year's fees are paid: rhythm, normal amount, months due (022). */
export function FeeSettingsCard({ fees, onSaved }: { fees: FeesData; onSaved: () => void }) {
  const t = useTranslations("payments");
  const tCommon = useTranslations("common");
  const dates = useDates();
  const year = fees.year!;
  const [rhythm, setRhythm] = useState<FeeRhythm>(year.feeRhythm);
  const [amount, setAmount] = useState(year.feeAmount?.toString() ?? "");
  const [months, setMonths] = useState<number[]>(year.feeMonths);
  const [saving, setSaving] = useState(false);
  const readOnly = year.closed;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/school-years/${year.id}/fees`, {
        method: "PUT",
        body: JSON.stringify({
          feeRhythm: rhythm,
          feeAmount: amount === "" ? null : Number(amount),
          feeMonths: months,
        }),
      });
      onSaved();
    } catch {
      // Announced by apiFetch; the form keeps what was typed.
    } finally {
      setSaving(false);
    }
  }

  const toggle = (month: number) =>
    setMonths((current) =>
      current.includes(month) ? current.filter((m) => m !== month) : [...current, month]
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("feeSettings")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="space-y-4">
          <fieldset disabled={readOnly} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="fee-rhythm">{t("rhythm")}</Label>
                <Select value={rhythm} onValueChange={(v) => setRhythm(v as FeeRhythm)}>
                  <SelectTrigger id="fee-rhythm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["MONTHLY", "QUARTERLY", "YEARLY"] as const).map((r) => (
                      <SelectItem key={r} value={r}>
                        {t(`rhythms.${r}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="fee-amount">{t(`perPeriod.${rhythm}`)}</Label>
                <Input
                  id="fee-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">{t("monthsDue")}</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label={t("monthsDue")}>
                {MONTHS.map((m) => (
                  <Button
                    key={m}
                    type="button"
                    size="sm"
                    variant={months.includes(m) ? "default" : "outline"}
                    aria-pressed={months.includes(m)}
                    onClick={() => toggle(m)}
                  >
                    {dates.monthName(m)}
                  </Button>
                ))}
              </div>
            </div>
          </fieldset>
          <p className="text-sm text-muted-foreground">
            {t("periods")} :{" "}
            {year.periods
              .map((p) => (p.from === p.to ? dates.month(p.from) : `${dates.month(p.from)} – ${dates.month(p.to)}`))
              .join(" · ") || "—"}
          </p>
          {year.feeAmount === null && (
            <p className="text-sm text-amber-700">{t("feeNotSet")}</p>
          )}
          {readOnly ? (
            <p className="text-sm text-muted-foreground">{t("yearReadOnly")}</p>
          ) : (
            <Button type="submit" disabled={saving || months.length === 0}>
              {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {tCommon("save")}
            </Button>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

/** Each student's rate, what is paid and what is still owed (022). */
export function StudentFeesCard({ fees, onSaved }: { fees: FeesData; onSaved: () => void }) {
  const t = useTranslations("payments");
  const tStudents = useTranslations("students");
  const tCommon = useTranslations("common");
  const [editing, setEditing] = useState<StudentFeeRow | null>(null);
  const readOnly = fees.year?.closed ?? true;

  const tariffLabel = (row: StudentFeeRow) =>
    row.tariff === "REDUCED"
      ? `${t("reduced")} (${euros(row.reducedAmount ?? 0)})`
      : t(row.tariff === "FREE" ? "free" : "normal");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("situation")}</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{tStudents("name")}</TableHead>
              <TableHead>{t("tariff")}</TableHead>
              <TableHead>{t("paid")}</TableHead>
              <TableHead>{t("amountDue")}</TableHead>
              <TableHead>{tCommon("status")}</TableHead>
              <TableHead className="w-12">
                <span className="sr-only">{tCommon("actions")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {fees.students.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  {tCommon("noResults")}
                </TableCell>
              </TableRow>
            ) : (
              fees.students.map((row) => {
                const name = formatPerson(row.firstName, row.lastName);
                return (
                  <TableRow key={row.studentId}>
                    <TableCell>
                      <div className="font-medium">{name}</div>
                      {row.className && (
                        <div className="text-xs text-muted-foreground">{row.className}</div>
                      )}
                    </TableCell>
                    <TableCell>{tariffLabel(row)}</TableCell>
                    <TableCell>{euros(row.paid)}</TableCell>
                    <TableCell>{row.amountDue > 0 ? euros(row.amountDue) : "—"}</TableCell>
                    <TableCell>
                      <FeeStatusBadge status={row.status} />
                    </TableCell>
                    <TableCell>
                      {!readOnly && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={t("editFee", { name })}
                          onClick={() => setEditing(row)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </CardContent>
      {editing && fees.year && (
        <StudentFeeDialog
          row={editing}
          schoolYearId={fees.year.id}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onSaved();
          }}
        />
      )}
    </Card>
  );
}

function StudentFeeDialog({
  row,
  schoolYearId,
  onClose,
  onSaved,
}: {
  row: StudentFeeRow;
  schoolYearId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("payments");
  const tCommon = useTranslations("common");
  const [tariff, setTariff] = useState(row.tariff);
  const [reduced, setReduced] = useState(row.reducedAmount?.toString() ?? "");
  const [startDate, setStartDate] = useState(row.startDate);
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/students/${row.studentId}/fee`, {
        method: "PUT",
        body: JSON.stringify({
          schoolYearId,
          tariff,
          reducedAmount: tariff === "REDUCED" ? Number(reduced) : null,
          startDate: startDate || null,
        }),
      });
      onSaved();
    } catch {
      // Announced by apiFetch.
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("editFee", { name: formatPerson(row.firstName, row.lastName) })}</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="fee-tariff">{t("tariff")}</Label>
            <Select value={tariff} onValueChange={(v) => setTariff(v as StudentFeeRow["tariff"])}>
              <SelectTrigger id="fee-tariff">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NORMAL">{t("normal")}</SelectItem>
                <SelectItem value="REDUCED">{t("reduced")}</SelectItem>
                <SelectItem value="FREE">{t("free")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {tariff === "REDUCED" && (
            <div className="space-y-2">
              <Label htmlFor="fee-reduced">{t("reducedAmount")}</Label>
              <Input
                id="fee-reduced"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={reduced}
                onChange={(e) => setReduced(e.target.value)}
              />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="fee-start">{t("owedFrom")}</Label>
            <Input
              id="fee-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t("owedFromHint")}</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The reminder list: late by 2 months due or more, with the parents' contact (§4.8). */
export function ReminderList({ late }: { late: StudentFeeRow[] }) {
  const t = useTranslations("payments");
  const tCommon = useTranslations("common");
  return (
    <Card className="border-amber-200" id="relance">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-amber-700">
          <AlertTriangle className="h-5 w-5" />
          {t("twoMonthsUnpaid")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {late.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tCommon("noResults")}</p>
        ) : (
          late.map((row) => (
            <div key={row.studentId} className="rounded-lg bg-amber-50 p-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-medium">{formatPerson(row.firstName, row.lastName)}</span>
                <span>
                  {t("owes", { amount: row.amountDue.toFixed(2) })} ·{" "}
                  {t("monthsLate", { count: row.monthsLate })}
                </span>
              </div>
              {row.parent ? (
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                  <span>{formatPerson(row.parent.firstName, row.parent.lastName)}</span>
                  {row.parent.phone && (
                    <a href={`tel:${row.parent.phone}`} className="flex items-center gap-1 hover:underline">
                      <Phone className="h-3 w-3" />
                      <span dir="ltr">{row.parent.phone}</span>
                    </a>
                  )}
                  <a href={`mailto:${row.parent.email}`} className="flex items-center gap-1 hover:underline">
                    <Mail className="h-3 w-3" />
                    {row.parent.email}
                  </a>
                </div>
              ) : (
                <p className="mt-1 text-muted-foreground">{t("noParent")}</p>
              )}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
