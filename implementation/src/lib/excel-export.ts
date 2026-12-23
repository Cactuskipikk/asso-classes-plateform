import ExcelJS from "exceljs";
import { centerDateKey, centerTime } from "@/lib/center-time";
import { prisma } from "@/lib/prisma";
import {
  buildYearReport,
  coursesWhere,
  durationHours,
  type ReportFilter,
  totalLines,
} from "@/lib/reports";

/**
 * The raw data of one school year (§4.12), in French, with real numbers and
 * dates. Every sheet covers the same year, and the totals are those of the
 * Reports page and the PowerPoint (040).
 */

const COLLECTIVE = "Cours collectif";
const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const ATTENDANCE: Record<string, string> = { PRESENT: "Présent", LATE: "En retard", ABSENT: "Absent" };
const SESSION: Record<string, string> = { SCHEDULED: "Prévue", COMPLETED: "Effectuée", CANCELLED: "Annulée" };
const PAYMENT: Record<string, string> = { NORMAL: "Normal", REDUCED: "Réduit", FREE: "Gratuit" };
const LEVEL: Record<string, string> = {
  ACQUIRED: "Acquis",
  IN_PROGRESS: "En cours",
  LEARNING: "En apprentissage",
};
const TEACHER: Record<string, string> = { TITULAR: "Titulaire", SUBSTITUTE: "Suppléant" };
const GENDER: Record<string, string> = { M: "Garçon", F: "Fille" };
const ATTENDED = new Set(["PRESENT", "LATE"]);

/**
 * A text typed by someone, made harmless: a spreadsheet must not read
 * "=…", "+…", "-…" or "@…" as a formula once copied or saved as CSV.
 */
