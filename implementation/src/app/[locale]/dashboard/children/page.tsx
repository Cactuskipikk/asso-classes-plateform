"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { ArrowRight, ClipboardCheck, Plus, TrendingUp } from "lucide-react";
import { ChildFormDialog } from "@/components/dashboard/child-form-dialog";
import { PageHeader } from "@/components/dashboard/page-header";
import { ReEnrollmentFamily } from "@/components/dashboard/re-enrollment";
import { PageLoading } from "@/components/dashboard/page-loading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CourseGoal } from "@/components/dashboard/course-goal";
import {
  apiFetch,
  COURSE_GOAL,
  formatPerson,
} from "@/lib/dashboard-helpers";

type Student = {
  id: string;
  firstName: string;
  lastName: string;
  registrationStatus: string;
  class: { name: string } | null;
  coursesAttended: number;
  rewardGivenAt: string | null;
};

export default function ChildrenPage() {
  const t = useTranslations("parent");
  const tCommon = useTranslations("common");
  const tStudents = useTranslations("students");

  const [children, setChildren] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const pending = children.filter((c) => c.registrationStatus === "PENDING");
  const enrolled = children.filter((c) => c.registrationStatus !== "PENDING");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Student[]>("/api/students?withPending=1");
      setChildren(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <PageLoading />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("myChildren")}
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus className="me-2 h-4 w-4" />
            {t("addChild")}
          </Button>
        }
      />
      <ChildFormDialog open={adding} onOpenChange={setAdding} onSaved={load} />

      <ReEnrollmentFamily />

      {pending.length > 0 && (
        <Card className="border-amber-300 bg-amber-50/50">
          <CardHeader>
            <CardTitle className="text-base">{t("pendingTitle")}</CardTitle>
            <CardDescription>{t("pendingHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {pending.map((c) => (
                <li key={c.id}>{formatPerson(c.firstName, c.lastName)}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {enrolled.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            {tCommon("noResults")}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {enrolled.map((child) => {
            return (
              <Card key={child.id} className="overflow-hidden">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle>
                        {formatPerson(child.firstName, child.lastName)}
                      </CardTitle>
                      <CardDescription>
                        {child.class?.name ?? tStudents("class")}
                      </CardDescription>
                    </div>
                    <Badge variant="outline">
                      {Math.min(child.coursesAttended, COURSE_GOAL)}/{COURSE_GOAL}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <CourseGoal attended={child.coursesAttended} rewardGivenAt={child.rewardGivenAt} />

                  <div className="grid grid-cols-2 gap-2">
                    <Button asChild variant="outline" size="sm" className="justify-start">
                      <Link href={`/dashboard/children/${child.id}`}>
                        <TrendingUp className="me-2 h-4 w-4" />
                        {t("childProgress")}
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="justify-start">
                      <Link href={`/dashboard/children/${child.id}?tab=attendance`}>
                        <ClipboardCheck className="me-2 h-4 w-4" />
                        {t("childAttendance")}
                      </Link>
                    </Button>
                  </div>

                  <Button asChild className="w-full">
                    <Link href={`/dashboard/children/${child.id}`}>
                      {t("viewDetails")}
                      <ArrowRight className="ms-2 h-4 w-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
