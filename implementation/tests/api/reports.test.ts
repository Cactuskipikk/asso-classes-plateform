import ExcelJS from "exceljs";
import JSZip from "jszip";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as excel from "@/app/api/exports/excel/route";
import * as powerpoint from "@/app/api/exports/powerpoint/route";
import * as reportsRoute from "@/app/api/reports/route";
import { prisma } from "@/lib/prisma";
import { buildYearReport, schoolMonths } from "@/lib/reports";
import { call, signInAs } from "../support/api";
import { createSchool, createUser, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
});

/** Sessions are stored at noon, centre time; both courses last 1.5 hours. */
async function session(
  courseScheduleId: string,
  day: string,
  data: { status?: string; substituteId?: string; checkInAt?: Date } = {},
  register: Array<[string, string]> = []
) {
  const created = await prisma.courseSession.create({
    data: { courseScheduleId, date: new Date(`${day}T11:00:00Z`), ...data },
  });
  for (const [studentId, status] of register) {
    await prisma.attendance.create({ data: { courseSessionId: created.id, studentId, status } });
  }
  return created;
}

describe("the year report", () => {
  it("matches figures computed by hand", async () => {
    const a = school.a;
    const b = school.b;
    const newcomer = await createUser("STUDENT", { classId: a.cls.id });
    await session(a.course.id, "2026-09-12", { status: "COMPLETED" }, [[a.student.id, "PRESENT"]]);
    // Given by the substitute; the student was absent.
    await session(a.course.id, "2026-09-19", { substituteId: school.substitute.id }, [
      [a.student.id, "ABSENT"],
    ]);
    // Cancelled, even with a register: not counted.
    await session(a.course.id, "2026-10-03", { status: "CANCELLED" }, [[a.student.id, "PRESENT"]]);
    // Planned only: not counted.
    await session(a.course.id, "2026-10-10");
    // Badged by the teacher; a late student is present.
    await session(b.course.id, "2026-10-10", { checkInAt: new Date("2026-10-10T07:02:00Z") }, [
      [b.student.id, "LATE"],
    ]);

    const report = await buildYearReport(school.year.id);
    expect(report.months).toEqual(schoolMonths(school.year.startDate, school.year.endDate));
    expect(report.months).toHaveLength(10);
    expect(report.months[0]).toBe("2026-09");
    expect(report.weeks).toEqual(["2026-09-07", "2026-09-14", "2026-10-05"]);

    const line = (courseId: string) => report.attendance.find((l) => l.course.id === courseId)!;
    expect(line(a.course.id).weeks).toEqual([1, 0, 0]);
    expect(line(a.course.id).months.slice(0, 2)).toEqual([1, 0]);
    expect(line(b.course.id).weeks).toEqual([0, 0, 1]);
    expect(line(b.course.id).months.slice(0, 2)).toEqual([0, 1]);

    const student = (id: string) => report.students.find((s) => s.id === id);
    expect(student(a.student.id)).toMatchObject({ courses: 1, hours: 1.5 });
    expect(student(b.student.id)).toMatchObject({ courses: 1, hours: 1.5 });
    expect(student(newcomer.id)).toMatchObject({ courses: 0, hours: 0 });

    const teacher = (id: string) => report.teachers.find((t) => t.id === id);
    expect(teacher(a.teacher.id)).toMatchObject({ total: 1.5 });
    expect(teacher(a.teacher.id)!.months.slice(0, 2)).toEqual([1.5, 0]);
    expect(teacher(school.substitute.id)!.months.slice(0, 2)).toEqual([1.5, 0]);
    expect(teacher(b.teacher.id)!.months.slice(0, 2)).toEqual([0, 1.5]);
  });
});

