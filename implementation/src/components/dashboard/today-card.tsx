"use client";

import { useTranslations } from "next-intl";
import { CalendarCheck } from "lucide-react";
import { Link } from "@/i18n/routing";
import { useCourseName } from "@/components/dashboard/course-name";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export type TodayFigures = {
  sessions: number;
  cancelled: number;
  present: number;
  absent: number;
  teachersLate: number;
  notTaken: Array<{ id: string; className: string | null; startTime: string; teacher: string }>;
};

/** The office's view of the day (054): attendance, late teachers, registers to take. */
export function TodayCard({ today }: { today: TodayFigures }) {
  const t = useTranslations("dashboard");
  const courseName = useCourseName();

  return (
    <Card role="region" aria-label={t("today")}>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2">
          <CalendarCheck className="h-5 w-5 text-primary" aria-hidden />
          {t("today")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {today.sessions === 0 ? (
          <p className="text-sm text-muted-foreground">
            {today.cancelled > 0 ? t("allCancelledToday", { count: today.cancelled }) : t("noCourseToday")}
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  ["todaySessions", today.sessions],
                  ["todayPresent", today.present],
                  ["todayAbsent", today.absent],
                  ["teachersLate", today.teachersLate],
                ] as const
              ).map(([key, value]) => (
                <div key={key} className="rounded-lg border p-3">
                  <dt className="text-xs text-muted-foreground">{t(key)}</dt>
                  <dd className="text-2xl font-bold" data-testid={`today-${key}`}>
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            {today.notTaken.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("allTaken")}</p>
            ) : (
              <div>
                <p className="mb-2 text-sm font-medium">{t("toTake", { count: today.notTaken.length })}</p>
                <ul className="space-y-1">
                  {today.notTaken.map((s) => (
                    <li key={s.id}>
                      <Link
                        href={`/dashboard/sessions/${s.id}`}
                        className="block rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900 hover:underline"
                      >
                        {s.startTime} · {courseName({ class: s.className ? { name: s.className } : null })} ·{" "}
                        {s.teacher}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
