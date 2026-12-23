"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CENTER_TIME_ZONE, centerDateKey } from "@/lib/center-time";
import { quietFetch } from "@/lib/dashboard-helpers";
import { type Appraisal, CurrentLevel } from "@/components/dashboard/student-appraisal";
import { intlLocale } from "@/components/dashboard/use-dates";

export type FollowUpSession = {
  id: string;
  date: string;
  content: string | null;
  homework: string | null;
  /** Filled in with "Collective course" when the API sends none. */
  className: string;
  discipline: string | null;
};

export type FollowUp = {
  week: { monday: string; sunday: string; sessions: FollowUpSession[] };
  recent: FollowUpSession[];
  homework: Array<FollowUpSession & { dueOn: string | null }>;
  /** The last general appraisal (020). */
  appraisal: Appraisal | null;
};

export function useFollowUp(studentId: string | undefined) {
  const [data, setData] = useState<FollowUp | null>(null);
  const [failed, setFailed] = useState(false);
  const collective = useTranslations("courses")("collectiveName");
  useEffect(() => {
    if (!studentId) return;
    const named = <T extends { className: string | null }>(s: T) => ({
      ...s,
      className: s.className ?? collective,
    });
    quietFetch<FollowUp>(`/api/students/${studentId}/follow-up`)
      .then((d) =>
        setData({
          week: { ...d.week, sessions: d.week.sessions.map(named) },
          recent: d.recent.map(named),
          homework: d.homework.map(named),
          appraisal: d.appraisal,
        })
      )
      .catch(() => setFailed(true));
  }, [studentId, collective]);
  return { data, failed };
}

export function useDayFormat() {
  const locale = useLocale();
  return (date: string, long = false) =>
    new Date(date).toLocaleDateString(intlLocale(locale), {
      weekday: long ? "long" : "short",
      day: "numeric",
      month: long ? "long" : "short",
      timeZone: CENTER_TIME_ZONE,
    });
}

/** The current level, "learned this week" and "homework to do" for one child. */
export function ChildFollowUp({ studentId }: { studentId: string }) {
  const t = useTranslations("parent");
  const tCommon = useTranslations("common");
  const tSession = useTranslations("session");
  const day = useDayFormat();
  const { data, failed } = useFollowUp(studentId);

  if (failed) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {tSession("loadError")}
      </p>
    );
  }
  if (!data) return null;

  const today = centerDateKey(new Date());
  const learned = data.week.sessions.filter(
    (s) => s.content && centerDateKey(new Date(s.date)) <= today
  );

  return (
    <div className="space-y-4">
      <CurrentLevel appraisal={data.appraisal} />
      <section>
        <h4 className="mb-2 text-sm font-semibold">{t("thisWeekLearned")}</h4>
        {learned.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("nothingYet")}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {learned.map((s) => (
              <li key={s.id}>
                <span className="font-medium">
                  {day(s.date)} · {s.className}
                </span>{" "}
                — {s.content}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h4 className="mb-2 text-sm font-semibold">{t("homeworkToDo")}</h4>
        {data.homework.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tCommon("noResults")}</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {data.homework.map((h) => (
              <li key={h.id} className="rounded-md border p-2">
                <p className="font-medium">
                  {h.className}
                  {h.dueOn && (
                    <span className="ms-2 font-normal text-amber-700">
                      {t("dueOn", { day: day(h.dueOn, true) })}
                    </span>
                  )}
                </p>
                <p>{h.homework}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
