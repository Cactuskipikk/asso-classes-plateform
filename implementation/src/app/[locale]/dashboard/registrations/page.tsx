"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { ErasureRequests } from "@/components/dashboard/erasure-requests";
import { ReEnrollmentOffice } from "@/components/dashboard/re-enrollment";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoading } from "@/components/dashboard/page-loading";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ageOn } from "@/lib/center-time";
import { quietFetch, formatPerson } from "@/lib/dashboard-helpers";
import { intlLocale } from "@/components/dashboard/use-dates";

type Child = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  gender: string | null;
  birthDate: string | null;
};

type Family = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  createdAt: string;
  children: Child[];
};

type ClassItem = {
  id: string;
  name: string;
  organizationType: string;
  ageMin: number | null;
  ageMax: number | null;
  schoolYear: { active: boolean };
};

export default function RegistrationsPage() {
  const t = useTranslations("registrations");
  const tCommon = useTranslations("common");
  const tSession = useTranslations("session");
  const tStudents = useTranslations("students");
  const locale = useLocale();

  const [families, setFamilies] = useState<Family[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<"" | "loadError" | "saveError">("");
  const [busy, setBusy] = useState("");
  const [rejecting, setRejecting] = useState<Family | null>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [familiesData, classesData] = await Promise.all([
        quietFetch<Family[]>("/api/registrations"),
        quietFetch<ClassItem[]>("/api/classes"),
      ]);
      setFamilies(familiesData);
      setClasses(classesData.filter((c) => c.schoolYear.active));
    } catch {
      setError("loadError");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function review(family: Family, body: unknown) {
    setBusy(family.id);
    setError("");
    try {
      await quietFetch(`/api/registrations/${family.id}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setRejecting(null);
      setReason("");
      await load();
      // Refreshes the number shown in the menu.
      window.dispatchEvent(new Event("registrations-changed"));
    } catch {
      setRejecting(null);
      await load();
      setError("saveError");
    } finally {
      setBusy("");
    }
  }

  if (loading) return <PageLoading />;

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} />

      <ErasureRequests />

      <ReEnrollmentOffice />

      {error && (
        <div role="alert" className="space-y-2 text-sm text-destructive">
          <p>{tSession(error)}</p>
          {error === "loadError" && (
            <Button variant="outline" size="sm" onClick={load}>
              {tSession("retry")}
            </Button>
          )}
        </div>
      )}

      {families.length === 0 && error !== "loadError" && (
        <p className="text-muted-foreground">{t("empty")}</p>
      )}

      {families.map((family) => {
        const name = formatPerson(family.firstName, family.lastName);
        const ready = family.children.every((c) => chosen[c.id]);

        return (
          <Card key={family.id} role="group" aria-label={name}>
            <CardHeader>
              <CardTitle className="text-lg">{name}</CardTitle>
              <div className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                <a href={`mailto:${family.email}`}>{family.email}</a>
                {family.phone && (
                  <a href={`tel:${family.phone.replace(/[^+\d]/g, "")}`} dir="ltr">
                    {family.phone}
                  </a>
                )}
                <span>{new Date(family.createdAt).toLocaleDateString(intlLocale(locale))}</span>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {family.children.map((child) => {
                const cls = classes.find((c) => c.id === chosen[child.id]);
                const age = child.birthDate
                  ? ageOn(child.birthDate, new Date())
                  : null;
                const outsideAgeRange =
                  cls?.organizationType === "BY_AGE" &&
                  age !== null &&
                  (age < (cls.ageMin ?? 0) || age > (cls.ageMax ?? 100));

                return (
                  <div key={child.id} className="space-y-2 rounded-lg border p-3">
                    <Label htmlFor={`class-${child.id}`}>
                      {formatPerson(child.firstName, child.lastName)}
                      {age !== null && ` · ${t("age", { age })}`}
                    </Label>
                    <p className="text-sm text-muted-foreground">{child.email}</p>
                    <Select
                      value={chosen[child.id] ?? ""}
                      onValueChange={(classId) =>
                        setChosen((prev) => ({ ...prev, [child.id]: classId }))
                      }
                    >
                      <SelectTrigger id={`class-${child.id}`}>
                        <SelectValue placeholder={tStudents("class")} />
                      </SelectTrigger>
                      <SelectContent>
                        {classes.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {outsideAgeRange && (
                      <p className="text-sm text-amber-700">
                        {t("outsideAgeRange", {
                          min: cls.ageMin ?? 0,
                          max: cls.ageMax ?? 100,
                        })}
                      </p>
                    )}
                  </div>
                );
              })}
              <div className="flex gap-2">
                <Button
                  disabled={!ready || busy !== ""}
                  onClick={() =>
                    review(family, {
                      decision: "APPROVE",
                      children: family.children.map((c) => ({
                        id: c.id,
                        classId: chosen[c.id],
                      })),
                    })
                  }
                >
                  {busy === family.id && (
                    <Loader2 className="me-2 h-4 w-4 animate-spin" />
                  )}
                  {t("approve")}
                </Button>
                <Button
                  variant="outline"
                  disabled={busy !== ""}
                  onClick={() => setRejecting(family)}
                >
                  {t("reject")}
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}

      <Dialog open={!!rejecting} onOpenChange={() => setRejecting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("reject")}
              {rejecting &&
                ` · ${formatPerson(rejecting.firstName, rejecting.lastName)}`}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reason">{t("reason")}</Label>
            <Textarea
              id="reason"
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRejecting(null)}>
              {tCommon("cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={!reason.trim() || busy !== ""}
              onClick={() =>
                rejecting && review(rejecting, { decision: "REJECT", reason })
              }
            >
              {t("confirmReject")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
