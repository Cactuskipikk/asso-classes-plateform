import { NextResponse } from "next/server";
import PptxGenJS from "pptxgenjs";
import { auth } from "@/lib/auth";
import { association } from "@/lib/association";
import { centerDateKey } from "@/lib/center-time";
import { buildYearReport, type CourseLine, reportFilter, type YearReport, totalLines } from "@/lib/reports";
import { viewedYearId } from "@/lib/school-year";
import {
  badRequest,
  forbidden,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";

/**
 * A 16:9 slide is 10 × 5.625 inches: this many rows of 0.3 inch fit under the
 * title, the header included. Course names may take two lines: fewer rows.
 */
const ROWS_PER_SLIDE = 14;
const ROWS_WITH_COURSE_NAMES = 9;
/** Columns of courses per slide in the weekly table. */
const COURSES_PER_SLIDE = 6;

const COLORS = { title: "1a365d", text: "4a5568", header: "e2e8f0", border: "cbd5e0", bar: "2b6cb0" };
const DAYS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];

const number = (value: number) =>
  value.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

/** "2026-09" → "sept. 2026" */
const monthLabel = (key: string) =>
  new Date(`${key}-15T12:00:00Z`).toLocaleDateString("fr-FR", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/** "2026-09-07" → "07/09" */
const weekLabel = (monday: string) => `${monday.slice(8, 10)}/${monday.slice(5, 7)}`;

const courseLabel = (course: CourseLine) =>
  `${course.className ?? "Cours collectif"} (${DAYS[course.dayOfWeek]} ${course.startTime})`;

function chunks<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result.length > 0 ? result : [[]];
}

type Cell = PptxGenJS.TableCell;
const cell = (text: string | number, bold = false): Cell => ({
  text: typeof text === "number" ? number(text) : text,
  options: bold ? { bold: true } : {},
});
const header = (text: string): Cell => ({ text, options: { bold: true, fill: { color: COLORS.header } } });

function addTitle(slide: PptxGenJS.Slide, title: string, part?: [number, number]) {
  const suffix = part && part[1] > 1 ? ` (${part[0]}/${part[1]})` : "";
  slide.addText(`${title}${suffix}`, {
    x: 0.4,
    y: 0.2,
    w: 9.2,
    h: 0.55,
    fontSize: 22,
    bold: true,
    color: COLORS.title,
  });
}

/** A table spread over as many slides as needed, its header repeated. */
function addTableSlides(
  pptx: PptxGenJS,
  title: string,
  headers: string[],
  rows: Cell[][],
  colW: number[],
  rowsPerSlide = ROWS_PER_SLIDE
) {
  const pages = chunks(rows, rowsPerSlide);
  pages.forEach((page, i) => {
    const slide = pptx.addSlide();
    addTitle(slide, title, [i + 1, pages.length]);
    const body = page.length > 0 ? page : [[cell("Aucune donnée"), ...headers.slice(1).map(() => cell("-"))]];
    slide.addTable([headers.map(header), ...body], {
      x: 0.3,
      y: 0.9,
      colW,
      rowH: 0.3,
      fontSize: 9,
      valign: "middle",
      border: { type: "solid", pt: 0.5, color: COLORS.border },
    });
  });
}

function addBarChart(pptx: PptxGenJS, title: string, labels: string[], values: number[], unit: string) {
  const slide = pptx.addSlide();
  addTitle(slide, title);
  if (values.every((v) => v === 0)) {
    slide.addText("Aucune donnée", { x: 0.4, y: 1.2, w: 9, h: 0.5, fontSize: 14, color: COLORS.text });
    return;
  }
  slide.addChart(pptx.ChartType.bar, [{ name: unit, labels, values }], {
    x: 0.4,
    y: 0.9,
    w: 9.2,
    h: 4.5,
    barDir: "col",
    chartColors: [COLORS.bar],
    showValue: true,
    dataLabelFontSize: 9,
    catAxisLabelFontSize: 9,
    valAxisLabelFontSize: 9,
    showLegend: false,
  });
}

