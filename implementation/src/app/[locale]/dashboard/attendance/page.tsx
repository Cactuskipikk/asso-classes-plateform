"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { PageHeader } from "@/components/dashboard/page-header";
import { YearPicker, yearQuery } from "@/components/dashboard/year-picker";
import { PageLoading } from "@/components/dashboard/page-loading";
import { SessionEditor } from "@/components/dashboard/session-editor";
import { AttendanceBadge } from "@/components/dashboard/attendance-badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import {
  apiFetch,
  formatPerson,
  getTodayDayOfWeek,
} from "@/lib/dashboard-helpers";
import { centerDateKey } from "@/lib/center-time";
import type { Substitution } from "@/components/dashboard/substitution-list";
import { useCourseName } from "@/components/dashboard/course-name";
import { useDates } from "@/components/dashboard/use-dates";

type Course = {
  id: string;
  /** Set when the teacher replaces a colleague for today's session. */
  sessionId?: string;
  startTime: string;
  endTime: string;
  isCollective: boolean;
  class: { id: string; name: string } | null;
  room: { name: string };
};

type AttendanceRecord = {
  id: string;
  status: string;
  student: { firstName: string; lastName: string; class: { name: string } | null };
  courseSession: { date: string };
};

export default function AttendancePage() {
  const dates = useDates();
  const { data: session } = useSession();
  const role = session?.user?.role ?? "";
  const t = useTranslations("attendance");
  const tCommon = useTranslations("common");
  const tCourses = useTranslations("courses");
  const tSession = useTranslations("session");
  const tStudents = useTranslations("students");
  const courseName = useCourseName();

  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [classFilter, setClassFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId);

  const [yearId, setYearId] = useState("");

  const loadAdmin = useCallback(async () => {
    const params = new URLSearchParams(yearQuery(yearId));
    if (classFilter !== "all") params.set("classId", classFilter);
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    const [recordsData, classesData] = await Promise.all([
      apiFetch<AttendanceRecord[]>(`/api/attendance?${params}`),
      apiFetch<Array<{ id: string; name: string }>>("/api/classes"),
    ]);
    setRecords(recordsData);
    setClasses(classesData);
  }, [classFilter, startDate, endDate, yearId]);

  const loadTeacher = useCallback(async () => {
    const today = getTodayDayOfWeek();
    const [own, substitutions] = await Promise.all([
      apiFetch<Course[]>(`/api/courses?dayOfWeek=${today}`),
      apiFetch<Substitution[]>("/api/substitutions"),
    ]);
    const todayKey = centerDateKey(new Date());
    const coursesData: Course[] = [
      ...own,
      ...substitutions
        .filter((s) => centerDateKey(new Date(s.date)) === todayKey)
        .map((s) => ({ ...s.courseSchedule, id: `session-${s.id}`, sessionId: s.id })),
    ];
    setCourses(coursesData);
    if (coursesData.length === 1) setSelectedCourseId(coursesData[0].id);
  }, []);

  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        if (role === "ADMIN") await loadAdmin();
        else if (role === "TEACHER") await loadTeacher();
      } finally {
        setLoading(false);
      }
    }
    if (role) init();
  }, [role, loadAdmin, loadTeacher]);

  useEffect(() => {
    if (role === "ADMIN") loadAdmin();
  }, [role, loadAdmin]);

  if (loading) return <PageLoading />;

  if (role === "TEACHER") {
    return (
      <div className="space-y-6">
        <PageHeader title={t("title")} />

        <Card>
          <CardHeader>
            <CardTitle>{tCourses("schedule")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {courses.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {tSession("noCourseToday")}
              </p>
            )}
            <Select
              disabled={courses.length === 0}
              value={selectedCourseId}
              onValueChange={setSelectedCourseId}
            >
              <SelectTrigger>
                <SelectValue placeholder={t("selectCourse")} />
              </SelectTrigger>
              <SelectContent>
                {courses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {courseName(c)} · {c.startTime} · {c.room.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

          </CardContent>
        </Card>

        {selectedCourse && (
          <SessionEditor
            key={selectedCourse.id}
            course={selectedCourse}
            sessionId={selectedCourse.sessionId}
          />
        )}
      </div>
    );
  }

  if (role === "ADMIN") {
    return (
      <div className="space-y-6">
        <PageHeader title={t("title")} />

        <YearPicker value={yearId} onChange={setYearId} />

        <div className="flex flex-col gap-3 sm:flex-row">
          <Select value={classFilter} onValueChange={setClassFilter}>
            <SelectTrigger className="sm:w-[200px]">
              <SelectValue placeholder={tStudents("class")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{tCommon("total")}</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <Input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>

        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tStudents("name")}</TableHead>
                <TableHead>{t("date")}</TableHead>
                <TableHead>{tCommon("status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {records.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-center text-muted-foreground">
                    {tCommon("noResults")}
                  </TableCell>
                </TableRow>
              ) : (
                records.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      {formatPerson(r.student.firstName, r.student.lastName)}
                    </TableCell>
                    <TableCell>
                      {dates.day(r.courseSession.date)}
                    </TableCell>
                    <TableCell>
                      <AttendanceBadge status={r.status} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  }

  return <PageHeader title={t("title")} description={tCommon("noResults")} />;
}
