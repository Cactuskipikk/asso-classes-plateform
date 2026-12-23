"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/dashboard-helpers";

type Discipline = { id: string; name: string };

/** The disciplines the classes belong to: add, rename, delete if unused (023). */
export function DisciplinesCard() {
  const t = useTranslations("settings");
  const tCommon = useTranslations("common");
  const [disciplines, setDisciplines] = useState<Discipline[]>([]);
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [removing, setRemoving] = useState<Discipline | null>(null);

  const load = useCallback(async () => {
    setDisciplines(await apiFetch<Discipline[]>("/api/disciplines"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch("/api/disciplines", { method: "POST", body: JSON.stringify({ name: newName }) });
    setNewName("");
    await load();
  }

  async function rename(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    await apiFetch(`/api/disciplines/${editing.id}`, {
      method: "PUT",
      body: JSON.stringify({ name: editing.name }),
    });
    setEditing(null);
    await load();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("disciplines")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="space-y-2">
          {disciplines.map((d) =>
            editing?.id === d.id ? (
              <li key={d.id}>
                <form onSubmit={rename} className="flex gap-2">
                  <Input
                    required
                    autoFocus
                    aria-label={t("disciplineName")}
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  />
                  <Button type="submit" size="icon" aria-label={tCommon("save")}>
                    <Check className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={tCommon("cancel")}
                    onClick={() => setEditing(null)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </form>
              </li>
            ) : (
              <li
                key={d.id}
                className="flex items-center justify-between gap-2 rounded-lg border px-3 py-1 text-sm"
              >
                <span className="min-w-0 break-words">{d.name}</span>
                <span className="flex shrink-0">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    aria-label={t("renameDiscipline", { name: d.name })}
                    onClick={() => setEditing({ id: d.id, name: d.name })}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-destructive"
                    aria-label={t("deleteDiscipline", { name: d.name })}
                    onClick={() => setRemoving(d)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </span>
              </li>
            )
          )}
        </ul>
        <form onSubmit={add} className="flex gap-2">
          <Input
            required
            placeholder={t("disciplineName")}
            aria-label={t("disciplineName")}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Button type="submit" size="icon" aria-label={tCommon("add")}>
            <Plus className="h-4 w-4" />
          </Button>
        </form>
      </CardContent>

      <ConfirmDialog
        open={!!removing}
        title={removing ? t("deleteDisciplineConfirm", { name: removing.name }) : ""}
        description={t("deleteDisciplineHint")}
        confirmLabel={tCommon("delete")}
        onConfirm={async () => {
          await apiFetch(`/api/disciplines/${removing!.id}`, { method: "DELETE" });
          await load();
        }}
        onClose={() => setRemoving(null)}
      />
    </Card>
  );
}
