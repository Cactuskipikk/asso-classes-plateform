"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { Link } from "@/i18n/routing";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoading } from "@/components/dashboard/page-loading";
import { SubstituteForm } from "@/components/dashboard/substitute-form";
import {
  SubstitutionList,
  type Substitution,
} from "@/components/dashboard/substitution-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CENTER_TIME_ZONE, centerDateKey } from "@/lib/center-time";
import {
  apiFetch,
  quietFetch,
  DAY_KEYS,
  formatPerson,
} from "@/lib/dashboard-helpers";
import { courseColor, useCourseName } from "@/components/dashboard/course-name";
import { intlLocale } from "@/components/dashboard/use-dates";

type Course = {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isCollective: boolean;
  class: { id: string; name: string; discipline: { name: string } } | null;
  teacher: { id: string; firstName: string; lastName: string };
  room: { id: string; name: string };
};

type Session = {
  id: string;
  date: string;
  status: string;
  content: string | null;
  homework: string | null;
  cancelReason: string | null;
  substitute: { firstName: string; lastName: string } | null;
};

// Weeks are shown from Monday to Sunday.
const WEEK_DAYS = [1, 2, 3, 4, 5, 6, 0];

export default function CoursesPage() {
  const { data: session } = useSession();
  const role = session?.user?.role ?? "";
  const isAdmin = role === "ADMIN";
  const canTeach = isAdmin || role === "TEACHER";
  const t = useTranslations("courses");
  const courseName = useCourseName();
  const tNav = useTranslations("nav");
  const tSession = useTranslations("session");
  const tDays = useTranslations("days");
  const tCommon = useTranslations("common");
  const tSub = useTranslations("substitution");
  const locale = useLocale();
  const [substitutions, setSubstitutions] = useState<Substitution[]>([]);

  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>(
    [],
  );
  const [teachers, setTeachers] = useState<
    Array<{ id: string; firstName: string; lastName: string }>
  >([]);
  const [rooms, setRooms] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionsFailed, setSessionsFailed] = useState(false);
  // The whole year is planned ahead: show the next few, then the past ones.
  const { upcomingSessions, pastSessions } = useMemo(() => {
    const today = centerDateKey(new Date());
    const isUpcoming = (s: Session) => centerDateKey(new Date(s.date)) >= today;
    return {
      upcomingSessions: sessions.filter(isUpcoming).reverse().slice(0, 6),
      pastSessions: sessions.filter((s) => !isUpcoming(s)),
    };
  }, [sessions]);
  const [saving, setSaving] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const newCourse = () => ({
    classId: "",
    teacherId: "",
    roomId: "",
    dayOfWeek: "1",
    startTime: "09:00",
    endTime: "10:00",
    isCollective: false,
  });
  const [form, setForm] = useState(newCourse);
  /** The course being corrected, or null when adding one. */
  const [editing, setEditing] = useState<Course | null>(null);
  const [removing, setRemoving] = useState<Course | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      setCourses(await quietFetch<Course[]>("/api/courses"));
      if (role === "TEACHER") {
        setSubstitutions(
          await quietFetch<Substitution[]>("/api/substitutions"),
        );
      }
      // Only administrators manage courses, and may read these lists.
      if (isAdmin) {
        const [classesData, teachersData, roomsData] = await Promise.all([
          quietFetch<Array<{ id: string; name: string }>>("/api/classes"),
          quietFetch<
            Array<{ id: string; firstName: string; lastName: string }>
          >("/api/teachers"),
          quietFetch<Array<{ id: string; name: string }>>("/api/rooms"),
        ]);
        setClasses(classesData);
        setTeachers(teachersData);
        setRooms(roomsData);
      }
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, role]);

  useEffect(() => {
    if (role) load();
  }, [role, load]);

  const startTimes = useMemo(
    () => Array.from(new Set(courses.map((c) => c.startTime))).sort(),
    [courses],
  );

  function courseButton(course: Course) {
    return (
      <button
        key={course.id}
        type="button"
        onClick={() => openCourse(course)}
        className="mb-1 w-full rounded-md p-2 text-start text-xs text-white shadow-sm transition-opacity hover:opacity-90"
        style={{
          backgroundColor: courseColor(course),
        }}
      >
        <p className="font-semibold">{courseName(course)}</p>
        <p className="opacity-90">
          {formatPerson(course.teacher.firstName, course.teacher.lastName)}
        </p>
        <p>
          {course.startTime}-{course.endTime} · {course.room.name}
        </p>
      </button>
    );
  }

  async function openCourse(course: Course) {
    setSelectedCourse(course);
    setSessions([]);
    setSessionsFailed(false);
    try {
      setSessions(
        await quietFetch<Session[]>(`/api/courses/${course.id}/sessions`),
      );
    } catch {
      setSessionsFailed(true);
    }
  }

  function openForm(course: Course | null) {
    setEditing(course);
    setForm(
      course
        ? {
            classId: course.class?.id ?? "",
            teacherId: course.teacher.id,
            roomId: course.room.id,
            dayOfWeek: String(course.dayOfWeek),
            startTime: course.startTime,
            endTime: course.endTime,
            isCollective: course.isCollective,
          }
        : newCourse()
    );
    setSelectedCourse(null);
    setDialogOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(editing ? `/api/courses/${editing.id}` : "/api/courses", {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify({
          ...form,
          classId: form.isCollective ? null : form.classId,
          dayOfWeek: parseInt(form.dayOfWeek, 10),
        }),
      });
      setDialogOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelSession(sessionId: string) {
    await apiFetch(`/api/sessions/${sessionId}`, {
      method: "PUT",
      body: JSON.stringify({
        status: "CANCELLED",
        cancelReason: cancelReason || "Cancelled",
      }),
    });
    if (selectedCourse) openCourse(selectedCourse);
  }


  if (loading) return <PageLoading />;

  if (loadFailed) {
    return (
      <div role="alert" className="space-y-3">
        <p className="text-destructive">{tSession("loadError")}</p>
        <Button variant="outline" onClick={load}>
          {tSession("retry")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAdmin ? t("title") : tNav("myCourses")}
        actions={
          isAdmin && (
            <Button onClick={() => openForm(null)}>
              <Plus className="me-2 h-4 w-4" />
              {t("addCourse")}
            </Button>
          )
        }
      />

      <SubstitutionList items={substitutions} />

      {courses.length === 0 && substitutions.length === 0 && (
        <p className="text-muted-foreground">{tCommon("noResults")}</p>
      )}

      <div className="space-y-4 md:hidden">
        {WEEK_DAYS.map((day) => {
          const items = courses.filter((c) => c.dayOfWeek === day);
          if (items.length === 0) return null;
          return (
            <section key={day}>
              <h2 className="mb-2 font-semibold">{tDays(DAY_KEYS[day])}</h2>
              {items.map(courseButton)}
            </section>
          );
        })}
      </div>

      {courses.length > 0 && (
        <div className="hidden overflow-x-auto rounded-lg border md:block">
          <div className="min-w-[900px]">
            <div className="grid grid-cols-8 border-b bg-muted/50">
              <div className="p-2 text-sm font-medium">{t("schedule")}</div>
              {WEEK_DAYS.map((day) => (
                <div
                  key={day}
                  className="border-s p-2 text-center text-sm font-medium"
                >
                  {tDays(DAY_KEYS[day])}
                </div>
              ))}
            </div>
            {startTimes.map((time) => (
              <div
                key={time}
                className="grid grid-cols-8 border-b last:border-b-0"
              >
                <div className="flex items-center p-2 text-xs text-muted-foreground">
                  {time}
                </div>
                {WEEK_DAYS.map((day) => (
                  <div key={day} className="min-h-[72px] border-s p-1">
                    {courses
                      .filter(
                        (c) => c.dayOfWeek === day && c.startTime === time,
                      )
                      .map(courseButton)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <Dialog
        open={!!selectedCourse}
        onOpenChange={() => setSelectedCourse(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto max-w-lg">
          <DialogHeader>
            <DialogTitle>{selectedCourse && courseName(selectedCourse)}</DialogTitle>
          </DialogHeader>
          {selectedCourse && (
            <div className="space-y-4">
              <div className="text-sm text-muted-foreground">
                {tDays(DAY_KEYS[selectedCourse.dayOfWeek])} ·{" "}
                {selectedCourse.startTime} – {selectedCourse.endTime} ·{" "}
                {selectedCourse.room.name}
              </div>
              {isAdmin && (
                <SubstituteForm
                  course={selectedCourse}
                  onChange={() => openCourse(selectedCourse)}
                />
              )}
              <div className="space-y-2">
                <h4 className="font-medium">{t("schedule")}</h4>
                {sessionsFailed && (
                  <p role="alert" className="text-sm text-destructive">
                    {tSession("loadError")}
                  </p>
                )}
                {[
                  { key: "upcoming", list: upcomingSessions },
                  { key: "past", list: pastSessions },
                ].map(({ key, list }) =>
                  list.length === 0 ? null : (
                    <section key={key} className="space-y-2">
                      <h5 className="text-sm font-medium text-muted-foreground">
                        {key === "upcoming"
                          ? t("upcomingSessions")
                          : t("pastSessions")}
                      </h5>
                      {list.map((session) => (
                        <Card key={session.id}>
                          <CardHeader className="py-3">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-sm">
                                {new Date(session.date).toLocaleDateString(intlLocale(locale),
                                  {
                                    dateStyle: "medium",
                                    timeZone: CENTER_TIME_ZONE,
                                  },
                                )}
                              </CardTitle>
                              <Badge
                                variant={
                                  session.status === "CANCELLED"
                                    ? "destructive"
                                    : session.status === "COMPLETED"
                                      ? "default"
                                      : "secondary"
                                }
                              >
                                {session.status === "CANCELLED"
                                  ? t("cancelled")
                                  : session.status === "COMPLETED"
                                    ? t("completed")
                                    : t("scheduled")}
                              </Badge>
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-2 pb-3 text-sm">
                            {session.substitute && (
                              <p className="font-medium text-amber-700">
                                {tSub("substitutedBy", {
                                  name: formatPerson(
                                    session.substitute.firstName,
                                    session.substitute.lastName,
                                  ),
                                })}
                              </p>
                            )}
                            {session.content && (
                              <p>
                                <span className="font-medium">
                                  {t("content")}:
                                </span>{" "}
                                {session.content}
                              </p>
                            )}
                            {session.homework && (
                              <p>
                                <span className="font-medium">
                                  {t("homework")}:
                                </span>{" "}
                                {session.homework}
                              </p>
                            )}
                            {canTeach && session.status !== "CANCELLED" && (
                              <Button asChild size="sm" variant="outline">
                                <Link
                                  href={`/dashboard/sessions/${session.id}`}
                                >
                                  {tSession("open")}
                                </Link>
                              </Button>
                            )}
                            {isAdmin && session.status !== "CANCELLED" && (
                              <div className="flex gap-2 pt-2">
                                <Input
                                  placeholder={t("cancelReason")}
                                  value={cancelReason}
                                  onChange={(e) =>
                                    setCancelReason(e.target.value)
                                  }
                                />
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() =>
                                    handleCancelSession(session.id)
                                  }
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      ))}
                    </section>
                  ),
                )}
              </div>
              {isAdmin && selectedCourse && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => openForm(selectedCourse)}>
                    <Pencil className="me-2 h-4 w-4" />
                    {tCommon("edit")}
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      setRemoving(selectedCourse);
                      setSelectedCourse(null);
                    }}
                  >
                    <Trash2 className="me-2 h-4 w-4" />
                    {t("cancelCourse")}
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? t("editCourse", { name: courseName(editing) }) : t("addCourse")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isCollective}
                onChange={(e) =>
                  setForm({ ...form, isCollective: e.target.checked })
                }
              />
              {t("collective")}
            </label>
            {form.isCollective ? (
              <p className="text-sm text-muted-foreground">{t("collectiveHint")}</p>
            ) : (
            <div className="space-y-2">
              <Label>{t("class")}</Label>
              <Select
                value={form.classId}
                onValueChange={(v) => setForm({ ...form, classId: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            )}
            <div className="space-y-2">
              <Label>{t("teacher")}</Label>
              <Select
                value={form.teacherId}
                onValueChange={(v) => setForm({ ...form, teacherId: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {teachers.map((tch) => (
                    <SelectItem key={tch.id} value={tch.id}>
                      {formatPerson(tch.firstName, tch.lastName)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t("room")}</Label>
              <Select
                value={form.roomId}
                onValueChange={(v) => setForm({ ...form, roomId: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {rooms.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label>{t("day")}</Label>
                <Select
                  value={form.dayOfWeek}
                  onValueChange={(v) => setForm({ ...form, dayOfWeek: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAY_KEYS.map((key, i) => (
                      <SelectItem key={key} value={String(i)}>
                        {tDays(key)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("startTime")}</Label>
                <Input
                  type="time"
                  value={form.startTime}
                  onChange={(e) =>
                    setForm({ ...form, startTime: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>{t("endTime")}</Label>
                <Input
                  type="time"
                  value={form.endTime}
                  onChange={(e) =>
                    setForm({ ...form, endTime: e.target.value })
                  }
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                {tCommon("cancel")}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                {tCommon("save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!removing}
        title={removing ? t("confirmRemoveCourse", { name: courseName(removing) }) : ""}
        description={t("confirmRemoveCourseHint")}
        confirmLabel={t("cancelCourse")}
        onConfirm={async () => {
          await apiFetch(`/api/courses/${removing!.id}`, { method: "DELETE" });
          await load();
        }}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
