"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Archive, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiFetch } from "@/lib/dashboard-helpers";

export type Year = {
  id: string;
  name: string;
  startDate: string;
  active: boolean;
  closedAt: string | null;
};

type Summary = {
  classes: number;
  courses: number;
  students: number;
  sessionsHeld: number;
  attendances: number;
  payments: number;
  futureSessions: number;
};

/** Closes the active year and opens the next one, after a summary. */
export function CloseYearDialog({
  year,
  years,
  onClosed,
}: {
  year: Year;
  years: Year[];
  onClosed: () => void;
}) {
  const t = useTranslations("schoolYear");
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const candidates = years.filter(
    (y) => !y.closedAt && y.id !== year.id && y.startDate > year.startDate
  );
  const [nextYearId, setNextYearId] = useState("");
  const [copyPlanning, setCopyPlanning] = useState(true);
  const [keepStudents, setKeepStudents] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNextYearId((id) => id || candidates[0]?.id || "");
    apiFetch<Summary>(`/api/school-years/${year.id}/close`).then(setSummary);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, year.id]);

  async function close() {
    setBusy(true);
    try {
      await apiFetch(`/api/school-years/${year.id}/close`, {
        method: "POST",
        body: JSON.stringify({
          nextYearId,
          copyPlanning,
          keepStudents: copyPlanning && keepStudents,
        }),
      });
      setOpen(false);
      onClosed();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Archive className="me-2 h-4 w-4" />
        {t("close")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("closeTitle", { name: year.name })}</DialogTitle>
            <DialogDescription>
              {t("closeHint")} {t("closeRetention")}
            </DialogDescription>
          </DialogHeader>

          {summary && (
            <ul className="list-disc space-y-1 ps-5 text-sm" aria-label={t("summary")}>
              <li>{t("summaryKept", summary)}</li>
              <li>{t("summaryCounters")}</li>
              {summary.futureSessions > 0 && (
                <li>{t("summaryRemoved", { count: summary.futureSessions })}</li>
              )}
            </ul>
          )}

          {candidates.length === 0 ? (
            <p role="alert" className="text-sm text-amber-700">
              {t("needNextYear")}
            </p>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="next-year">{t("nextYear")}</Label>
                <Select value={nextYearId} onValueChange={setNextYearId}>
                  <SelectTrigger id="next-year">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {candidates.map((y) => (
                      <SelectItem key={y.id} value={y.id}>
                        {y.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-start gap-2">
                <Checkbox
                  id="copy-planning"
                  checked={copyPlanning}
                  onCheckedChange={(v) => setCopyPlanning(v === true)}
                />
                <Label htmlFor="copy-planning" className="font-normal">
                  {t("copyPlanning")}
                </Label>
              </div>
              <div className="flex items-start gap-2">
                <Checkbox
                  id="keep-students"
                  disabled={!copyPlanning}
                  checked={copyPlanning && keepStudents}
                  onCheckedChange={(v) => setKeepStudents(v === true)}
                />
                <Label htmlFor="keep-students" className="font-normal">
                  {t("keepStudents")}
                </Label>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={!nextYearId || busy}
              onClick={close}
            >
              {busy && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {t("confirmClose")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
