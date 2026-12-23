"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Plus } from "lucide-react";
import {
  getNextLevel,
  ProgressLevelBadge,
} from "@/components/dashboard/progress-level-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { quietFetch } from "@/lib/dashboard-helpers";

type ProgressItem = { id: string; title: string; level: string };

/** Compact learning list, used while teaching. Each change saves at once. */
export function StudentProgress({ studentId }: { studentId: string }) {
  const t = useTranslations("progress");
  const tCommon = useTranslations("common");
  const tSession = useTranslations("session");

  const [items, setItems] = useState<ProgressItem[] | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(
    async () =>
      setItems(
        await quietFetch<ProgressItem[]>(`/api/progress?studentId=${studentId}`)
      ),
    [studentId]
  );

  useEffect(() => {
    load().catch(() => setError(tSession("loadError")));
  }, [load, tSession]);

  async function save(url: string, method: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      await quietFetch(url, { method, body: JSON.stringify(body) });
      await load();
      return true;
    } catch {
      setError(tSession("saveError"));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    const added = await save("/api/progress", "POST", {
      studentId,
      title,
      level: "LEARNING",
      order: items?.length ?? 0,
    });
    if (added) setTitle("");
  }

  return (
    <div className="space-y-2 border-t pt-3">
      {!items && !error && <Loader2 className="h-4 w-4 animate-spin" />}
      {items?.length === 0 && (
        <p className="text-sm text-muted-foreground">{tCommon("noResults")}</p>
      )}
      {items?.map((item) => {
        const next = getNextLevel(item.level as "LEARNING");
        return (
          <div key={item.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="min-w-0 flex-1">{item.title}</span>
            <ProgressLevelBadge level={item.level} />
            {next && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  save(`/api/progress/${item.id}`, "PUT", { level: next })
                }
              >
                {t("validate")}
              </Button>
            )}
          </div>
        );
      })}
      {items && (
        <form onSubmit={addItem} className="flex gap-2">
          <Input
            required
            maxLength={500}
            value={title}
            placeholder={t("addItem")}
            aria-label={t("addItem")}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Button type="submit" size="icon" disabled={busy} aria-label={tCommon("add")}>
            <Plus className="h-4 w-4" />
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
