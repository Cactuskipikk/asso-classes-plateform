"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Clock, Loader2, Pencil, Plus, Trash2, Users } from "lucide-react";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoading } from "@/components/dashboard/page-loading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  ApiError,
  apiFetch,
  formatPerson,
  getTodayDayOfWeek,
  quietFetch,
  reportApiError,
  reportSaved,
} from "@/lib/dashboard-helpers";

type Room = {
  id: string;
  name: string;
  capacity: number | null;
  courseSchedules?: Array<{
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    class: { name: string };
    teacher: { firstName: string; lastName: string };
  }>;
};

type Course = {
  roomId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  class: { name: string };
  teacher: { firstName: string; lastName: string };
};

export default function RoomsPage() {
  const t = useTranslations("rooms");
  const tCommon = useTranslations("common");
  const tCourses = useTranslations("courses");

  const [rooms, setRooms] = useState<Room[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", capacity: "" });
  /** The room being edited, or null when adding one. */
  const [editing, setEditing] = useState<Room | null>(null);
  /** A deactivated room with the name typed: offered to be brought back. */
  const [inactiveId, setInactiveId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Room | null>(null);

  const today = getTodayDayOfWeek();

  const scheduleByRoom = useMemo(() => {
    const map = new Map<string, Course[]>();
    for (const c of courses) {
      if (c.dayOfWeek !== today) continue;
      const list = map.get(c.roomId) ?? [];
      list.push(c);
      map.set(c.roomId, list);
    }
    return map;
  }, [courses, today]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [roomsData, coursesData] = await Promise.all([
        apiFetch<Room[]>("/api/rooms"),
        apiFetch<Course[]>("/api/courses"),
      ]);
      setRooms(roomsData);
      setCourses(coursesData);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openForm(room: Room | null) {
    setEditing(room);
    setInactiveId(null);
    setForm({ name: room?.name ?? "", capacity: room?.capacity?.toString() ?? "" });
    setDialogOpen(true);
  }

  const capacity = () => (form.capacity ? parseInt(form.capacity, 10) : null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/rooms/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify({ name: form.name, capacity: capacity() }),
        });
      } else {
        try {
          await quietFetch("/api/rooms", {
            method: "POST",
            body: JSON.stringify({ name: form.name, capacity: capacity() }),
          });
          reportSaved(201);
        } catch (error) {
          if (error instanceof ApiError && error.code === "room_inactive") {
            setInactiveId(String(error.body?.id));
            return;
          }
          reportApiError(error);
          return;
        }
      }
      setDialogOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function reactivate() {
    if (!inactiveId) return;
    setSaving(true);
    try {
      await apiFetch(`/api/rooms/${inactiveId}`, {
        method: "PUT",
        body: JSON.stringify({ active: true, capacity: capacity() }),
      });
      setDialogOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <PageLoading />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        actions={
          <Button onClick={() => openForm(null)}>
            <Plus className="me-2 h-4 w-4" />
            {t("addRoom")}
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rooms.map((room) => {
          const todaySchedule = scheduleByRoom.get(room.id) ?? [];
          const isOccupied = todaySchedule.length > 0;

          return (
            <Card key={room.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="min-w-0 flex-1 break-words">{room.name}</CardTitle>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0"
                    aria-label={t("editRoom", { name: room.name })}
                    onClick={() => openForm(room)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 text-destructive"
                    aria-label={t("removeRoom", { name: room.name })}
                    onClick={() => setRemoving(room)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <div>
                  <Badge
                    variant="outline"
                    className={
                      isOccupied
                        ? "border-red-200 bg-red-50 text-red-700"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                    }
                  >
                    {isOccupied ? t("occupied") : t("available")}
                  </Badge>
                </div>
                <CardDescription className="flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  {t("capacity")}: {room.capacity ?? "—"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <h4 className="mb-2 flex items-center gap-2 text-sm font-medium">
                  <Clock className="h-4 w-4" />
                  {t("todaySchedule")}
                </h4>
                {todaySchedule.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {tCommon("noResults")}
                  </p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {todaySchedule.map((s, i) => (
                      <li key={i} className="rounded-lg border p-2">
                        <p className="font-medium">{s.class.name}</p>
                        <p className="text-muted-foreground">
                          {s.startTime} – {s.endTime} ·{" "}
                          {formatPerson(s.teacher.firstName, s.teacher.lastName)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? t("editRoom", { name: editing.name }) : t("addRoom")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="room-name">{t("name")}</Label>
              <Input
                id="room-name"
                required
                value={form.name}
                onChange={(e) => {
                  setInactiveId(null);
                  setForm({ ...form, name: e.target.value });
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="room-capacity">{t("capacity")}</Label>
              <Input
                id="room-capacity"
                type="number"
                min={1}
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: e.target.value })}
              />
            </div>
            {inactiveId && (
              <div role="status" className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <p>{t("inactiveExists")}</p>
                <Button type="button" size="sm" disabled={saving} onClick={reactivate}>
                  {t("reactivate")}
                </Button>
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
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
        title={removing ? t("confirmRemove", { name: removing.name }) : ""}
        description={t("confirmRemoveHint")}
        confirmLabel={t("remove")}
        onConfirm={async () => {
          await apiFetch(`/api/rooms/${removing!.id}`, { method: "DELETE" });
          await load();
        }}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
