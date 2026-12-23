import ExcelJS from "exceljs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as attendance from "@/app/api/attendance/route";
import * as classes from "@/app/api/classes/route";
import * as courseSessions from "@/app/api/courses/[id]/sessions/route";
import * as courses from "@/app/api/courses/route";
import * as excel from "@/app/api/exports/excel/route";
import * as powerpoint from "@/app/api/exports/powerpoint/route";
import * as payments from "@/app/api/payments/route";
import * as progress from "@/app/api/progress/route";
import * as studentById from "@/app/api/students/[id]/route";
import * as students from "@/app/api/students/route";
import { centerDateTime } from "@/lib/center-time";
import { prisma } from "@/lib/prisma";
import { closeSchoolYear } from "@/lib/school-year";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;
let nextYearId: string;

/** Class A held one session last year; the year was then closed. */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-06-20T10:00:00Z") });
  await resetDatabase();
  school = await createSchool();
  const old = school.year.id;
  const held = await prisma.courseSession.create({
    data: {
      courseScheduleId: school.a.course.id,
      date: centerDateTime("2027-06-19", "12:00"),
      status: "COMPLETED",
    },
  });
  await prisma.attendance.create({
    data: { courseSessionId: held.id, studentId: school.a.student.id, status: "PRESENT" },
  });
  await prisma.payment.create({
    data: { studentId: school.a.student.id, amount: 20, date: new Date("2027-06-01"), schoolYearId: old },
  });
  await prisma.progressItem.create({
    data: { studentId: school.a.student.id, schoolYearId: old, title: "Alphabet" },
  });
  const next = await prisma.schoolYear.create({
    data: { name: "2027-2028", startDate: new Date("2027-09-01"), endDate: new Date("2028-06-30") },
  });
  nextYearId = next.id;
  await closeSchoolYear(old, { nextYearId, copyPlanning: true, keepStudents: true });
});

afterEach(() => {
  vi.useRealTimers();
});

const pastYear = () => ({ schoolYearId: school.year.id });

describe("families and teachers", () => {
  it("never see a closed year, even when asking for it", async () => {
    for (const user of [school.a.parent, school.a.student]) {
      signInAs(user);
      for (const query of [undefined, pastYear()]) {
        const own = await call(studentById.GET, { params: { id: school.a.student.id }, query });
        expect(own.status).toBe(200);
        expect(own.body.attendances).toEqual([]);
        expect(own.body.progressItems).toEqual([]);
        expect(own.body.payments).toEqual([]);
        expect((await call(payments.GET, { query })).body).toEqual([]);
        const items = await call(progress.GET, {
          query: { studentId: school.a.student.id, ...query },
        });
        expect(items.body).toEqual([]);
      }
    }
  });

  it("only see the courses and classes of the active year", async () => {
    signInAs(school.a.teacher);
    const list = await call(courses.GET);
    expect(list.body.map((c: { schoolYearId: string }) => c.schoolYearId)).toEqual([nextYearId]);
    const old = await call(courseSessions.GET, { params: { id: school.a.course.id } });
    expect(old.status).toBe(403);
    const visible = await call(classes.GET);
    expect(visible.body.map((c: { schoolYearId: string }) => c.schoolYearId)).toEqual([nextYearId]);

    signInAs(school.a.parent);
    const children = await call(students.GET, { query: pastYear() });
    expect(children.body[0].coursesAttended).toBe(0);
    expect(children.body[0].studentYears).toBeUndefined();
  });
});

describe("the office", () => {
  beforeEach(() => signInAs(school.admin));

  it("sees the active year by default", async () => {
    const list = await call(students.GET);
    const a = list.body.find((s: { id: string }) => s.id === school.a.student.id);
    expect(a.coursesAttended).toBe(0);
    expect(a.payments).toEqual([]);
    expect((await call(attendance.GET)).body).toEqual([]);
  });

  it("can look at a closed year, with the class each student was in", async () => {
    const list = await call(students.GET, { query: pastYear() });
    const a = list.body.find((s: { id: string }) => s.id === school.a.student.id);
    expect(a.coursesAttended).toBe(1);
    expect(a.payments).toHaveLength(1);
    expect(a.studentYears).toEqual([{ class: { id: school.a.cls.id, name: "A" } }]);

    expect((await call(attendance.GET, { query: pastYear() })).body).toHaveLength(1);
    expect((await call(payments.GET, { query: pastYear() })).body).toHaveLength(1);
    const detail = await call(studentById.GET, {
      params: { id: school.a.student.id },
      query: pastYear(),
    });
    expect(detail.body.progressItems).toHaveLength(1);
  });

  it("can export a closed year", async () => {
    const request = new Request(`http://localhost/api/exports/excel?schoolYearId=${school.year.id}`);
    const response = await excel.GET(request);
    expect(response.status).toBe(200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());
    const sheet = workbook.getWorksheet("Présences")!;
    expect(sheet.rowCount).toBe(2);
    const studentsSheet = workbook.getWorksheet("Élèves")!;
    const classes = studentsSheet.getColumn(7).values.slice(2);
    expect(classes.sort()).toEqual(["A", "B"]);
  });

  it("can also present a closed year as slides", async () => {
    const request = new Request(`http://localhost/api/exports/powerpoint?schoolYearId=${school.year.id}`);
    const response = await powerpoint.GET(request);
    expect(response.status).toBe(200);
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe("PK");
  });
});
