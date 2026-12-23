"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CENTER_TIME_ZONE, centerDateTime, nextDateKeys } from "@/lib/center-time";
import { apiFetch, formatPerson } from "@/lib/dashboard-helpers";
import { intlLocale } from "@/components/dashboard/use-dates";

type Candidate = {
  id: string;
  firstName: string;
  lastName: string;
  teacherType: string | null;
  available: boolean;
};

type Slot = {
  session: { id: string; status: string; substituteId: string | null } | null;
  teachers: Candidate[];
};

/** Lets an administrator give one day of a course to another teacher. */
export function SubstituteForm({
  course,
  onChange,
}: {
  course: { id: string; dayOfWeek: number };
  onChange: () => void;
}) {
  const t = useTranslations("substitution");
  const locale = useLocale();
  const dates = nextDateKeys(course.dayOfWeek, 8);
  const [date, setDate] = useState(dates[0]);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [teacherId, setTeacherId] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<"" | "saved" | "teacherBusy" | "error">("");

  useEffect(() => {
    let ignore = false;
    setSlot(null);
    setMessage("");
    apiFetch<Slot>(`/api/courses/${course.id}/substitute?date=${date}`)
      .then((data) => {
        if (ignore) return;
        setSlot(data);
        setTeacherId(data.session?.substituteId ?? "");
      })
      .catch(() => !ignore && setMessage("error"));
    return () => {
      ignore = true;
    };
  }, [course.id, date]);

  async function save(substituteId: string | null) {
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`/api/courses/${course.id}/substitute`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, substituteId }),
      });
      if (!response.ok) {
        setMessage(response.status === 409 ? "teacherBusy" : "error");
        return;
      }
      setSlot((s) => s && { ...s, session: s.session && { ...s.session, substituteId } });
      setTeacherId(substituteId ?? "");
      setMessage("saved");
      onChange();
    } catch {
      setMessage("error");
    } finally {
      setSaving(false);
    }
  }

  const label = (key: string) =>
    centerDateTime(key, "12:00").toLocaleDateString(intlLocale(locale), {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: CENTER_TIME_ZONE,
    });
  const current = slot?.session?.substituteId ?? "";
  const cancelled = slot?.session?.status === "CANCELLED";

  return (
    <section className="space-y-3 rounded-lg border p-4" aria-label={t("title")}>
      <h4 className="font-medium">{t("title")}</h4>
      <div className="space-y-2">
        <Label htmlFor="substitute-date">{t("date")}</Label>
        <Select value={date} onValueChange={setDate}>
          <SelectTrigger id="substitute-date">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {dates.map((key) => (
              <SelectItem key={key} value={key}>
                {label(key)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {!slot && message !== "error" && (
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      )}
      {cancelled && <p className="text-sm text-muted-foreground">{t("cancelled")}</p>}
      {slot && !cancelled && (
        <>
          <div className="space-y-2">
            <Label htmlFor="substitute-teacher">{t("teacher")}</Label>
            <Select value={teacherId} onValueChange={setTeacherId}>
              <SelectTrigger id="substitute-teacher">
                <SelectValue placeholder={t("choose")} />
              </SelectTrigger>
              <SelectContent>
                {slot.teachers.map((teacher) => (
                  <SelectItem
                    key={teacher.id}
                    value={teacher.id}
                    disabled={!teacher.available}
                  >
                    {formatPerson(teacher.firstName, teacher.lastName)}
                    {!teacher.available && ` (${t("busy")})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={saving || !teacherId || teacherId === current}
              onClick={() => save(teacherId)}
            >
              {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {t("assign")}
            </Button>
            {current && (
              <Button variant="outline" disabled={saving} onClick={() => save(null)}>
                {t("remove")}
              </Button>
            )}
          </div>
        </>
      )}
      {message && (
        <p
          role={message === "saved" ? "status" : "alert"}
          className={`text-sm ${message === "saved" ? "text-emerald-700" : "text-destructive"}`}
        >
          {t(message)}
        </p>
      )}
    </section>
  );
}
