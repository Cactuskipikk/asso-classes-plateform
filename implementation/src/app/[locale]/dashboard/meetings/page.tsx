"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { format } from "date-fns";
import { AlertCircle, CalendarDays, Loader2, Plus, Trash2, Users } from "lucide-react";
import { BoardMembersCard, type BoardMember } from "@/components/dashboard/board-members";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { DecisionItem, type Decision } from "@/components/dashboard/decision-item";
import { PageHeader } from "@/components/dashboard/page-header";
import { YearPicker, yearQuery } from "@/components/dashboard/year-picker";
import { PageLoading } from "@/components/dashboard/page-loading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { meetingRoster } from "@/lib/board";
import { apiFetch, formatPerson } from "@/lib/dashboard-helpers";
import { useDates } from "@/components/dashboard/use-dates";

type Meeting = {
  id: string;
  date: string;
  notes: string | null;
  attendances: Array<{
    memberId: string;
    present: boolean;
  }>;
  decisions: Decision[];
};

export default function MeetingsPage() {
  const dates = useDates();
  const t = useTranslations("meetings");
  const tCommon = useTranslations("common");
  const tBoard = useTranslations("boardMembers");

  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [members, setMembers] = useState<BoardMember[]>([]);
  const [selected, setSelected] = useState<Meeting | null>(null);
  const [attendanceMap, setAttendanceMap] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState("");
  const [decisionText, setDecisionText] = useState("");
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [meetingDate, setMeetingDate] = useState(
    format(new Date(), "yyyy-MM-dd")
  );

  const [yearId, setYearId] = useState("");
  // Due decisions of every year: one taken in June is reviewed in September.
  const [dueDecisions, setDueDecisions] = useState<
    Array<Decision & { boardMeeting: { date: string } }>
  >([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [meetingsData, membersData, dueData] = await Promise.all([
        apiFetch<Meeting[]>(`/api/meetings?${yearQuery(yearId)}`),
        apiFetch<BoardMember[]>(`/api/board-members?${yearQuery(yearId)}`),
        apiFetch<Array<Decision & { boardMeeting: { date: string } }>>("/api/decisions/due"),
      ]);
      setMeetings(meetingsData);
      setDueDecisions(dueData);
      setMembers(membersData);
    } finally {
      setLoading(false);
    }
  }, [yearId]);

  useEffect(() => {
    load();
  }, [load]);

  /** Only a meeting without decisions: the server says so otherwise. */
  async function deleteMeeting() {
    if (!selected) return;
    await apiFetch(`/api/meetings/${selected.id}`, { method: "DELETE" });
    setSelected(null);
    await load();
  }

  /** After a review: the lists and the open meeting. */
  async function refresh() {
    await load();
    if (selected) {
      setSelected(await apiFetch<Meeting>(`/api/meetings/${selected.id}`));
    }
  }

  // Those in office on the meeting's date, and anyone already marked (036).
  const roster = selected ? meetingRoster(members, selected) : [];

  function openMeeting(meeting: Meeting) {
    setSelected(meeting);
    setNotes(meeting.notes ?? "");
    const map: Record<string, boolean> = {};
    for (const m of meetingRoster(members, meeting)) {
      const att = meeting.attendances.find((a) => a.memberId === m.id);
      map[m.id] = att?.present ?? false;
    }
    setAttendanceMap(map);
  }

  async function saveMeeting() {
    if (!selected) return;
    setSaving(true);
    try {
      await apiFetch(`/api/meetings/${selected.id}`, {
        method: "PUT",
        body: JSON.stringify({ notes }),
      });
      await apiFetch(`/api/meetings/${selected.id}/attendances`, {
        method: "PUT",
        body: JSON.stringify({
          attendances: roster.map((m) => ({
            memberId: m.id,
            present: attendanceMap[m.id] ?? false,
          })),
        }),
      });
      await load();
      const updated = await apiFetch<Meeting>(`/api/meetings/${selected.id}`);
      setSelected(updated);
    } finally {
      setSaving(false);
    }
  }

  async function addDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    await apiFetch(`/api/meetings/${selected.id}/decisions`, {
      method: "POST",
      body: JSON.stringify({ description: decisionText }),
    });
    setDecisionText("");
    const updated = await apiFetch<Meeting>(`/api/meetings/${selected.id}`);
    setSelected(updated);
    await load();
  }

  async function handleAddMeeting(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/meetings", {
        method: "POST",
        body: JSON.stringify({ date: meetingDate }),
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
          <Button onClick={() => setDialogOpen(true)}>
            <Plus className="me-2 h-4 w-4" />
            {t("addMeeting")}
          </Button>
        }
      />

      <YearPicker value={yearId} onChange={setYearId} />

      {dueDecisions.length > 0 && (
        <Card className="border-amber-300 bg-amber-50/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-800">
              <AlertCircle className="h-5 w-5" />
              {t("decisionsDueReview")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {dueDecisions.map((d) => (
              <DecisionItem
                key={d.id}
                decision={d}
                meetingDate={d.boardMeeting.date}
                onChange={refresh}
              />
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          {meetings.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                {tCommon("noResults")}
              </CardContent>
            </Card>
          ) : (
            meetings.map((meeting) => (
              <Card
                key={meeting.id}
                className="cursor-pointer transition-shadow hover:shadow-md"
                onClick={() => openMeeting(meeting)}
              >
                <CardContent className="flex items-center justify-between p-4">
                  <div className="flex items-center gap-3">
                    <CalendarDays className="h-5 w-5 text-primary" />
                    <div>
                      <p className="font-medium">
                        {dates.long(meeting.date)}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {meeting.decisions.length} {t("decisions")}
                      </p>
                    </div>
                  </div>
                  <Badge variant="secondary" className="gap-1">
                    <Users className="h-3 w-3" />
                    {meeting.attendances.filter((a) => a.present).length}
                  </Badge>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        {selected && (
          <Card data-testid="meeting-detail">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>{dates.long(selected.date)}</CardTitle>
              {selected.decisions.length === 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => setDeleting(true)}
                >
                  <Trash2 className="me-2 h-4 w-4" />
                  {t("delete")}
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h4 className="mb-2 font-medium">{t("members")}</h4>
                <div className="space-y-2">
                  {roster.length === 0 && (
                    <p className="text-sm text-muted-foreground">{tBoard("noMembers")}</p>
                  )}
                  {roster.map((member) => (
                    <label
                      key={member.id}
                      className="flex items-center gap-3 rounded-lg border p-2"
                    >
                      <Checkbox
                        checked={attendanceMap[member.id] ?? false}
                        onCheckedChange={(checked) =>
                          setAttendanceMap({
                            ...attendanceMap,
                            [member.id]: checked === true,
                          })
                        }
                      />
                      <span className="text-sm">
                        {formatPerson(member.firstName, member.lastName)}
                        {member.position && (
                          <span className="ms-2 text-muted-foreground">{member.position}</span>
                        )}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t("notes")}</Label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>

              <Button onClick={saveMeeting} disabled={saving}>
                {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                {tCommon("save")}
              </Button>

              <div>
                <h4 className="mb-2 font-medium">{t("decisions")}</h4>
                <div className="mb-3 space-y-2">
                  {selected.decisions.map((d) => (
                    <DecisionItem key={d.id} decision={d} onChange={refresh} />
                  ))}
                </div>
                <form onSubmit={addDecision} className="flex gap-2">
                  <Input
                    required
                    placeholder={t("addDecision")}
                    value={decisionText}
                    onChange={(e) => setDecisionText(e.target.value)}
                  />
                  <Button type="submit" size="sm">
                    <Plus className="h-4 w-4" />
                  </Button>
                </form>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <BoardMembersCard members={members} onChange={load} />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("addMeeting")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddMeeting} className="space-y-4">
            <div className="space-y-2">
              <Label>{t("date")}</Label>
              <Input
                type="date"
                required
                value={meetingDate}
                onChange={(e) => setMeetingDate(e.target.value)}
              />
            </div>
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
        open={deleting && !!selected}
        onClose={() => setDeleting(false)}
        title={t("delete")}
        description={selected ? t("deleteConfirm", { date: dates.long(selected.date) }) : ""}
        confirmLabel={t("delete")}
        onConfirm={deleteMeeting}
      />
    </div>
  );
}
