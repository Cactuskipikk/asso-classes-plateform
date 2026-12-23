"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { ArrowLeft, Pencil } from "lucide-react";
import { useSession } from "next-auth/react";
import {
  ChildFollowUp,
  useDayFormat,
  useFollowUp,
} from "@/components/dashboard/child-follow-up";
import { ChildFormDialog, type ChildProfile } from "@/components/dashboard/child-form-dialog";
import { ErasureRequestButton } from "@/components/dashboard/erasure-requests";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoading } from "@/components/dashboard/page-loading";
import { AttendanceBadge } from "@/components/dashboard/attendance-badge";
import { ProgressLevelBadge } from "@/components/dashboard/progress-level-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CourseGoal } from "@/components/dashboard/course-goal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  apiFetch,
  formatPerson,
} from "@/lib/dashboard-helpers";
import { useCourseName } from "@/components/dashboard/course-name";
import { useDates } from "@/components/dashboard/use-dates";
import { ChildPasswordCard } from "@/components/auth/password-forms";

type StudentDetail = ChildProfile & {
  class: { name: string } | null;
  coursesAttended: number;
  rewardGivenAt: string | null;
  registrationStatus?: string;
  attendances: Array<{
    status: string;
    courseSession: {
      date: string;
      homework: string | null;
      content: string | null;
      courseSchedule: { class: { name: string } | null };
    };
  }>;
  progressItems: Array<{ id: string; title: string; level: string }>;
};

export default function ChildDetailPage() {
  const dates = useDates();
  const params = useParams<{ id: string }>();
  const childId = params.id;
  const t = useTranslations("parent");
  const courseName = useCourseName();
  const tCommon = useTranslations("common");
  const tCourses = useTranslations("courses");
  const searchParams = useSearchParams();
  const defaultTab = searchParams.get("tab") ?? "progress";

  const [child, setChild] = useState<StudentDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!childId) return;
    setLoading(true);
    try {
      const data = await apiFetch<StudentDetail>(`/api/students/${childId}`);
      setChild(data);
    } finally {
      setLoading(false);
    }
  }, [childId]);

  useEffect(() => {
    load();
  }, [load]);

  const { data: session } = useSession();
  const role = session?.user?.role;
  const followUp = useFollowUp(childId);
  const [editing, setEditing] = useState(false);
  const day = useDayFormat();

  if (loading || !child) return <PageLoading />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={formatPerson(child.firstName, child.lastName)}
        description={child.class?.name ?? undefined}
        actions={
          <>
          {role === "PARENT" && (
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil className="me-2 h-4 w-4" />
              {t("editChild")}
            </Button>
          )}
          <Button asChild variant="outline">
            <Link href="/dashboard/children">
              <ArrowLeft className="me-2 h-4 w-4" />
              {tCommon("back")}
            </Link>
          </Button>
          </>
        }
      />

      <ChildFormDialog child={child} open={editing} onOpenChange={setEditing} onSaved={load} />

      <Card>
        <CardContent className="p-4">
          <CourseGoal attended={child.coursesAttended} rewardGivenAt={child.rewardGivenAt} />
        </CardContent>
      </Card>

      <Tabs defaultValue={defaultTab}>
        <TabsList>
          <TabsTrigger value="progress">{t("childProgress")}</TabsTrigger>
          <TabsTrigger value="attendance">{t("childAttendance")}</TabsTrigger>
          <TabsTrigger value="courses">{tCourses("title")}</TabsTrigger>
          <TabsTrigger value="homework">{tCourses("homework")}</TabsTrigger>
        </TabsList>

        <TabsContent value="progress" className="mt-4 space-y-2">
          {child.progressItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tCommon("noResults")}</p>
          ) : (
            child.progressItems.map((item) => (
              <Card key={item.id}>
                <CardContent className="flex items-center justify-between p-4">
                  <span>{item.title}</span>
                  <ProgressLevelBadge level={item.level} />
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="attendance" className="mt-4 space-y-2">
          {child.attendances.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tCommon("noResults")}</p>
          ) : (
            child.attendances.slice(0, 20).map((a, i) => (
              <Card key={i}>
                <CardContent className="flex items-center justify-between p-4">
                  <div>
                    <p className="font-medium">
                      {dates.day(a.courseSession.date)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {courseName(a.courseSession.courseSchedule)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <AttendanceBadge status={a.status} />
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* What the class did, whether or not the child was there. */}
        <TabsContent value="courses" className="mt-4 space-y-2">
          {!followUp.data?.recent.some((s) => s.content) ? (
            <p className="text-sm text-muted-foreground">{tCommon("noResults")}</p>
          ) : (
            followUp.data.recent
              .filter((s) => s.content)
              .map((s) => (
                <Card key={s.id}>
                  <CardHeader className="py-3">
                    <CardTitle className="text-sm">
                      {day(s.date, true)} — {s.className}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pb-3 text-sm text-muted-foreground">
                    {s.content}
                  </CardContent>
                </Card>
              ))
          )}
        </TabsContent>

        <TabsContent value="homework" className="mt-4">
          <ChildFollowUp studentId={childId} />
        </TabsContent>
      </Tabs>

      {role === "PARENT" && child.registrationStatus === "APPROVED" && (
        <ChildPasswordCard studentId={childId} name={child.firstName} />
      )}

      {role === "PARENT" && (
        <section className="border-t pt-4">
          <ErasureRequestButton studentId={childId} />
        </section>
      )}
    </div>
  );
}
