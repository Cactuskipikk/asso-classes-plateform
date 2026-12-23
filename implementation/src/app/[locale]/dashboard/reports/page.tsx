"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Download, FileSpreadsheet, Presentation } from "lucide-react";
import { PageHeader } from "@/components/dashboard/page-header";
import { YearPicker, yearQuery } from "@/components/dashboard/year-picker";
import { PageLoading } from "@/components/dashboard/page-loading";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiFetch } from "@/lib/dashboard-helpers";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { intlLocale } from "@/components/dashboard/use-dates";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Totals = {
  sessionsHeld: number;
  presences: number;
  studentHours: number;
  teacherHours: number;
};

type ReportData = {
  totals: Totals | null;
  attendanceByMonth: Array<{ month: string; rate: number }>;
  hoursPerTeacher: Array<{ name: string; hours: number }>;
  studentsPerClass: Array<{ name: string; value: number }>;
};

const PIE_COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];

export default function ReportsPage() {
  const t = useTranslations("reports");
  const tDashboard = useTranslations("dashboard");
  const locale = useLocale();
  const number = (value: number) =>
    value.toLocaleString(intlLocale(locale), { maximumFractionDigits: 1 });
  const monthLabel = (key: string) =>
    new Date(`${key}-15T12:00:00Z`).toLocaleDateString(intlLocale(locale), {
      month: "short",
      timeZone: "UTC",
    });

  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  const [yearId, setYearId] = useState("");
  const [discipline, setDiscipline] = useState("");
  const [disciplines, setDisciplines] = useState<Array<{ id: string; name: string }>>([]);
  // The same year and discipline on screen and in both exports (055).
  const year = [yearQuery(yearId), discipline && `discipline=${encodeURIComponent(discipline)}`]
    .filter(Boolean)
    .join("&");

  useEffect(() => {
    apiFetch<Array<{ id: string; name: string }>>("/api/disciplines").then(setDisciplines);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const reportData = await apiFetch<ReportData>(`/api/reports?${year}`);
      setData(reportData);
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    load();
  }, [load]);

  function exportFile(url: string, filename: string) {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  if (loading) return <PageLoading />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => exportFile(`/api/exports/excel?${year}`, "mustafa-report.xlsx")}
            >
              <FileSpreadsheet className="me-2 h-4 w-4" />
              {t("exportExcel")}
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                exportFile(`/api/exports/powerpoint?${year}`, "mustafa-report.pptx")
              }
            >
              <Presentation className="me-2 h-4 w-4" />
              {t("exportPowerPoint")}
            </Button>
          </div>
        }
      />

      <YearPicker value={yearId} onChange={setYearId} />

      <div className="flex items-center gap-2">
        <Label htmlFor="report-discipline" className="shrink-0">
          {t("discipline")}
        </Label>
        <Select value={discipline || "all"} onValueChange={(v) => setDiscipline(v === "all" ? "" : v)}>
          <SelectTrigger id="report-discipline" className="w-[220px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("allDisciplines")}</SelectItem>
            {disciplines.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.name}
              </SelectItem>
            ))}
            <SelectItem value="collective">{t("collectiveCourses")}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {data?.totals && (
        <section aria-label={t("title")} className="space-y-2">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(
              [
                ["sessionsHeld", data.totals.sessionsHeld],
                ["presences", data.totals.presences],
                ["studentHoursTotal", data.totals.studentHours],
                ["teacherHoursTotal", data.totals.teacherHours],
              ] as const
            ).map(([key, value]) => (
              <Card key={key}>
                <CardContent className="p-4">
                  <p className="text-sm text-muted-foreground">{t(key)}</p>
                  <p className="text-2xl font-bold" data-testid={`total-${key}`}>
                    {number(value)}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t("hoursNote")}</p>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t("attendanceReport")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={(data?.attendanceByMonth ?? []).map((m) => ({ ...m, label: monthLabel(m.month) }))}
                >
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v: number) => [`${v}%`, tDashboard("attendanceRate")]} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="rate"
                    stroke="#6366f1"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    name={tDashboard("attendanceRate")}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("teacherHours")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.hoursPerTeacher ?? []}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar
                    dataKey="hours"
                    name={t("teacherHoursTotal")}
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("studentsPerClass")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data?.studentsPerClass ?? []}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={90}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {(data?.studentsPerClass ?? []).map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-dashed">
        <CardContent className="flex items-center gap-3 p-4 text-sm text-muted-foreground">
          <Download className="h-4 w-4" />
          {t("exportHint")}
        </CardContent>
      </Card>
    </div>
  );
}
