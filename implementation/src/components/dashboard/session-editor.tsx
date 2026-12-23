"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { CheckCheck, CheckCircle2, Loader2, Phone, Search, TrendingUp } from "lucide-react";
import { AttendanceBadge } from "@/components/dashboard/attendance-badge";
import { AppraisalEditor } from "@/components/dashboard/student-appraisal";
import { StudentProgress } from "@/components/dashboard/student-progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CheckIn, type CheckInState } from "@/components/dashboard/check-in";
import { centerDateKey } from "@/lib/center-time";
import { quietFetch, formatPerson } from "@/lib/dashboard-helpers";
import { matchesSearch } from "@/lib/search";

export type EditorCourse = {
  id: string;
  startTime: string;
  endTime: string;
  /** A collective course is for every student: the register is long. */
  isCollective: boolean;
};

type Student = {
  id: string;
  firstName: string;
  lastName: string;
  parent?: { firstName: string; lastName: string; phone: string | null } | null;
};

type SessionDetail = {
  id: string;
  date: string;
  status: string;
  content: string | null;
  homework: string | null;
  checkInAt: string | null;
  lateMinutes: number;
  checkInBy: CheckInState["checkInBy"];
  attendances: Array<{
    studentId: string;
    status: string;
    student: Student;
  }>;
};

// Students are only noted present or absent: lateness is for teachers.
type Entry = { status: "PRESENT" | "ABSENT" };

type SessionEditorProps = {
  course: EditorCourse;
  /** Without an id, today's session is used, and created on the first save. */
  sessionId?: string;
};

