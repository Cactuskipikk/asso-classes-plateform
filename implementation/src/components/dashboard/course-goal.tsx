"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Gift, PartyPopper } from "lucide-react";
import { useDayFormat } from "@/components/dashboard/child-follow-up";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { apiFetch, COURSE_GOAL, courseGoalState, formatPerson } from "@/lib/dashboard-helpers";

/** The 70-course counter of one student: courses followed, left, reward (027). */
export function CourseGoal({
  attended,
  rewardGivenAt,
}: {
  attended: number;
  rewardGivenAt?: string | null;
}) {
  const t = useTranslations("courseGoal");
  const day = useDayFormat();
  const goal = courseGoalState(attended);

  return (
    <div className="space-y-2" data-testid="course-goal">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{t("attended", { count: attended })}</span>
        <span className="text-muted-foreground">
          {goal.reached ? t("reached") : t("remaining", { count: goal.remaining })}
        </span>
      </div>
      <Progress
        value={goal.percent}
        aria-label={t("progressLabel", { attended: Math.min(attended, COURSE_GOAL), goal: COURSE_GOAL })}
      />
      {!goal.reached && <p className="text-xs text-muted-foreground">{t("classCoursesOnly")}</p>}
      {goal.reached && (
        <p className="flex items-center gap-2 rounded-md bg-emerald-50 p-2 text-sm text-emerald-900">
          <PartyPopper className="h-4 w-4 shrink-0" aria-hidden />
          {rewardGivenAt
            ? t("rewardGiven", { date: day(rewardGivenAt, true) })
            : t("congratulations", { goal: COURSE_GOAL })}
        </p>
      )}
    </div>
  );
}

type Reward = {
  id: string;
  firstName: string;
  lastName: string;
  class: { name: string } | null;
  attended: number;
  rewardGivenAt: string | null;
};

/** For the office: the students who reached the goal, and whose reward is handed over. */
export function CourseRewardsCard() {
  const t = useTranslations("courseGoal");
  const day = useDayFormat();
  const [rewards, setRewards] = useState<Reward[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [undoing, setUndoing] = useState<Reward | null>(null);

  const load = useCallback(async () => {
    setRewards(await apiFetch<Reward[]>("/api/course-rewards"));
  }, []);
  useEffect(() => {
    load().catch(() => setRewards([]));
  }, [load]);

  if (!rewards?.length) return null;
  const toGive = rewards.filter((r) => !r.rewardGivenAt).length;

  async function give(reward: Reward) {
    setBusy(reward.id);
    try {
      await apiFetch("/api/course-rewards", {
        method: "POST",
        body: JSON.stringify({ studentId: reward.id }),
      });
      await load();
    } catch {
      // ApiFeedback has shown the error.
    } finally {
      setBusy(null);
    }
  }

  async function undo(reward: Reward) {
    await apiFetch(`/api/course-rewards/${reward.id}`, { method: "DELETE" });
    await load();
  }

  return (
    <Card role="region" aria-label={t("officeTitle")}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Gift className="h-5 w-5" aria-hidden />
          {t("officeTitle")}
        </CardTitle>
        <CardDescription>{t("officeSummary", { count: toGive, goal: COURSE_GOAL })}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {rewards.map((reward) => (
            <li key={reward.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="font-medium">{formatPerson(reward.firstName, reward.lastName)}</p>
                <p className="text-sm text-muted-foreground">
                  {reward.class?.name ?? "—"} · {t("attended", { count: reward.attended })}
                </p>
              </div>
              {reward.rewardGivenAt ? (
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{t("givenOn", { date: day(reward.rewardGivenAt) })}</Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy === reward.id}
                    onClick={() => setUndoing(reward)}
                  >
                    {t("undo")}
                  </Button>
                </div>
              ) : (
                <Button size="sm" disabled={busy === reward.id} onClick={() => give(reward)}>
                  {t("markGiven")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
      <ConfirmDialog
        open={!!undoing}
        onClose={() => setUndoing(null)}
        title={t("undoTitle")}
        description={
          undoing ? t("undoText", { name: formatPerson(undoing.firstName, undoing.lastName) }) : ""
        }
        confirmLabel={t("undo")}
        onConfirm={() => (undoing ? undo(undoing) : Promise.resolve())}
      />
    </Card>
  );
}
