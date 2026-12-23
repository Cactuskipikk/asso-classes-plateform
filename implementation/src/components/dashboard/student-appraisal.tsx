"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { ProgressLevelBadge } from "@/components/dashboard/progress-level-badge";
import { useDates } from "@/components/dashboard/use-dates";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatPerson, quietFetch } from "@/lib/dashboard-helpers";

export type Appraisal = {
  id: string;
  level: string;
  comment: string | null;
  createdAt: string;
  author: { firstName: string; lastName: string } | null;
};

const LEVELS = ["LEARNING", "IN_PROGRESS", "ACQUIRED"] as const;

/** One appraisal: its level, its date and author, its comment. */
export function AppraisalView({ appraisal }: { appraisal: Appraisal }) {
  const t = useTranslations("appraisal");
  const dates = useDates();
  const date = dates.day(appraisal.createdAt);
  return (
    <div className="space-y-1 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <ProgressLevelBadge level={appraisal.level} />
        <span className="text-xs text-muted-foreground">
          {appraisal.author
            ? t("givenBy", { date, name: formatPerson(appraisal.author.firstName, appraisal.author.lastName) })
            : t("givenOn", { date })}
        </span>
      </div>
      {appraisal.comment && <p className="whitespace-pre-line">{appraisal.comment}</p>}
    </div>
  );
}

/** For the family: the current level, from the follow-up. */
export function CurrentLevel({ appraisal }: { appraisal: Appraisal | null }) {
  const t = useTranslations("appraisal");
  return (
    <section>
      <h4 className="mb-2 text-sm font-semibold">{t("current")}</h4>
      {appraisal ? (
        <AppraisalView appraisal={appraisal} />
      ) : (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      )}
    </section>
  );
}

/** For the teacher, during the session: a new appraisal, and the earlier ones. */
export function AppraisalEditor({ studentId }: { studentId: string }) {
  const t = useTranslations("appraisal");
  const tSession = useTranslations("session");
  const [history, setHistory] = useState<Appraisal[] | null>(null);
  const [level, setLevel] = useState<string>("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const list = await quietFetch<Appraisal[]>(`/api/students/${studentId}/appraisals`);
    setHistory(list);
    return list;
  }, [studentId]);

  useEffect(() => {
    load()
      .then((list) => setLevel(list[0]?.level ?? ""))
      .catch(() => setMessage({ error: true, text: tSession("loadError") }));
  }, [load, tSession]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!level) return;
    setBusy(true);
    setMessage(null);
    try {
      await quietFetch(`/api/students/${studentId}/appraisals`, {
        method: "POST",
        body: JSON.stringify({ level, comment }),
      });
      setComment("");
      await load();
      setMessage({ error: false, text: t("saved") });
    } catch {
      setMessage({ error: true, text: tSession("saveError") });
    } finally {
      setBusy(false);
    }
  }

  const [latest, ...earlier] = history ?? [];
  const id = `appraisal-${studentId}`;

  return (
    <div className="space-y-3 border-t pt-3">
      <h4 className="text-sm font-semibold">{t("title")}</h4>
      {!history && !message && <Loader2 className="h-4 w-4 animate-spin" />}
      {history && (latest ? <AppraisalView appraisal={latest} /> : <p className="text-sm text-muted-foreground">{t("none")}</p>)}
      {history && (
        <form onSubmit={save} className="space-y-2">
          <fieldset className="space-y-1">
            <legend className="text-xs text-muted-foreground">{t("level")}</legend>
            <div className="flex flex-wrap gap-2">
              {LEVELS.map((value) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={level === value ? "default" : "outline"}
                  aria-pressed={level === value}
                  onClick={() => setLevel(value)}
                >
                  <LevelName level={value} />
                </Button>
              ))}
            </div>
          </fieldset>
          <div className="space-y-1">
            <Label htmlFor={`${id}-comment`} className="text-xs text-muted-foreground">
              {t("comment")}
            </Label>
            <Textarea
              id={`${id}-comment`}
              rows={2}
              maxLength={500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>
          <Button type="submit" size="sm" disabled={busy || !level}>
            {busy && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {t("save")}
          </Button>
        </form>
      )}
      {message && (
        <p role={message.error ? "alert" : "status"} className={message.error ? "text-sm text-destructive" : "text-sm text-emerald-700"}>
          {message.text}
        </p>
      )}
      {earlier.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs text-muted-foreground">
            {t("history", { count: earlier.length })}
          </summary>
          <ul className="mt-2 space-y-2">
            {earlier.map((a) => (
              <li key={a.id} className="rounded-md border p-2">
                <AppraisalView appraisal={a} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function LevelName({ level }: { level: (typeof LEVELS)[number] }) {
  const t = useTranslations("progress");
  return <>{t(({ ACQUIRED: "acquired", IN_PROGRESS: "inProgress", LEARNING: "learning" } as const)[level])}</>;
}
