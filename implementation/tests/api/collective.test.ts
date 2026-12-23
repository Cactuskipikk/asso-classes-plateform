import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as attendance from "@/app/api/attendance/route";
import * as courseById from "@/app/api/courses/[id]/route";
import * as courses from "@/app/api/courses/route";
import * as dashboard from "@/app/api/dashboard/route";
import * as excel from "@/app/api/exports/excel/route";
import * as followUp from "@/app/api/students/[id]/follow-up/route";
import * as sessionById from "@/app/api/sessions/[id]/route";
import * as students from "@/app/api/students/route";
import { prisma } from "@/lib/prisma";
import { closeSchoolYear } from "@/lib/school-year";
import { call, signInAs } from "../support/api";
import { createSchool, createUser, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;
let teacher: Awaited<ReturnType<typeof createUser>>;

const collective = (extra: Record<string, unknown> = {}) => ({
  teacherId: teacher.id,
  roomId: school.a.room.id,
  dayOfWeek: 3,
  startTime: "14:00",
  endTime: "15:30",
  isCollective: true,
  ...extra,
});

async function createCollective() {
  signInAs(school.admin);
  const { status, body } = await call(courses.POST, { body: collective() });
  expect(status).toBe(201);
  return body as { id: string; classId: string | null };
}

beforeEach(async () => {
  vi.useRealTimers();
  await resetDatabase();
  school = await createSchool();
  teacher = await createUser("TEACHER", { teacherType: "TITULAR" });
});

describe("creating a collective course", () => {
  it("needs no class, and a normal course still needs one", async () => {
    signInAs(school.admin);
    const normal = await call(courses.POST, { body: collective({ isCollective: false }) });
    expect(normal.status).toBe(400);

    const course = await call(courses.POST, {
      body: collective({ classId: school.a.cls.id }),
    });
    expect(course.status).toBe(201);
    // A collective course is for everyone: a class sent along is ignored.
    expect(course.body.classId).toBeNull();

    const back = await call(courseById.PUT, {
      method: "PUT",
      params: { id: course.body.id },
      body: collective({ isCollective: false, classId: school.b.cls.id }),
    });
    expect(back.status).toBe(200);
    expect(back.body.classId).toBe(school.b.cls.id);
  });
});

describe("a collective course", () => {
  let courseId: string;
  let sessionId: string;

  beforeEach(async () => {
    courseId = (await createCollective()).id;
    sessionId = (
      await prisma.courseSession.create({
        data: { courseScheduleId: courseId, date: new Date("2026-12-16T15:00:00Z") },
      })
    ).id;
  });

  it("is seen by every family, whatever the class", async () => {
    for (const user of [school.a.parent, school.b.parent, school.a.student, school.b.student]) {
      signInAs(user);
      const { body } = await call(courses.GET);
      expect(body.map((c: { id: string }) => c.id)).toContain(courseId);
    }
  });

  it("has every enrolled student in its register, and only its teacher sees it", async () => {
    signInAs(teacher);
    const register = await call(students.GET, { query: { courseId } });
    expect(register.status).toBe(200);
    expect(register.body.map((s: { id: string }) => s.id).sort()).toEqual(
      [school.a.student.id, school.b.student.id].sort()
    );
    // The parents' phone numbers come with it, as for a class.
    expect(register.body[0].parent).toHaveProperty("phone");

    // A class teacher keeps seeing their own class only.
    signInAs(school.a.teacher);
    expect((await call(students.GET, { query: { courseId } })).status).toBe(403);
    const own = await call(students.GET, { query: { courseId: school.a.course.id } });
    expect(own.body.map((s: { id: string }) => s.id)).toEqual([school.a.student.id]);
  });

  it("can be taken by its teacher for students of any class, but not towards the 70 courses", async () => {
    signInAs(teacher);
    const taken = await call(attendance.POST, {
      body: {
        courseSessionId: sessionId,
        attendances: [
          { studentId: school.a.student.id, status: "PRESENT" },
          { studentId: school.b.student.id, status: "PRESENT" },
        ],
      },
    });
    expect(taken.status).toBe(201);

    const board = await call(dashboard.GET);
    expect(board.body.totalStudents).toBe(2);

    signInAs(school.b.parent);
    const child = await call(students.GET);
    // Only the courses of the class count towards the reward (Q8, 059).
    expect(child.body[0].coursesAttended).toBe(0);

    signInAs(school.admin);
    const response = await excel.GET(new Request("http://localhost/api/exports/excel"));
    expect(response.status).toBe(200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());
    const classes = workbook.getWorksheet("Présences")!.getColumn(3).values.slice(2);
    expect(classes).toEqual(["Cours collectif", "Cours collectif"]);
  });

  it("refuses a student who is not enrolled in any class", async () => {
    const loose = await createUser("STUDENT");
    signInAs(teacher);
    const taken = await call(attendance.POST, {
      body: { courseSessionId: sessionId, attendances: [{ studentId: loose.id, status: "PRESENT" }] },
    });
    expect(taken.status).toBe(400);
  });

  it("tells every family when it is cancelled", async () => {
    signInAs(school.admin);
    const cancelled = await call(sessionById.PUT, {
      method: "PUT",
      params: { id: sessionId },
      body: { status: "CANCELLED", cancelReason: "Salle indisponible" },
    });
    expect(cancelled.status).toBe(200);
    const told = await prisma.notification.findMany({ where: { type: "COURSE_CANCELLED" } });
    expect(told.map((n) => n.userId).sort()).toEqual(
      [
        teacher.id,
        school.a.parent.id,
        school.a.student.id,
        school.b.parent.id,
        school.b.student.id,
      ].sort()
    );
    // No class name: the reader's language names the course.
    expect(told[0].params).toMatchObject({ className: "" });
  });

  it("shows in each child's follow-up without a class name", async () => {
    await prisma.courseSession.update({
      where: { id: sessionId },
      data: { content: "Chant de fin d'année" },
    });
    signInAs(school.b.parent);
    const { body } = await call(followUp.GET, { params: { id: school.b.student.id } });
    expect(body.recent).toEqual([
      expect.objectContaining({ content: "Chant de fin d'année", className: null }),
    ]);
  });

  it("is copied without a class into the next school year", async () => {
    const next = await prisma.schoolYear.create({
      data: { name: "2027-2028", startDate: new Date("2027-09-01"), endDate: new Date("2028-06-30") },
    });
    await closeSchoolYear(school.year.id, {
      nextYearId: next.id,
      copyPlanning: true,
      keepStudents: true,
    });
    const copied = await prisma.courseSchedule.findMany({
      where: { schoolYearId: next.id, isCollective: true },
    });
    expect(copied).toHaveLength(1);
    expect(copied[0]).toMatchObject({ classId: null, teacherId: teacher.id, active: true });
  });
});
