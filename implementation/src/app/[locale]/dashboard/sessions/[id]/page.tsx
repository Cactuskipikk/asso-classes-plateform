"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import { Link } from "@/i18n/routing";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoading } from "@/components/dashboard/page-loading";
import {
  SessionEditor,
  type EditorCourse,
} from "@/components/dashboard/session-editor";
import { Button } from "@/components/ui/button";
import { CENTER_TIME_ZONE } from "@/lib/center-time";
import { quietFetch, formatPerson } from "@/lib/dashboard-helpers";
import { useCourseName } from "@/components/dashboard/course-name";
import { intlLocale } from "@/components/dashboard/use-dates";

type Session = {
  id: string;
  date: string;
  courseSchedule: EditorCourse & {
    class: { id: string; name: string } | null;
    teacher: { firstName: string; lastName: string };
  };
  substitute: { firstName: string; lastName: string } | null;
};

export default function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const locale = useLocale();
  const t = useTranslations("session");
  const tCommon = useTranslations("common");
  const tSub = useTranslations("substitution");
  const courseName = useCourseName();
  const [session, setSession] = useState<Session | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    quietFetch<Session>(`/api/sessions/${id}`)
      .then(setSession)
      .catch(() => setFailed(true));
  }, [id]);

  if (failed) {
    return (
      <p role="alert" className="text-destructive">
        {t("loadError")}
      </p>
    );
  }
  if (!session) return <PageLoading />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={courseName(session.courseSchedule)}
        description={new Date(session.date).toLocaleDateString(intlLocale(locale), {
          dateStyle: "full",
          timeZone: CENTER_TIME_ZONE,
        })}
        actions={
          <Button asChild variant="outline">
            <Link href="/dashboard/courses">
              <ArrowLeft className="me-2 h-4 w-4 rtl:rotate-180" />
              {tCommon("back")}
            </Link>
          </Button>
        }
      />
      {session.substitute && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {tSub("history", {
            substitute: formatPerson(session.substitute.firstName, session.substitute.lastName),
            teacher: formatPerson(
              session.courseSchedule.teacher.firstName,
              session.courseSchedule.teacher.lastName
            ),
          })}
        </p>
      )}
      <SessionEditor course={session.courseSchedule} sessionId={session.id} />
    </div>
  );
}
