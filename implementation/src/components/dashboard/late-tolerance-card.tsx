"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { quietFetch } from "@/lib/dashboard-helpers";

export function LateToleranceCard() {
  const t = useTranslations("settings");
  const tCommon = useTranslations("common");
  const tSession = useTranslations("session");
  const [minutes, setMinutes] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<"" | "saved" | "saveError" | "loadError">("");

  useEffect(() => {
    quietFetch<{ lateToleranceMinutes: number }>("/api/settings")
      .then((s) => setMinutes(String(s.lateToleranceMinutes)))
      .catch(() => setMessage("loadError"));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      await quietFetch("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ lateToleranceMinutes: Number(minutes) }),
      });
      setMessage("saved");
    } catch {
      setMessage("saveError");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("lateTolerance")}</CardTitle>
        <CardDescription>{t("lateToleranceHint")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <form onSubmit={save} className="flex gap-2">
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            max={60}
            step={1}
            required
            className="w-24"
            aria-label={t("lateTolerance")}
            value={minutes}
            onChange={(e) => {
              setMinutes(e.target.value);
              setMessage("");
            }}
          />
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {tCommon("save")}
          </Button>
        </form>
        {message && (
          <p
            role={message === "saved" ? "status" : "alert"}
            className={`text-sm ${message === "saved" ? "text-emerald-700" : "text-destructive"}`}
          >
            {tSession(message)}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