/** Everything a teacher does for one session, on a single screen. */
export function SessionEditor({ course, sessionId }: SessionEditorProps) {
  const t = useTranslations("session");
  const tAtt = useTranslations("attendance");
  const tCourses = useTranslations("courses");
  const tCommon = useTranslations("common");
  const tProgress = useTranslations("progress");

  // Administrators read the attendance; only teachers take it.
  const role = useSession().data?.user?.role;
  const isTeacher = role === "TEACHER";

  const [savedId, setSavedId] = useState(sessionId ?? "");
  const [date, setDate] = useState(() => new Date());
  const [status, setStatus] = useState("SCHEDULED");
  const [students, setStudents] = useState<Student[]>([]);
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [checkIn, setCheckIn] = useState<CheckInState>({
    checkInAt: null,
    lateMinutes: 0,
    checkInBy: null,
  });
  const [changed, setChanged] = useState<string[]>([]);
  const [content, setContent] = useState("");
  const [homework, setHomework] = useState("");
  const [textChanged, setTextChanged] = useState(false);
  const [openProgress, setOpenProgress] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<"" | "saved" | "saveError">("");
  const [confirmClose, setConfirmClose] = useState(false);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    const [classStudents, id] = await Promise.all([
      quietFetch<Student[]>(`/api/students?courseId=${course.id}`),
      sessionId ??
        quietFetch<Array<{ id: string; date: string }>>(
          `/api/courses/${course.id}/sessions`
        ).then((sessions) => {
          const today = centerDateKey(new Date());
          return sessions.find((s) => centerDateKey(new Date(s.date)) === today)?.id;
        }),
    ]);
    const session = id
      ? await quietFetch<SessionDetail>(`/api/sessions/${id}`)
      : null;
    return { classStudents, session };
  }, [course.id, sessionId]);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setLoadFailed(false);
    load()
      .then(({ classStudents, session }) => {
        if (ignore) return;
        const known = new Set(classStudents.map((s) => s.id));
        const saved = session?.attendances ?? [];
        setStudents([
          ...classStudents,
          // Students who have changed class since this session.
          ...saved.map((a) => a.student).filter((s) => !known.has(s.id)),
        ]);
        setEntries(
          Object.fromEntries(
            saved.map((a) => [
              a.studentId,
              { status: a.status === "ABSENT" ? "ABSENT" : "PRESENT" },
            ])
          )
        );
        if (session) {
          setSavedId(session.id);
          setDate(new Date(session.date));
          setStatus(session.status);
          setContent(session.content ?? "");
          setHomework(session.homework ?? "");
          setCheckIn(session);
        }
      })
      .catch(() => !ignore && setLoadFailed(true))
      .finally(() => !ignore && setLoading(false));
    return () => {
      ignore = true;
    };
  }, [load, attempt]);

  const dirty = changed.length > 0 || textChanged;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const day = centerDateKey(date);
  const notMarked = students.filter((s) => !entries[s.id]);
  const shown = useMemo(() => {
    return students.filter((s) => matchesSearch([s.firstName, s.lastName], search));
  }, [students, search]);

  function mark(updates: Record<string, Entry>) {
    setMessage("");
    setEntries((prev) => ({ ...prev, ...updates }));
    setChanged((prev) => Array.from(new Set([...prev, ...Object.keys(updates)])));
  }

  function markAllPresent() {
    mark(
      Object.fromEntries(
        notMarked.map((s) => [s.id, { status: "PRESENT" as const }])
      )
    );
  }

  /** The session is created on the first save, or on the badge. */
  async function ensureSession() {
    if (savedId) return savedId;
    const created = await quietFetch<{ id: string }>(
      `/api/courses/${course.id}/sessions`,
      { method: "POST", body: JSON.stringify({ date: date.toISOString() }) }
    );
    setSavedId(created.id);
    return created.id;
  }

  async function save(close: boolean) {
    setSaving(true);
    setMessage("");
    setConfirmClose(false);
    try {
      const id = await ensureSession();
      if (changed.length > 0) {
        await quietFetch("/api/attendance", {
          method: "POST",
          body: JSON.stringify({
            courseSessionId: id,
            attendances: changed.map((studentId) => ({
              studentId,
              ...entries[studentId],
            })),
          }),
        });
        setChanged([]);
      }
      if (textChanged || close) {
        await quietFetch(`/api/sessions/${id}`, {
          method: "PUT",
          body: JSON.stringify({
            content: content.trim() || null,
            homework: homework.trim() || null,
            ...(close ? { status: "COMPLETED" } : {}),
          }),
        });
        setTextChanged(false);
        if (close) setStatus("COMPLETED");
      }
      setMessage("saved");
    } catch {
      setMessage("saveError");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />;
  }

  if (loadFailed) {
    return (
      <div role="alert" className="space-y-3">
        <p className="text-sm text-destructive">{t("loadError")}</p>
        <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
          {t("retry")}
        </Button>
      </div>
    );
  }

  if (status === "CANCELLED") {
    return <p className="rounded-lg border p-4">{t("cancelled")}</p>;
  }

  const closed = status === "COMPLETED";
  // In a collective course, students who are not marked simply did not come.
  const incomplete = (!course.isCollective && notMarked.length > 0) || !content.trim();

  return (
    <div className="space-y-6">
      {closed && <Badge>{t("closed")}</Badge>}

      {(role === "TEACHER" || role === "ADMIN") && (
        <CheckIn
          key={savedId}
          state={checkIn}
          day={day}
          endTime={course.endTime}
          role={role}
          ensureSession={ensureSession}
          onChange={setCheckIn}
        />
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{tAtt("title")}</h2>
          {isTeacher && !course.isCollective && notMarked.length > 0 && (
            <Button type="button" variant="outline" onClick={markAllPresent}>
              <CheckCheck className="me-2 h-4 w-4" />
              {t("allPresent")}
            </Button>
          )}
        </div>
        {students.length === 0 && (
          <p className="text-sm text-muted-foreground">{t("noStudents")}</p>
        )}

        {course.isCollective && students.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{t("collectiveHint")}</p>
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("searchStudent")}
                aria-label={t("searchStudent")}
                className="ps-9"
              />
            </div>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {t("shown", { count: shown.length, total: students.length })}
            </p>
          </div>
        )}

        {shown.map((student) => {
          const entry = entries[student.id];
          const name = formatPerson(student.firstName, student.lastName);
          const phone = student.parent?.phone;

          return (
            <div
              key={student.id}
              role="group"
              aria-label={name}
              className="space-y-3 rounded-lg border bg-card p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{name}</p>
                {!entry && (
                  <span className="text-sm text-muted-foreground">
                    {tAtt("notMarked")}
                  </span>
                )}
              </div>
              {!isTeacher && entry && (
                <div className="flex items-center gap-2 text-sm">
                  <AttendanceBadge status={entry.status} />
                </div>
              )}
              {isTeacher && <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={entry?.status === "PRESENT" ? "default" : "outline"}
                  aria-pressed={entry?.status === "PRESENT"}
                  onClick={() => {
                    mark({ [student.id]: { status: "PRESENT" } });
                  }}
                >
                  {tAtt("present")}
                </Button>
                <Button
                  type="button"
                  variant={entry?.status === "ABSENT" ? "destructive" : "outline"}
                  aria-pressed={entry?.status === "ABSENT"}
                  onClick={() => mark({ [student.id]: { status: "ABSENT" } })}
                >
                  {tAtt("absent")}
                </Button>
              </div>}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-expanded={openProgress === student.id}
                  onClick={() =>
                    setOpenProgress(openProgress === student.id ? "" : student.id)
                  }
                >
                  <TrendingUp className="me-2 h-4 w-4" />
                  {tProgress("title")}
                </Button>
                {phone && (
                  <Button asChild size="sm" variant="ghost">
                    <a href={`tel:${phone.replace(/[^+\d]/g, "")}`}>
                      <Phone className="me-2 h-4 w-4" />
                      {t("callParent")}
                    </a>
                  </Button>
                )}
              </div>
              {openProgress === student.id && (
                <>
                  <AppraisalEditor studentId={student.id} />
                  <StudentProgress studentId={student.id} />
                </>
              )}
            </div>
          );
        })}
      </section>

      <section className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="session-content">{tCourses("content")}</Label>
          <Textarea
            id="session-content"
            rows={4}
            maxLength={5000}
            placeholder={t("contentHint")}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              setTextChanged(true);
              setMessage("");
            }}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="session-homework">{t("homeworkNextWeek")}</Label>
          <Textarea
            id="session-homework"
            rows={4}
            maxLength={5000}
            value={homework}
            onChange={(e) => {
              setHomework(e.target.value);
              setTextChanged(true);
              setMessage("");
            }}
          />
        </div>
      </section>

      <div className="sticky -bottom-4 -mx-4 space-y-2 md:-bottom-6 lg:-bottom-8 border-t bg-background/95 p-4 backdrop-blur">
        {message === "saveError" ? (
          <p role="alert" className="text-sm text-destructive">
            {t("saveError")}
          </p>
        ) : message === "saved" && !dirty ? (
          <p role="status" className="flex items-center gap-2 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            {t("saved")}
          </p>
        ) : dirty ? (
          <p className="text-sm text-muted-foreground">{t("unsaved")}</p>
        ) : null}
        <div className="flex gap-2">
          <Button
            className="flex-1"
            variant={closed ? "default" : "outline"}
            disabled={saving || !dirty}
            onClick={() => save(false)}
          >
            {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {tCommon("save")}
          </Button>
          {!closed && (
            <Button
              className="flex-1"
              disabled={saving}
              onClick={() => (incomplete ? setConfirmClose(true) : save(true))}
            >
              {t("close")}
            </Button>
          )}
        </div>
      </div>

      <Dialog open={confirmClose} onOpenChange={setConfirmClose}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("missingTitle")}</DialogTitle>
          </DialogHeader>
          <ul className="list-disc space-y-1 ps-5 text-sm">
            {notMarked.length > 0 && (
              <li>{tAtt("notMarkedCount", { count: notMarked.length })}</li>
            )}
            {!content.trim() && <li>{t("missingContent")}</li>}
          </ul>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setConfirmClose(false)}>
              {tCommon("back")}
            </Button>
            <Button onClick={() => save(true)}>{t("closeAnyway")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
