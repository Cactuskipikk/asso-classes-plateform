"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { format } from "date-fns";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import {
  FeeSettingsCard,
  ReminderList,
  StudentFeesCard,
  type FeesData,
} from "@/components/dashboard/fees";
import { PageHeader } from "@/components/dashboard/page-header";
import { YearPicker, yearQuery } from "@/components/dashboard/year-picker";
import { PageLoading } from "@/components/dashboard/page-loading";
import { StatCard } from "@/components/dashboard/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import {
  apiFetch,
  quietFetch,
  formatPerson,
} from "@/lib/dashboard-helpers";
import { CreditCard, Gift, Wallet } from "lucide-react";
import { useDates } from "@/components/dashboard/use-dates";

type Payment = {
  id: string;
  amount: number;
  type: string;
  date: string;
  notes: string | null;
  student: { id: string; firstName: string; lastName: string };
};


export default function PaymentsPage() {
  const dates = useDates();
  const t = useTranslations("payments");
  const tSession = useTranslations("session");
  const tCommon = useTranslations("common");
  const tStudents = useTranslations("students");

  const [payments, setPayments] = useState<Payment[]>([]);
  const [fees, setFees] = useState<FeesData>({ year: null, students: [], late: [] });
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const newPayment = () => ({
    studentId: "",
    amount: "",
    date: format(new Date(), "yyyy-MM-dd"),
    notes: "",
  });
  const [form, setForm] = useState(newPayment);
  /** The payment being corrected, or null when recording a new one. */
  const [editing, setEditing] = useState<Payment | null>(null);
  const [removing, setRemoving] = useState<Payment | null>(null);

  const [yearId, setYearId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams(yearQuery(yearId));
      if (typeFilter !== "all") params.set("type", typeFilter);
      const [paymentsData, feesData] = await Promise.all([
        apiFetch<Payment[]>(`/api/payments?${params}`),
        apiFetch<FeesData>(`/api/fees?${yearQuery(yearId)}`),
      ]);
      setPayments(paymentsData);
      setFees(feesData);
    } finally {
      setLoading(false);
    }
  }, [typeFilter, yearId]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    return payments.filter((p) => {
      const d = new Date(p.date);
      if (startDate && d < new Date(startDate)) return false;
      if (endDate && d > new Date(endDate)) return false;
      return true;
    });
  }, [payments, startDate, endDate]);

  const summary = useMemo(
    () => ({
      collected: filtered.reduce((s, p) => s + p.amount, 0),
      // One calculation for the whole app (022): the same list as the dashboard.
      lateCount: fees.late.length,
      freeCount: fees.students.filter((s) => s.tariff === "FREE").length,
    }),
    [filtered, fees]
  );
  const chosen = fees.students.find((s) => s.studentId === form.studentId);
  /** Correcting keeps the payment's rate; a new one takes the student's. */
  const freeRate = editing ? editing.type === "FREE" : chosen?.tariff === "FREE";

  function openForm(payment: Payment | null) {
    setEditing(payment);
    setSaveFailed(false);
    setForm(
      payment
        ? {
            studentId: payment.student.id,
            amount: payment.amount.toString(),
            date: payment.date.slice(0, 10),
            notes: payment.notes ?? "",
          }
        : newPayment()
    );
    setDialogOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveFailed(false);
    try {
      await quietFetch(editing ? `/api/payments/${editing.id}` : "/api/payments", {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify({
          studentId: form.studentId,
          amount: freeRate ? 0 : parseFloat(form.amount),
          type: editing?.type,
          date: form.date,
          notes: editing ? form.notes : form.notes || undefined,
        }),
      });
      setDialogOpen(false);
      await load();
    } catch {
      // The form keeps what was typed.
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  }

  function typeLabel(type: string) {
    if (type === "REDUCED") return t("reduced");
    if (type === "FREE") return t("free");
    return t("normal");
  }

  if (loading) return <PageLoading />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        actions={
          <Button onClick={() => openForm(null)}>
            <Plus className="me-2 h-4 w-4" />
            {t("addPayment")}
          </Button>
        }
      />

      <YearPicker value={yearId} onChange={setYearId} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title={t("totalCollected")}
          value={`${summary.collected.toFixed(0)} €`}
          icon={Wallet}
          borderColor="border-s-emerald-500"
          iconBg="bg-emerald-100 text-emerald-600"
        />
        <StatCard
          title={t("outstanding")}
          value={summary.lateCount}
          icon={CreditCard}
          borderColor="border-s-amber-500"
          iconBg="bg-amber-100 text-amber-600"
        />
        <StatCard
          title={t("freeStudents")}
          value={summary.freeCount}
          icon={Gift}
          borderColor="border-s-blue-500"
          iconBg="bg-blue-100 text-blue-600"
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="sm:w-[180px]">
            <SelectValue placeholder={t("type")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{tCommon("total")}</SelectItem>
            <SelectItem value="NORMAL">{t("normal")}</SelectItem>
            <SelectItem value="REDUCED">{t("reduced")}</SelectItem>
            <SelectItem value="FREE">{t("free")}</SelectItem>
          </SelectContent>
        </Select>
        <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{tStudents("name")}</TableHead>
              <TableHead>{t("amount")}</TableHead>
              <TableHead>{t("type")}</TableHead>
              <TableHead>{t("date")}</TableHead>
              <TableHead>{t("notes")}</TableHead>
              <TableHead className="w-24">
                <span className="sr-only">{tCommon("actions")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  {tCommon("noResults")}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    {formatPerson(p.student.firstName, p.student.lastName)}
                  </TableCell>
                  <TableCell>{p.amount.toFixed(2)} €</TableCell>
                  <TableCell>
                    <Badge variant="outline">{typeLabel(p.type)}</Badge>
                  </TableCell>
                  <TableCell>{dates.day(p.date)}</TableCell>
                  <TableCell className="max-w-[200px] truncate">
                    {p.notes || "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      aria-label={t("editPayment", {
                        name: formatPerson(p.student.firstName, p.student.lastName),
                      })}
                      onClick={() => openForm(p)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive"
                      aria-label={t("deletePayment", {
                        name: formatPerson(p.student.firstName, p.student.lastName),
                      })}
                      onClick={() => setRemoving(p)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <ReminderList late={fees.late} />

      {fees.year && (
        <>
          <FeeSettingsCard key={fees.year.id} fees={fees} onSaved={load} />
          <StudentFeesCard fees={fees} onSaved={load} />
        </>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing
                ? t("editPayment", {
                    name: formatPerson(editing.student.firstName, editing.student.lastName),
                  })
                : t("addPayment")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label>{tStudents("name")}</Label>
              <Select
                value={form.studentId}
                onValueChange={(v) => {
                  const fee = fees.students.find((row) => row.studentId === v);
                  // The amount expected for one period, when not typed yet.
                  setForm({
                    ...form,
                    studentId: v,
                    amount: form.amount || (fee?.perPeriod ? fee.perPeriod.toString() : ""),
                  });
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {editing && !chosen && (
                    <SelectItem value={editing.student.id}>
                      {formatPerson(editing.student.firstName, editing.student.lastName)}
                    </SelectItem>
                  )}
                  {fees.students.map((s) => (
                    <SelectItem key={s.studentId} value={s.studentId}>
                      {formatPerson(s.firstName, s.lastName)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {freeRate ? (
              <p className="text-sm text-muted-foreground">{t("freeNoAmount")}</p>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="payment-amount">{t("amount")}</Label>
                <Input
                  id="payment-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
                {!editing && chosen?.perPeriod ? (
                  <p className="text-xs text-muted-foreground">
                    {t("suggested", { amount: chosen.perPeriod.toFixed(2) })}
                  </p>
                ) : null}
              </div>
            )}
            <div className="space-y-2">
              <Label>{t("date")}</Label>
              <Input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("notes")}</Label>
              <Textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
            {saveFailed && (
              <p role="alert" className="text-sm text-destructive">
                {tSession("saveError")}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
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

      <ConfirmDialog
        open={!!removing}
        title={
          removing
            ? t("deletePayment", {
                name: formatPerson(removing.student.firstName, removing.student.lastName),
              })
            : ""
        }
        description={
          removing
            ? t("deletePaymentHint", {
                amount: removing.amount.toFixed(2),
                date: dates.day(removing.date),
              })
            : undefined
        }
        confirmLabel={tCommon("delete")}
        onConfirm={async () => {
          await apiFetch(`/api/payments/${removing!.id}`, { method: "DELETE" });
          await load();
        }}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
