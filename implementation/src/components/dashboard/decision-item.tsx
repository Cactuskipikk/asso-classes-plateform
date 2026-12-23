"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Loader2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/dashboard-helpers";
import { useDates } from "@/components/dashboard/use-dates";

export type Decision = {
  id: string;
  description: string;
  reviewDate: string;
  applied: boolean | null;
  notAppliedReason: string | null;
  reviewedAt: string | null;
};

/** A board decision, its 3-month review, and the buttons to record it. */
export function DecisionItem({
  decision,
  meetingDate,
  onChange,
}: {
  decision: Decision;
  /** Shown when the decision is listed outside its meeting. */
  meetingDate?: string;
  onChange: () => void;
}) {
  const t = useTranslations("meetings");
  const dates = useDates();
  const tCommon = useTranslations("common");
  const [editing, setEditing] = useState(false);
  const [askReason, setAskReason] = useState(false);
  const [reason, setReason] = useState(decision.notAppliedReason ?? "");
  const [saving, setSaving] = useState(false);

  const reviewed = decision.applied !== null;
  const showButtons = !reviewed || editing;

  async function review(body: Record<string, unknown>) {
    setSaving(true);
    try {
      await apiFetch(`/api/decisions/${decision.id}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      setEditing(false);
      setAskReason(false);
      onChange();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2 rounded-lg border bg-white p-3 text-sm" data-testid="decision">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 whitespace-pre-wrap">{decision.description}</p>
        {decision.applied === true && (
          <Badge className="bg-green-100 text-green-800 hover:bg-green-100">{t("applied")}</Badge>
        )}
        {decision.applied === false && (
          <Badge className="bg-red-100 text-red-800 hover:bg-red-100">{t("notApplied")}</Badge>
        )}
        {!reviewed && <Badge variant="secondary">{t("notReviewed")}</Badge>}
      </div>

      <p className="text-muted-foreground">
        {meetingDate && <>{t("meetingOf", { date: dates.day(meetingDate) })} · </>}
        {reviewed && decision.reviewedAt
          ? t("reviewedOn", { date: dates.day(decision.reviewedAt) })
          : `${t("reviewDate")}: ${dates.day(decision.reviewDate)}`}
      </p>

      {decision.applied === false && decision.notAppliedReason && !editing && (
        <p>
          <span className="font-medium">{t("reason")}: </span>
          {decision.notAppliedReason}
        </p>
      )}

      {showButtons && !askReason && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={saving} onClick={() => review({ applied: true })}>
            <Check className="me-1 h-4 w-4" />
            {t("applied")}
          </Button>
          <Button size="sm" variant="outline" disabled={saving} onClick={() => setAskReason(true)}>
            <X className="me-1 h-4 w-4" />
            {t("notApplied")}
          </Button>
          {editing && (
            <>
              <Button size="sm" variant="ghost" disabled={saving} onClick={() => review({ applied: null })}>
                {t("undoReview")}
              </Button>
              <Button size="sm" variant="ghost" disabled={saving} onClick={() => setEditing(false)}>
                {tCommon("cancel")}
              </Button>
            </>
          )}
        </div>
      )}

      {askReason && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            review({ applied: false, notAppliedReason: reason });
          }}
        >
          <label className="block space-y-1">
            <span className="font-medium">{t("reason")}</span>
            <Textarea
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("reasonRequired")}
            />
          </label>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={saving || reason.trim() === ""}>
              {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {tCommon("save")}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAskReason(false)}>
              {tCommon("cancel")}
            </Button>
          </div>
        </form>
      )}

      {reviewed && !editing && (
        <Button size="sm" variant="link" className="h-auto p-0" onClick={() => setEditing(true)}>
          {t("editReview")}
        </Button>
      )}
    </div>
  );
}
