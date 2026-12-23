"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import { CENTER_TIME_ZONE } from "@/lib/center-time";
import { formatPerson } from "@/lib/dashboard-helpers";
import { useCourseName } from "@/components/dashboard/course-name";
import { intlLocale } from "@/components/dashboard/use-dates";

export type Substitution = {
  id: string;
  date: string;
  courseSchedule: {
    id: string;
    startTime: string;
    endTime: string;
    isCollective: boolean;
    class: { id: string; name: string } | null;
    room: { name: string };
    teacher: { firstName: string; lastName: string };
  };
};

/** The sessions a teacher gives in place of a colleague. */
export function SubstitutionList({ items }: { items: Substitution[] }) {
  const t = useTranslations("substitution");
  const tSession = useTranslations("session");
  const locale = useLocale();
  const courseName = useCourseName();
  if (items.length === 0) return null;

  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{t("mine")}</h2>
      {items.map(({ id, date, courseSchedule: c }) => (
        <div
          key={id}
          role="group"
          aria-label={courseName(c)}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4"
        >
          <div>
            <p className="font-medium">{courseName(c)}</p>
            <p className="text-sm text-muted-foreground">
              {new Date(date).toLocaleDateString(intlLocale(locale), {
                weekday: "long",
                day: "numeric",
                month: "long",
                timeZone: CENTER_TIME_ZONE,
              })}{" "}
              · {c.startTime}-{c.endTime} · {c.room.name}
            </p>
            <p className="text-sm">
              {t("replacing", {
                name: formatPerson(c.teacher.firstName, c.teacher.lastName),
              })}
            </p>
          </div>
          <Button asChild size="sm">
            <Link href={`/dashboard/sessions/${id}`}>{tSession("open")}</Link>
          </Button>
        </div>
      ))}
    </section>
  );
}
