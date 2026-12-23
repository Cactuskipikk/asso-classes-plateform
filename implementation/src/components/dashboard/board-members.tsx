"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Pencil, Plus, Trash2, UsersRound } from "lucide-react";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { useDates } from "@/components/dashboard/use-dates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { inOffice } from "@/lib/board";
import { apiFetch, formatPerson } from "@/lib/dashboard-helpers";

export type BoardMember = {
  id: string;
  firstName: string;
  lastName: string;
  position: string | null;
  startDate: string;
  endDate: string | null;
  userId: string | null;
  /** How many meetings they were marked at, any year. */
  marked: number;
  /** In the year viewed. */
  presence: { meetings: number; present: number };
};

type Account = { id: string; firstName: string; lastName: string };

const NO_ACCOUNT = "none";
const today = () => new Date().toISOString().slice(0, 10);

/** The board, for the administrator: in office first, former members below. */
export function BoardMembersCard({
  members,
  onChange,
}: {
  members: BoardMember[];
  onChange: () => Promise<unknown>;
}) {
  const t = useTranslations("boardMembers");
  const dates = useDates();
  const [editing, setEditing] = useState<BoardMember | "new" | null>(null);

  const current = members.filter((m) => inOffice(m, today()) || m.startDate.slice(0, 10) > today());
  const former = members.filter((m) => !current.includes(m));

  const row = (member: BoardMember) => {
    const { meetings, present } = member.presence;
    return (
      <li key={member.id} className="flex items-start justify-between gap-3 rounded-lg border p-3">
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium">
            {formatPerson(member.firstName, member.lastName)}
            {member.position && (
              <span className="ms-2 text-sm font-normal text-muted-foreground">{member.position}</span>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {member.endDate
              ? t("between", { start: dates.day(member.startDate), end: dates.day(member.endDate) })
              : t("since", { date: dates.day(member.startDate) })}
          </p>
          <p className="text-xs text-muted-foreground">
            {meetings === 0 ? t("noMeetingYet") : t("presence", { present, meetings })}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {meetings > 0 && (
            <Badge variant={present / meetings < 0.5 ? "destructive" : "secondary"}>
              {t("presenceRate", { rate: Math.round((present / meetings) * 100) })}
            </Badge>
          )}
          <Button
            size="icon"
            variant="ghost"
            aria-label={`${t("edit")} – ${formatPerson(member.firstName, member.lastName)}`}
            onClick={() => setEditing(member)}
          >
            <Pencil className="h-4 w-4" />
          </Button>
        </div>
      </li>
    );
  };

  return (
    <Card data-testid="board-members">
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2">
            <UsersRound className="h-5 w-5" />
            {t("title")}
          </CardTitle>
          <CardDescription>{t("hint")}</CardDescription>
        </div>
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus className="me-2 h-4 w-4" />
          {t("add")}
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {members.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="space-y-2">{current.map(row)}</ul>
        )}
        {former.length > 0 && (
          <details>
            <summary className="cursor-pointer text-sm text-muted-foreground">
              {t("former", { count: former.length })}
            </summary>
            <ul className="mt-2 space-y-2">{former.map(row)}</ul>
          </details>
        )}
      </CardContent>
      {editing && (
        <MemberDialog
          member={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await onChange();
          }}
        />
      )}
    </Card>
  );
}

function MemberDialog({
  member,
  onClose,
  onSaved,
}: {
  member: BoardMember | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations("boardMembers");
  const tCommon = useTranslations("common");
  const [form, setForm] = useState({
    firstName: member?.firstName ?? "",
    lastName: member?.lastName ?? "",
    position: member?.position ?? "",
    startDate: member?.startDate.slice(0, 10) ?? today(),
    endDate: member?.endDate?.slice(0, 10) ?? "",
    userId: member?.userId ?? NO_ACCOUNT,
  });
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const set = (field: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [field]: value }));
  const badDates = !!form.endDate && form.endDate < form.startDate;

  useEffect(() => {
    apiFetch<{ admins: Account[]; candidates: Account[] }>("/api/admins")
      .then(({ admins, candidates }) =>
        setAccounts(
          [...admins, ...candidates].sort((a, b) =>
            `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)
          )
        )
      )
      .catch(() => setAccounts([]));
  }, []);

  /** A linked account fills in the name, if not typed yet. */
  function link(userId: string) {
    const account = accounts.find((a) => a.id === userId);
    setForm((f) => ({
      ...f,
      userId,
      firstName: f.firstName || account?.firstName || "",
      lastName: f.lastName || account?.lastName || "",
    }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (badDates) return;
    setSaving(true);
    try {
      await apiFetch(member ? `/api/board-members/${member.id}` : "/api/board-members", {
        method: member ? "PUT" : "POST",
        body: JSON.stringify({
          ...form,
          position: form.position || null,
          endDate: form.endDate || null,
          userId: form.userId === NO_ACCOUNT ? null : form.userId,
        }),
      });
      await onSaved();
    } catch {
      // Announced by ApiFeedback; the dialog stays open.
    } finally {
      setSaving(false);
    }
  }

  const name = member ? formatPerson(member.firstName, member.lastName) : "";

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{member ? t("edit") : t("add")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="board-first-name">{t("firstName")}</Label>
              <Input id="board-first-name" required value={form.firstName} onChange={(e) => set("firstName")(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="board-last-name">{t("lastName")}</Label>
              <Input id="board-last-name" required value={form.lastName} onChange={(e) => set("lastName")(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="board-position">{t("position")}</Label>
            <Input
              id="board-position"
              placeholder={t("positionHint")}
              value={form.position}
              onChange={(e) => set("position")(e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="board-start">{t("startDate")}</Label>
              <Input id="board-start" type="date" required value={form.startDate} onChange={(e) => set("startDate")(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="board-end">{t("endDate")}</Label>
              <Input
                id="board-end"
                type="date"
                value={form.endDate}
                aria-describedby="board-end-hint"
                onChange={(e) => set("endDate")(e.target.value)}
              />
              <p id="board-end-hint" className={badDates ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
                {badDates ? t("endBeforeStart") : t("endDateHint")}
              </p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="board-account">{t("account")}</Label>
            <Select value={form.userId} onValueChange={link}>
              <SelectTrigger id="board-account">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_ACCOUNT}>{t("noAccount")}</SelectItem>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {formatPerson(a.firstName, a.lastName)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{t("accountHint")}</p>
          </div>
          {member && member.marked > 0 && <p className="text-xs text-muted-foreground">{t("inUse", { name })}</p>}
          <DialogFooter className="gap-2">
            {member && member.marked === 0 && (
              <Button type="button" variant="ghost" className="text-destructive sm:me-auto" onClick={() => setDeleting(true)}>
                <Trash2 className="me-2 h-4 w-4" />
                {t("delete")}
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onClose}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" disabled={saving || badDates}>
              {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </form>
        {member && (
          <ConfirmDialog
            open={deleting}
            onClose={() => setDeleting(false)}
            title={t("delete")}
            description={t("deleteConfirm", { name })}
            confirmLabel={t("delete")}
            onConfirm={async () => {
              await apiFetch(`/api/board-members/${member.id}`, { method: "DELETE" });
              await onSaved();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
