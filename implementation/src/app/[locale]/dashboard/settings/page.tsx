"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { Loader2, Plus } from "lucide-react";
import { CloseYearDialog } from "@/components/dashboard/close-year-dialog";
import { AdminsCard } from "@/components/dashboard/admins-card";
import { ClosuresCard } from "@/components/dashboard/closures-card";
import { DisciplinesCard } from "@/components/dashboard/disciplines-card";
import { EmailCard } from "@/components/dashboard/email-card";
import { JobsCard } from "@/components/dashboard/jobs-card";
import { LateToleranceCard } from "@/components/dashboard/late-tolerance-card";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoading } from "@/components/dashboard/page-loading";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { apiFetch } from "@/lib/dashboard-helpers";
import { RetentionInfo } from "@/components/dashboard/retention-info";
import { InstallCard } from "@/components/install/install-card";
import { PushPanel } from "@/components/install/push-panel";
import { ChangePasswordCard } from "@/components/auth/password-forms";

type UserProfile = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: string;
  locale: string;
  notifyPush: boolean;
  notifyEmail: boolean;
  courseReminderDays: number;
};

type SchoolYear = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  active: boolean;
  closedAt: string | null;
  purgedAt: string | null;
};


export default function SettingsPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("settings");
  const tCommon = useTranslations("common");
  const tAuth = useTranslations("auth");
  const tLayout = useTranslations("layout");
  const tSchool = useTranslations("schoolYear");

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [schoolYears, setSchoolYears] = useState<SchoolYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [yearForm, setYearForm] = useState({
    name: "",
    startDate: "",
    endDate: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const user = await apiFetch<UserProfile>("/api/users/me");
      setProfile(user);

      if (user.role === "ADMIN") {
        setSchoolYears(await apiFetch<SchoolYear[]>("/api/school-years"));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      const updated = await apiFetch<UserProfile>("/api/users/me", {
        method: "PUT",
        body: JSON.stringify({
          firstName: profile.firstName,
          lastName: profile.lastName,
          phone: profile.phone,
          locale: profile.locale,
          notifyPush: profile.notifyPush,
          notifyEmail: profile.notifyEmail,
          courseReminderDays: profile.courseReminderDays,
        }),
      });
      setProfile(updated);
      // Compared with the language on screen: the form already holds the new one.
      if (updated.locale !== locale) {
        router.replace("/dashboard/settings", { locale: updated.locale as "fr" | "en" | "tr" | "ar" | "ku" });
      }
    } finally {
      setSaving(false);
    }
  }


  async function addSchoolYear(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch("/api/school-years", {
      method: "POST",
      body: JSON.stringify(yearForm),
    });
    setYearForm({ name: "", startDate: "", endDate: "" });
    await reloadYears();
  }

  async function reloadYears() {
    setSchoolYears(await apiFetch<SchoolYear[]>("/api/school-years"));
  }

  if (loading || !profile) return <PageLoading />;

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} />

      <form onSubmit={saveProfile} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("profile")}</CardTitle>
            <CardDescription>{t("profileDescription")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{tAuth("firstName")}</Label>
                <Input
                  value={profile.firstName}
                  onChange={(e) =>
                    setProfile({ ...profile, firstName: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>{tAuth("lastName")}</Label>
                <Input
                  value={profile.lastName}
                  onChange={(e) =>
                    setProfile({ ...profile, lastName: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{tAuth("email")}</Label>
              <Input value={profile.email} disabled />
            </div>
            <div className="space-y-2">
              <Label>{tAuth("phone")}</Label>
              <Input
                value={profile.phone ?? ""}
                onChange={(e) =>
                  setProfile({ ...profile, phone: e.target.value })
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("notifications")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <Label htmlFor="push">{t("pushNotifications")}</Label>
              <Switch
                id="push"
                checked={profile.notifyPush}
                onCheckedChange={(v) =>
                  setProfile({ ...profile, notifyPush: v })
                }
              />
            </div>
            <PushPanel wanted={profile.notifyPush} />
            <div className="flex items-center justify-between">
              <Label htmlFor="email">{t("emailNotifications")}</Label>
              <Switch
                id="email"
                checked={profile.notifyEmail}
                onCheckedChange={(v) =>
                  setProfile({ ...profile, notifyEmail: v })
                }
              />
            </div>
            {(profile.role === "STUDENT" || profile.role === "PARENT") && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="course-reminder">{t("courseReminder")}</Label>
                <Select
                  value={String(profile.courseReminderDays)}
                  onValueChange={(v) => setProfile({ ...profile, courseReminderDays: Number(v) })}
                >
                  <SelectTrigger id="course-reminder" className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">{t("courseReminderOne")}</SelectItem>
                    <SelectItem value="2">{t("courseReminderTwo")}</SelectItem>
                    <SelectItem value="0">{t("courseReminderNone")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{tLayout("language")}</CardTitle>
          </CardHeader>
          <CardContent>
            <Select
              value={profile.locale}
              onValueChange={(v) => setProfile({ ...profile, locale: v })}
            >
              <SelectTrigger className="max-w-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="fr">Français</SelectItem>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="tr">Türkçe</SelectItem>
                <SelectItem value="ar">العربية</SelectItem>
                <SelectItem value="ku">کوردی</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
          {tCommon("save")}
        </Button>
      </form>

      <ChangePasswordCard />

      <InstallCard />

      {profile.role === "ADMIN" && (
        <>
          <Separator />

          <LateToleranceCard />

          <AdminsCard />
          <ClosuresCard />
          <JobsCard />
          <EmailCard />

          <Card>
            <CardHeader>
              <CardTitle>{tSchool("title")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {schoolYears.map((year) => (
                <div
                  key={year.id}
                  className="flex items-center justify-between rounded-lg border p-3"
                >
                  <div>
                    <p className="font-medium">
                      {year.name}
                      {year.active && (
                        <span className="ms-2 text-xs text-emerald-600">
                          ({tSchool("current")})
                        </span>
                      )}
                      {year.closedAt && (
                        <span className="ms-2 text-xs text-muted-foreground">
                          ({tSchool("closed")})
                        </span>
                      )}
                      {!year.active && !year.closedAt && (
                        <span className="ms-2 text-xs text-sky-700">
                          ({tSchool("prepared")})
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {year.startDate.slice(0, 10)} – {year.endDate.slice(0, 10)}
                    </p>
                    {year.closedAt && <RetentionInfo year={{ ...year, closedAt: year.closedAt }} />}
                  </div>
                  {year.active && (
                    <CloseYearDialog
                      year={year}
                      years={schoolYears}
                      onClosed={reloadYears}
                    />
                  )}
                </div>
              ))}

              <form onSubmit={addSchoolYear} className="space-y-3 border-t pt-4">
                <p className="font-medium">{tSchool("startNewYear")}</p>
                <p className="text-sm text-muted-foreground">{tSchool("newYearHint")}</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input
                    placeholder={tSchool("yearName")}
                    required
                    value={yearForm.name}
                    onChange={(e) =>
                      setYearForm({ ...yearForm, name: e.target.value })
                    }
                  />
                  <Input
                    type="date"
                    required
                    value={yearForm.startDate}
                    onChange={(e) =>
                      setYearForm({ ...yearForm, startDate: e.target.value })
                    }
                  />
                  <Input
                    type="date"
                    required
                    value={yearForm.endDate}
                    onChange={(e) =>
                      setYearForm({ ...yearForm, endDate: e.target.value })
                    }
                  />
                </div>
                <Button type="submit" size="sm">
                  <Plus className="me-2 h-4 w-4" />
                  {tSchool("startNewYear")}
                </Button>
              </form>
            </CardContent>
          </Card>

          <DisciplinesCard />
        </>
      )}
    </div>
  );
}
