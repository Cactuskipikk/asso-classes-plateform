"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { BadgeCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { centerDateKey, centerTime } from "@/lib/center-time";
import { formatPerson } from "@/lib/dashboard-helpers";

export type CheckInState = {
  checkInAt: string | null;
  lateMinutes: number;
  checkInBy: { firstName: string; lastName: string } | null;
};

type Props = {
  state: CheckInState;
  /** Day of the session at the centre, as "yyyy-MM-dd". */
  day: string;
  /** End of the course, as "HH:mm": badging closes then. */
  endTime: string;
  role: "TEACHER" | "ADMIN";
  /** Returns the session id, creating today's session when needed. */
  ensureSession: () => Promise<string>;
  onChange: (state: CheckInState) => void;
};

/** The teacher's own arrival: a badge for them, a correction for the office. */
export function CheckIn({ state, day, endTime, role, ensureSession, onChange }: Props) {
  const t = useTranslations("checkIn");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState(
    state.checkInAt ? centerTime(new Date(state.checkInAt)) : ""
  );

  async function send(method: "POST" | "PUT", body?: unknown) {
    setBusy(true);
    setFailed(false);
    try {
      const id = await ensureSession();
      const response = await fetch(`/api/sessions/${id}/check-in`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!response.ok) throw new Error(String(response.status));
      onChange(await response.json());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const arrived = state.checkInAt ? new Date(state.checkInAt) : null;
  const now = new Date();
  const canBadge =
    role === "TEACHER" &&
    !arrived &&
    centerDateKey(now) === day &&
    centerTime(now) <= endTime;

  return (
    <section
      aria-label={t(role === "TEACHER" ? "title" : "teacherTitle")}
      className="space-y-3 rounded-lg border bg-card p-4"
    >
      <h2 className="text-lg font-semibold">
        {t(role === "TEACHER" ? "title" : "teacherTitle")}
      </h2>
      {arrived ? (
        <p className="flex flex-wrap items-center gap-2">
          <BadgeCheck className="h-5 w-5 text-emerald-600" />
          <span>{t("arrivedAt", { time: centerTime(arrived) })}</span>
          {role === "ADMIN" && state.checkInBy && (
            <span className="text-muted-foreground">
              · {formatPerson(state.checkInBy.firstName, state.checkInBy.lastName)}
            </span>
          )}
          <span
            className={
              state.lateMinutes > 0
                ? "font-medium text-amber-700"
                : "font-medium text-emerald-700"
            }
          >
            · {state.lateMinutes > 0
              ? t("late", { minutes: state.lateMinutes })
              : t("onTime")}
          </span>
        </p>
      ) : canBadge ? (
        <Button size="lg" className="w-full" disabled={busy} onClick={() => send("POST")}>
          {busy && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
          {t("badge")}
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">{t("missing")}</p>
      )}
      {role === "ADMIN" && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send("PUT", { time: time || null });
          }}
        >
          <Input
            type="time"
            className="w-[130px]"
            aria-label={t("correct")}
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
          <Button type="submit" variant="outline" size="sm" disabled={busy}>
            {t("correct")}
          </Button>
        </form>
      )}
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {t("error")}
        </p>
      )}
    </section>
  );
}