function buildPresentation(report: YearReport) {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_16x9";
  pptx.author = association.name ?? "Association";
  pptx.title = `Rapport ${report.year.name}`;

  const title = pptx.addSlide();
  title.addText(`${association.name ?? "Rapport annuel"}`, {
    x: 0.5, y: 1.4, w: 9, h: 1, fontSize: 32, bold: true, color: COLORS.title, align: "center",
  });
  title.addText(`Année scolaire ${report.year.name}${report.part ? ` · ${report.part}` : ""}`, {
    x: 0.5, y: 2.5, w: 9, h: 0.6, fontSize: 20, color: COLORS.text, align: "center",
  });
  const [y, m, d] = centerDateKey(new Date()).split("-");
  title.addText(`Généré le ${d}/${m}/${y}`, {
    x: 0.5, y: 3.2, w: 9, h: 0.5, fontSize: 14, color: "718096", align: "center",
  });

  // The totals, identical to the screen and the Excel file.
  addTableSlides(
    pptx,
    "Synthèse de l'année",
    ["Indicateur", "Total"],
    totalLines(report).map(([label, value]) => [cell(label), cell(value, true)]),
    [6, 2]
  );

  // 1. Attendance: presences per course, per month and per week.
  const monthLabels = report.months.map(monthLabel);
  addBarChart(
    pptx,
    "Fréquentation du centre par mois (élèves présents)",
    monthLabels,
    report.months.map((_, i) => report.attendance.reduce((sum, c) => sum + c.months[i], 0)),
    "Présents"
  );
  const monthCol = Math.min(0.62, 6.6 / Math.max(1, report.months.length));
  addTableSlides(
    pptx,
    "Élèves présents par cours et par mois",
    ["Cours", ...monthLabels, "Total"],
    report.attendance.map((line) => [
      cell(courseLabel(line.course)),
      ...line.months.map((v) => cell(v)),
      cell(line.months.reduce((a, b) => a + b, 0), true),
    ]),
    [2.3, ...report.months.map(() => monthCol), 0.6],
    ROWS_WITH_COURSE_NAMES
  );

  addBarChart(
    pptx,
    "Fréquentation du centre par semaine (élèves présents)",
    report.weeks.map(weekLabel),
    report.weeks.map((_, i) => report.attendance.reduce((sum, c) => sum + c.weeks[i], 0)),
    "Présents"
  );
  for (const group of chunks(report.attendance, COURSES_PER_SLIDE)) {
    addTableSlides(
      pptx,
      "Élèves présents par cours et par semaine",
      ["Semaine du", ...group.map((line) => courseLabel(line.course))],
      report.weeks.map((week, i) => [cell(weekLabel(week)), ...group.map((line) => cell(line.weeks[i]))]),
      [1.1, ...group.map(() => 8.2 / Math.max(1, group.length))],
      ROWS_PER_SLIDE - 2
    );
  }

  // 2. Each student over the year, those who never came included.
  addTableSlides(
    pptx,
    "Cours suivis et heures par élève",
    ["Élève", "Classe", "Cours suivis", "Heures"],
    report.students.map((s) => [cell(s.name), cell(s.className ?? "-"), cell(s.courses), cell(s.hours)]),
    [3.6, 2.8, 1.5, 1.5]
  );

  // 3. Hours given each month, by whoever gave the course.
  addTableSlides(
    pptx,
    "Heures de cours par professeur et par mois",
    ["Professeur", ...monthLabels, "Total"],
    report.teachers.map((t) => [cell(t.name), ...t.months.map((v) => cell(v)), cell(t.total, true)]),
    [2.3, ...report.months.map(() => monthCol), 0.6]
  );

  return pptx;
}

export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const searchParams = new URL(request.url).searchParams;
    const schoolYearId = await viewedYearId(searchParams);
    if (!schoolYearId) return badRequest("No active school year found");

    const report = await buildYearReport(schoolYearId, reportFilter(searchParams));
    const buffer = (await buildPresentation(report).write({ outputType: "nodebuffer" })) as Buffer;
    const part = report.part ? `-${report.part}` : "";
    const filename = `rapport-${report.year.name}${part}-${centerDateKey(new Date())}.pptx`.replace(
      /[^\w.-]/g,
      "-"
    );

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return serverError(error);
  }
}