describe("the PowerPoint report", () => {
  async function slides() {
    signInAs(school.admin);
    const response = await powerpoint.GET(new Request("http://localhost/api/exports/powerpoint"));
    expect(response.status).toBe(200);
    const zip = await JSZip.loadAsync(Buffer.from(await response.arrayBuffer()));
    const names = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    return Promise.all(names.map((n) => zip.file(n)!.async("string")));
  }

  it("is reserved to administrators", async () => {
    signInAs(school.a.teacher);
    const response = await powerpoint.GET(new Request("http://localhost/api/exports/powerpoint"));
    expect(response.status).toBe(403);
  });

  it("spreads 130 students over several slides without overflowing", async () => {
    await prisma.user.createMany({
      data: Array.from({ length: 128 }, (_, i) => ({
        email: `eleve${i}@example.test`,
        password: "x",
        firstName: `Élève${i}`,
        lastName: "Test",
        role: "STUDENT",
        classId: school.a.cls.id,
      })),
    });
    const all = await slides();
    const studentSlides = all.filter((xml) => xml.includes("Cours suivis et heures par élève"));
    expect(studentSlides).toHaveLength(Math.ceil(130 / 14));
    // At most 14 rows and the header on a slide; every student is listed.
    for (const xml of all) {
      expect((xml.match(/<a:tr /g) ?? []).length).toBeLessThanOrEqual(15);
    }
    const listed = studentSlides.join("").match(/Élève\d+ Test/g) ?? [];
    expect(new Set(listed).size).toBe(128);
  });
});

describe("the Excel export", () => {
  async function workbook(query = "") {
    signInAs(school.admin);
    const response = await excel.GET(new Request(`http://localhost/api/exports/excel${query}`));
    expect(response.status).toBe(200);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await response.arrayBuffer());
    return book;
  }
  const rows = (book: ExcelJS.Workbook, name: string) =>
    (book.getWorksheet(name)!.getSheetValues().slice(2) as unknown[][]).map((r) => r.slice(1));

  it("is reserved to administrators", async () => {
    signInAs(school.a.teacher);
    expect((await excel.GET(new Request("http://localhost/api/exports/excel"))).status).toBe(403);
  });

  it("has French sheets with real numbers and dates, for one year only", async () => {
    const a = school.a;
    await session(a.course.id, "2026-09-12", { status: "COMPLETED" }, [[a.student.id, "PRESENT"]]);
    // Another year: none of it shows.
    const old = await prisma.schoolYear.create({
      data: { name: "2025-2026", startDate: new Date("2025-09-01"), endDate: new Date("2026-06-30") },
    });
    const oldCourse = await prisma.courseSchedule.create({
      data: {
        classId: a.cls.id,
        teacherId: a.teacher.id,
        roomId: a.room.id,
        dayOfWeek: 6,
        startTime: "09:00",
        endTime: "10:30",
        schoolYearId: old.id,
      },
    });
    await session(oldCourse.id, "2026-03-14", { status: "COMPLETED" }, [[a.student.id, "PRESENT"]]);

    const book = await workbook();
    expect(book.worksheets.map((w) => w.name)).toEqual([
      "Synthèse",
      "Élèves",
      "Cours",
      "Séances",
      "Présences",
      "Arrivées des professeurs",
      "Professeurs",
      "Paiements",
      "Progression",
    ]);
    expect(book.getWorksheet("Présences")!.getRow(1).values).toEqual([
      undefined,
      "Date",
      "Élève",
      "Cours",
      "Statut",
      "Heures suivies",
    ]);
    const [presence] = rows(book, "Présences");
    expect(rows(book, "Présences")).toHaveLength(1);
    expect(presence[0]).toEqual(new Date("2026-09-12T00:00:00Z"));
    expect(presence.slice(2)).toEqual(["A", "Présent", 1.5]);
    expect(rows(book, "Séances").map((r) => r[0])).toEqual([new Date("2026-09-12T00:00:00Z")]);
  });

  it("keeps a deactivated student and neutralises formulas", async () => {
    await prisma.user.update({
      where: { id: school.a.student.id },
      data: { active: false, lastName: "=HYPERLINK(\"http://x\")" },
    });
    await prisma.payment.create({
      data: {
        studentId: school.a.student.id,
        amount: 25.5,
        date: new Date("2026-10-01"),
        schoolYearId: school.year.id,
        notes: "+33 6 12",
      },
    });
    const book = await workbook();
    const student = rows(book, "Élèves").find((r) => r[0] === school.a.student.id)!;
    expect(student[2]).toBe("'=HYPERLINK(\"http://x\")");
    expect(student[11]).toBe("Non");
    const [payment] = rows(book, "Paiements");
    expect(payment[3]).toBe(25.5);
    expect(payment[5]).toBe("'+33 6 12");
  });

  it("gives the same totals as the screen and the PowerPoint", async () => {
    const a = school.a;
    await session(a.course.id, "2026-09-12", { status: "COMPLETED" }, [[a.student.id, "PRESENT"]]);
    await session(a.course.id, "2026-09-19", { substituteId: school.substitute.id }, [
      [a.student.id, "LATE"],
    ]);
    await session(school.b.course.id, "2026-09-20", { status: "CANCELLED" }, [
      [school.b.student.id, "PRESENT"],
    ]);

    const book = await workbook();
    const summary = Object.fromEntries(rows(book, "Synthèse").map(([k, v]) => [k, v]));
    signInAs(school.admin);
    const screen = (await call(reportsRoute.GET)).body;
    expect(screen.totals).toEqual({ sessionsHeld: 2, presences: 2, studentHours: 3, teacherHours: 3 });
    expect(summary).toMatchObject({
      "Séances tenues": 2,
      "Présences d'élèves": 2,
      "Heures suivies par les élèves": 3,
      "Heures de cours données": 3,
    });
    expect(screen.hoursPerTeacher).toEqual(
      expect.arrayContaining([expect.objectContaining({ hours: 1.5 })])
    );
    const hoursSum = rows(book, "Présences").reduce((sum, r) => sum + Number(r[4]), 0);
    expect(hoursSum).toBe(3);

    const zip = await JSZip.loadAsync(
      await (await powerpoint.GET(new Request("http://localhost/api/exports/powerpoint"))).arrayBuffer()
    );
    const slide2 = await zip.file("ppt/slides/slide2.xml")!.async("string");
    expect(slide2).toContain("Synthèse de l&apos;année");
    expect(slide2).toContain("Heures de cours données");
  });
});

