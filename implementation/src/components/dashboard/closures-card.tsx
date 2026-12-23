"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/dashboard-helpers";
import { intlLocale } from "@/components/dashboard/use-dates";

type Closure = { id: string; name: string; startDay: string; endDay: string };

/** Holidays and other days without courses. */
export function ClosuresCard() {
  const t = useTranslations("closures");
  const locale = useLocale();
  const [closures, setClosures] = useState<Closure[]>([]);
  const [form, setForm] = useState({ name: "", startDay: "", endDay: "" });
  const [kept, setKept] = useState(0);

  const load = useCallback(async () => {
    setClosures(await apiFetch<Closure[]>("/api/closures"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const created = await apiFetch<{ kept: number }>("/api/closures", {
      method: "POST",
      body: JSON.stringify(form),
    });
    setKept(created.kept);
    setForm({ name: "", startDay: "", endDay: "" });
    await load();
  }

  async function remove(id: string) {
    await apiFetch(`/api/closures/${id}`, { method: "DELETE" });
    setKept(0);
    await load();
  }

  const day = (key: string) =>
    new Date(`${key}T12:00:00Z`).toLocaleDateString(intlLocale(locale), {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("hint")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="space-y-2">
          {closures.map((c) => (
            <li
              key={c.id}
              className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
            >
              <span>
                <span className="font-medium">{c.name}</span> ·{" "}
                {c.startDay === c.endDay
                  ? day(c.startDay)
                  : `${day(c.startDay)} – ${day(c.endDay)}`}
              </span>
              <Button
                variant="ghost"
                size="sm"
                aria-label={t("remove", { name: c.name })}
                onClick={() => remove(c.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
        {kept > 0 && (
          <p role="status" className="text-sm text-amber-700">
            {t("kept", { count: kept })}
          </p>
        )}
        <form onSubmit={add} className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="closure-name">{t("name")}</Label>
            <Input
              id="closure-name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="closure-start">{t("start")}</Label>
            <Input
              id="closure-start"
              type="date"
              required
              value={form.startDay}
              onChange={(e) =>
                setForm({
                  ...form,
                  startDay: e.target.value,
                  endDay: form.endDay || e.target.value,
                })
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="closure-end">{t("end")}</Label>
            <Input
              id="closure-end"
              type="date"
              required
              min={form.startDay}
              value={form.endDay}
              onChange={(e) => setForm({ ...form, endDay: e.target.value })}
            />
          </div>
          <Button
            type="submit"
            size="sm"
            className="sm:col-span-4 sm:justify-self-start"
          >
            <Plus className="me-2 h-4 w-4" />
            {t("add")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
