"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CENTER_TIME_ZONE } from "@/lib/center-time";
import { quietFetch } from "@/lib/dashboard-helpers";
import { intlLocale } from "@/components/dashboard/use-dates";

type JobState = {
  job: string;
  lastDay: string | null;
  status: "RUNNING" | "OK" | "ERROR" | null;
  error: string | null;
  lastSuccess: string | null;
};

/** Beyond this, the daily tasks are no longer being run. */
const QUIET_HOURS = 48;

/** The daily tasks and their last run, so the office notices when they stop. */
export function JobsCard() {
  const t = useTranslations("jobs");
  const tSession = useTranslations("session");
  const locale = useLocale();
  const [jobs, setJobs] = useState<JobState[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    quietFetch<JobState[]>("/api/jobs")
      .then(setJobs)
      .catch(() => setFailed(true));
  }, []);

  const quiet =
    jobs !== null &&
    jobs.every(
      (j) => !j.lastSuccess || Date.now() - Date.parse(j.lastSuccess) > QUIET_HOURS * 3600000
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("hint")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {failed && (
          <p role="alert" className="text-sm text-destructive">
            {tSession("loadError")}
          </p>
        )}
        {quiet && (
          <p role="note" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            {t("notRunning")}
          </p>
        )}
        {jobs && (
          <ul className="divide-y text-sm">
            {jobs.map((j) => (
              <li key={j.job} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                <span className="font-medium">{t(`names.${j.job}`)}</span>
                <span
                  className={
                    j.status === "ERROR" ? "text-destructive" : "text-muted-foreground"
                  }
                >
                  {j.lastSuccess
                    ? t("lastSuccess", {
                        date: new Date(j.lastSuccess).toLocaleString(
                          intlLocale(locale),
                          { dateStyle: "medium", timeStyle: "short", timeZone: CENTER_TIME_ZONE }
                        ),
                      })
                    : t("never")}
                  {j.status === "ERROR" && ` · ${t("failed")}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