describe("one discipline at a time", () => {
  it("adds up, with the collective courses, to the whole", async () => {
    const a = school.a;
    const b = school.b;
    const other = await prisma.discipline.create({ data: { name: "Informatique" } });
    await prisma.class.update({ where: { id: b.cls.id }, data: { disciplineId: other.id } });
    const collective = await prisma.courseSchedule.create({
      data: {
        teacherId: school.substitute.id,
        roomId: a.room.id,
        dayOfWeek: 0,
        startTime: "14:00",
        endTime: "15:00",
        isCollective: true,
        schoolYearId: school.year.id,
      },
    });
    await session(a.course.id, "2026-09-12", { status: "COMPLETED" }, [[a.student.id, "PRESENT"]]);
    await session(b.course.id, "2026-09-12", { status: "COMPLETED" }, [[b.student.id, "PRESENT"]]);
    await session(b.course.id, "2026-09-19", { status: "COMPLETED" }, [[b.student.id, "ABSENT"]]);
    await session(collective.id, "2026-09-13", { status: "COMPLETED" }, [
      [a.student.id, "PRESENT"],
      [b.student.id, "PRESENT"],
    ]);

    signInAs(school.admin);
    const totals = async (discipline?: string) =>
      (await call(reportsRoute.GET, { query: discipline ? { discipline } : {} })).body.totals;
    const all = await totals();
    const parts = [await totals(school.discipline.id), await totals(other.id), await totals("collective")];
    expect(all).toEqual({ sessionsHeld: 4, presences: 4, studentHours: 5, teacherHours: 5.5 });
    for (const key of Object.keys(all)) {
      expect(parts.reduce((sum, p) => sum + p[key], 0)).toBe(all[key]);
    }
    expect(parts[2]).toEqual({ sessionsHeld: 1, presences: 2, studentHours: 2, teacherHours: 1 });

    // The exports show the same part.
    const response = await excel.GET(
      new Request(`http://localhost/api/exports/excel?discipline=${other.id}`)
    );
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await response.arrayBuffer());
    const summary = Object.fromEntries(
      (book.getWorksheet("Synthèse")!.getSheetValues().slice(2) as unknown[][]).map((r) => [r[1], r[2]])
    );
    expect(summary).toMatchObject({ Discipline: "Informatique", "Séances tenues": 2, "Présences d'élèves": 1 });
    const students = (book.getWorksheet("Élèves")!.getSheetValues().slice(2) as unknown[][]).map((r) => r[1]);
    expect(students).toEqual([b.student.id]);

    const zip = await JSZip.loadAsync(
      await (
        await powerpoint.GET(new Request("http://localhost/api/exports/powerpoint?discipline=collective"))
      ).arrayBuffer()
    );
    expect(await zip.file("ppt/slides/slide1.xml")!.async("string")).toContain("Cours collectifs");
  });
});