export function safeText(value: string | null | undefined) {
  const text = value ?? "";
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

/** A day at the centre as a date cell, without any time-zone shift. */
const day = (date: Date) => new Date(`${centerDateKey(date)}T00:00:00Z`);
const yesNo = (value: boolean) => (value ? "Oui" : "Non");
const person = (p: { firstName: string; lastName: string } | null | undefined) =>
  p ? safeText(`${p.firstName} ${p.lastName}`) : "";

type Column = { header: string; key: string; width: number; style?: Partial<ExcelJS.Style> };
const DATE = { numFmt: "dd/mm/yyyy" };
const HOURS = { numFmt: "0.00" };
const EUROS = { numFmt: '#,##0.00 "€"' };

function sheet(workbook: ExcelJS.Workbook, name: string, columns: Column[]) {
  const ws = workbook.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = columns;
  ws.getRow(1).font = { bold: true };
  return ws;
}

export async function buildWorkbook(schoolYearId: string, filter: ReportFilter = {}) {
  const year = await prisma.schoolYear.findUniqueOrThrow({ where: { id: schoolYearId } });
  const coursesOfPart = { schoolYearId, ...coursesWhere(filter) };
  const inYear = { courseSchedule: coursesOfPart };
  const report = await buildYearReport(schoolYearId, filter);
  // A discipline or the collective courses: only the students of that part.
  const filtered = !!(filter.disciplineId || filter.collective);
  const reportStudents = report.students.map((s) => s.id);

  const [students, courses, sessions, teachers, payments] = await Promise.all([
    // Everyone who was a student this year, even deactivated since.
    prisma.user.findMany({
      where: {
        role: "STUDENT",
        OR: filtered
          ? [{ id: { in: reportStudents } }]
          : [
              { class: { schoolYearId } },
              { studentYears: { some: { schoolYearId } } },
              { attendances: { some: { courseSession: inYear } } },
              { payments: { some: { schoolYearId } } },
              { progressItems: { some: { schoolYearId } } },
            ],
      },
      include: {
        parent: { select: { firstName: true, lastName: true, email: true, phone: true } },
        class: { include: { discipline: true } },
        studentYears: { where: { schoolYearId }, include: { class: { include: { discipline: true } } } },
        progressItems: { where: { schoolYearId }, orderBy: { order: "asc" } },
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
    prisma.courseSchedule.findMany({
      where: coursesOfPart,
      include: {
        class: { include: { discipline: true } },
        room: true,
        teacher: { select: { firstName: true, lastName: true } },
      },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    }),
    prisma.courseSession.findMany({
      where: inYear,
      include: {
        courseSchedule: {
          include: { class: true, teacher: { select: { firstName: true, lastName: true } } },
        },
        substitute: { select: { firstName: true, lastName: true } },
        checkInBy: { select: { firstName: true, lastName: true } },
        attendances: {
          include: { student: { select: { firstName: true, lastName: true } } },
          orderBy: { student: { lastName: "asc" } },
        },
      },
      orderBy: { date: "asc" },
    }),
    prisma.user.findMany({
      where: {
        role: "TEACHER",
        OR: [{ active: true }, { id: { in: report.teachers.map((t) => t.id) } }],
      },
      select: { id: true, firstName: true, lastName: true, email: true, phone: true, teacherType: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
    // Accounting records: erased children keep the names frozen at erasure.
    prisma.payment.findMany({
      where: { schoolYearId, ...(filtered ? { studentId: { in: reportStudents } } : {}) },
      include: {
        student: {
          select: { firstName: true, lastName: true, parent: { select: { firstName: true, lastName: true } } },
        },
      },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    }),
  ]);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Mustafa Edu";
  workbook.created = new Date();

  const summary = sheet(workbook, "Synthèse", [
    { header: "Indicateur", key: "label", width: 34 },
    { header: "Total", key: "value", width: 14, style: { numFmt: "0.##" } },
  ]);
  summary.addRow({ label: "Année scolaire", value: year.name });
  for (const [label, value] of totalLines(report)) summary.addRow({ label, value });

  const totals = new Map(report.students.map((s) => [s.id, s]));
  const studentSheet = sheet(workbook, "Élèves", [
    { header: "Identifiant", key: "id", width: 28 },
    { header: "Prénom", key: "firstName", width: 18 },
    { header: "Nom", key: "lastName", width: 18 },
    { header: "Email", key: "email", width: 30 },
    { header: "Genre", key: "gender", width: 10 },
    { header: "Date de naissance", key: "birthDate", width: 16, style: DATE },
    { header: "Classe", key: "className", width: 25 },
    { header: "Discipline", key: "discipline", width: 25 },
    { header: "Parent", key: "parent", width: 25 },
    { header: "Email du parent", key: "parentEmail", width: 30 },
    { header: "Téléphone du parent", key: "parentPhone", width: 18 },
    { header: "Actif", key: "active", width: 8 },
    { header: "Cours suivis", key: "courses", width: 12 },
    { header: "Heures suivies", key: "hours", width: 14, style: HOURS },
  ]);
  for (const s of students) {
    // A closed year shows the class the student was in at the time.
    const cls = s.studentYears[0]?.class ?? (s.class?.schoolYearId === schoolYearId ? s.class : null);
    studentSheet.addRow({
      id: s.id,
      firstName: safeText(s.firstName),
      lastName: safeText(s.lastName),
      email: safeText(s.email),
      gender: s.gender ? (GENDER[s.gender] ?? s.gender) : "",
      birthDate: s.birthDate ? day(s.birthDate) : null,
      className: safeText(cls?.name),
      discipline: safeText(cls?.discipline.name),
      parent: person(s.parent),
      parentEmail: safeText(s.parent?.email),
      parentPhone: safeText(s.parent?.phone),
      active: yesNo(s.active),
      courses: totals.get(s.id)?.courses ?? 0,
      hours: totals.get(s.id)?.hours ?? 0,
    });
  }

  const courseName = (course: { class: { name: string } | null }) =>
    course.class ? safeText(course.class.name) : COLLECTIVE;

  const courseSheet = sheet(workbook, "Cours", [
    { header: "Cours", key: "course", width: 25 },
    { header: "Discipline", key: "discipline", width: 25 },
    { header: "Jour", key: "day", width: 12 },
    { header: "Début", key: "start", width: 8 },
    { header: "Fin", key: "end", width: 8 },
    { header: "Durée (h)", key: "hours", width: 10, style: HOURS },
    { header: "Salle", key: "room", width: 18 },
    { header: "Professeur", key: "teacher", width: 25 },
    { header: "Actif", key: "active", width: 8 },
  ]);
  for (const c of courses) {
    courseSheet.addRow({
      course: courseName(c),
      discipline: safeText(c.class?.discipline.name),
      day: DAYS[c.dayOfWeek],
      start: c.startTime,
      end: c.endTime,
      hours: durationHours(c.startTime, c.endTime),
      room: safeText(c.room.name),
      teacher: person(c.teacher),
      active: yesNo(c.active),
    });
  }

  const sessionSheet = sheet(workbook, "Séances", [
    { header: "Date", key: "date", width: 12, style: DATE },
    { header: "Cours", key: "course", width: 25 },
    { header: "Début", key: "start", width: 8 },
    { header: "Professeur prévu", key: "teacher", width: 25 },
    { header: "Remplaçant", key: "substitute", width: 25 },
    { header: "Statut", key: "status", width: 12 },
    { header: "Tenue", key: "held", width: 8 },
    { header: "Motif d'annulation", key: "reason", width: 30 },
    { header: "Présents", key: "present", width: 10 },
    { header: "Durée (h)", key: "hours", width: 10, style: HOURS },
  ]);
  const attendanceSheet = sheet(workbook, "Présences", [
    { header: "Date", key: "date", width: 12, style: DATE },
    { header: "Élève", key: "student", width: 25 },
    { header: "Cours", key: "course", width: 25 },
    { header: "Statut", key: "status", width: 12 },
    { header: "Heures suivies", key: "hours", width: 14, style: HOURS },
  ]);
  const arrivalSheet = sheet(workbook, "Arrivées des professeurs", [
    { header: "Date", key: "date", width: 12, style: DATE },
    { header: "Professeur", key: "teacher", width: 25 },
    { header: "Cours", key: "course", width: 25 },
    { header: "Début du cours", key: "start", width: 14 },
    { header: "Arrivée", key: "arrival", width: 10 },
    { header: "Minutes de retard", key: "late", width: 16 },
  ]);

  for (const s of sessions) {
    const course = s.courseSchedule;
    const hours = durationHours(course.startTime, course.endTime);
    // As in the report: not cancelled, and closed, badged or with a register.
    const held =
      s.status !== "CANCELLED" && (s.status === "COMPLETED" || !!s.checkInAt || s.attendances.length > 0);
    sessionSheet.addRow({
      date: day(s.date),
      course: courseName(course),
      start: course.startTime,
      teacher: person(course.teacher),
      substitute: person(s.substitute),
      status: SESSION[s.status] ?? s.status,
      held: yesNo(held),
      reason: safeText(s.cancelReason),
      present: s.attendances.filter((a) => ATTENDED.has(a.status)).length,
      hours: held ? hours : 0,
    });
    if (held) {
      for (const a of s.attendances) {
        attendanceSheet.addRow({
          date: day(s.date),
          student: person(a.student),
          course: courseName(course),
          status: ATTENDANCE[a.status] ?? a.status,
          hours: ATTENDED.has(a.status) ? hours : 0,
        });
      }
    }
    if (s.checkInAt) {
      arrivalSheet.addRow({
        date: day(s.date),
        teacher: person(s.checkInBy),
        course: courseName(course),
        start: course.startTime,
        arrival: centerTime(s.checkInAt),
        late: s.lateMinutes,
      });
    }
  }

  const monthLabel = (key: string) =>
    new Date(`${key}-15T12:00:00Z`).toLocaleDateString("fr-FR", { month: "short", year: "numeric" });
  const hours = new Map(report.teachers.map((t) => [t.id, t]));
  const teacherSheet = sheet(workbook, "Professeurs", [
    { header: "Professeur", key: "name", width: 25 },
    { header: "Email", key: "email", width: 30 },
    { header: "Téléphone", key: "phone", width: 16 },
    { header: "Type", key: "type", width: 12 },
    ...report.months.map((m, i) => ({ header: monthLabel(m), key: `m${i}`, width: 11, style: HOURS })),
    { header: "Heures données", key: "total", width: 15, style: HOURS },
  ]);
  for (const t of teachers) {
    const given = hours.get(t.id);
    teacherSheet.addRow({
      name: person(t),
      email: safeText(t.email),
      phone: safeText(t.phone),
      type: t.teacherType ? (TEACHER[t.teacherType] ?? t.teacherType) : "",
      ...Object.fromEntries(report.months.map((_, i) => [`m${i}`, given?.months[i] ?? 0])),
      total: given?.total ?? 0,
    });
  }

  const paymentSheet = sheet(workbook, "Paiements", [
    { header: "Date", key: "date", width: 12, style: DATE },
    { header: "Élève", key: "student", width: 25 },
    { header: "Payeur", key: "payer", width: 25 },
    { header: "Montant", key: "amount", width: 12, style: EUROS },
    { header: "Type", key: "type", width: 10 },
    { header: "Notes", key: "notes", width: 40 },
  ]);
  for (const p of payments) {
    paymentSheet.addRow({
      date: day(p.date),
      student: p.studentName ? safeText(p.studentName) : person(p.student),
      payer: p.payerName ? safeText(p.payerName) : person(p.student.parent),
      amount: p.amount,
      type: PAYMENT[p.type] ?? p.type,
      notes: safeText(p.notes),
    });
  }

  const progressSheet = sheet(workbook, "Progression", [
    { header: "Élève", key: "student", width: 25 },
    { header: "Objectif", key: "title", width: 40 },
    { header: "Niveau", key: "level", width: 18 },
    { header: "Ordre", key: "order", width: 8 },
    { header: "Validé le", key: "validatedAt", width: 12, style: DATE },
  ]);
  for (const s of students) {
    for (const item of s.progressItems) {
      progressSheet.addRow({
        student: person(s),
        title: safeText(item.title),
        level: LEVEL[item.level] ?? item.level,
        order: item.order,
        validatedAt: item.validatedAt ? day(item.validatedAt) : null,
      });
    }
  }

  return { workbook, year, part: report.part };
}
