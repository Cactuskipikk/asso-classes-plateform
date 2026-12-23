"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useDates } from "@/components/dashboard/use-dates";
import { apiFetch } from "@/lib/dashboard-helpers";

type Summary = {
  dueOn: string | null;
  students: number;
  parents: number;
  sessionTexts: number;
  meetingNotes: number;
  progressItems: number;
  appraisals: number;
};

/** For a closed year: when it will be anonymised, and a simulation (047). */
export function RetentionInfo({
  year,
}: {
  year: { id: string; closedAt: string; purgedAt?: string | null };
}) {
  const t = useTranslations("schoolYear");
  const dates = useDates();
  const [summary, setSummary] = useState<Summary | null>(null);

  if (year.purgedAt) {
    return <p className="text-xs text-muted-foreground">{t("purgedOn", { date: dates.long(year.purgedAt) })}</p>;
  }

  // Same day as the server: closure day + 3 years.
  const closed = new Date(year.closedAt);
  const due = new Date(closed);
  due.setUTCFullYear(closed.getUTCFullYear() + 3);

  return (
    <div className="space-y-1 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center gap-2">
        <span>{t("retentionDue", { date: dates.long(summary?.dueOn ? `${summary.dueOn}T12:00:00Z` : due) })}</span>
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto p-0 text-xs"
          onClick={async () => setSummary(await apiFetch<Summary>(`/api/school-years/${year.id}/retention`))}
        >
          {t("simulate")}
        </Button>
      </div>
      {summary && (
        <p role="status">
          {t("simulation", {
            students: summary.students,
            parents: summary.parents,
            sessions: summary.sessionTexts,
            meetings: summary.meetingNotes,
            progress: summary.progressItems,
            appraisals: summary.appraisals,
          })}
        </p>
      )}
    </div>
  );
}
