import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as followUp from "@/app/api/students/[id]/follow-up/route";
import { centerDateKey, centerDateTime, weekOf } from "@/lib/center-time";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, createUser, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

const session = (course: string, day: string, data: Record<string, unknown> = {}) =>
  prisma.courseSession.create({
    data: { courseScheduleId: course, date: centerDateTime(day, "12:00"), ...data },
  });

beforeEach(async () => {
  // Sunday 17 January 2027: the week runs from Monday 11 to Sunday 17.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-17T10:00:00Z") });
  await resetDatabase();
  school = await createSchool();
  const a = school.a.course.id;
  await session(a, "2027-01-09", { content: "Alif", homework: "Réviser alif" });
  await session(a, "2027-01-16", { content: "Ba", homework: "Écrire ba" });
  await session(a, "2027-01-23");
  await session(school.b.course.id, "2027-01-16", { content: "Classe B", homework: "Devoir B" });
});

afterEach(() => {
  vi.useRealTimers();
});

const followUpOf = (id: string) => call(followUp.GET, { params: { id } });

describe("a child's week", () => {
  it("shows their class's sessions even when attendance was not taken", async () => {
    signInAs(school.a.parent);
    const { status, body } = await followUpOf(school.a.student.id);
    expect(status).toBe(200);
    expect(await prisma.attendance.count()).toBe(0);
    expect(body.week).toMatchObject({ monday: "2027-01-11", sunday: "2027-01-17" });
    expect(body.week.sessions.map((s: { content: string }) => s.content)).toEqual(["Ba"]);
    expect(body.recent.map((s: { content: string }) => s.content)).toEqual(["Ba", "Alif"]);
  });

  it("lists the homework still to do, due at the next session", async () => {
    signInAs(school.a.parent);
    const { body } = await followUpOf(school.a.student.id);
    expect(body.homework).toHaveLength(1);
    expect(body.homework[0].homework).toBe("Écrire ba");
    expect(centerDateKey(new Date(body.homework[0].dueOn))).toBe("2027-01-23");
  });

  it("keeps each child to their own class, also within a family", async () => {
    const sibling = await createUser("STUDENT", {
      parentId: school.a.parent.id,
      classId: school.b.cls.id,
    });
    signInAs(school.a.parent);
    const own = await followUpOf(school.a.student.id);
    const other = await followUpOf(sibling.id);
    expect(own.body.recent.map((s: { className: string }) => s.className)).toEqual(["A", "A"]);
    expect(other.body.week.sessions.map((s: { content: string }) => s.content)).toEqual([
      "Classe B",
    ]);
    expect(other.body.homework.map((h: { homework: string }) => h.homework)).toEqual(["Devoir B"]);

    signInAs(school.b.parent);
    expect((await followUpOf(school.a.student.id)).status).toBe(403);
  });

  it("leaves out cancelled sessions", async () => {
    await prisma.courseSession.updateMany({
      where: { content: "Ba" },
      data: { status: "CANCELLED" },
    });
    signInAs(school.a.student);
    const { body } = await followUpOf(school.a.student.id);
    expect(body.week.sessions).toEqual([]);
    expect(body.homework.map((h: { homework: string }) => h.homework)).toEqual(["Réviser alif"]);
  });
});

describe("homework without a next session", () => {
  it("stays listed for a week", async () => {
    await prisma.courseSession.deleteMany({ where: { date: centerDateTime("2027-01-23", "12:00") } });
    signInAs(school.a.parent);
    expect((await followUpOf(school.a.student.id)).body.homework).toHaveLength(1);
    vi.setSystemTime(new Date("2027-01-24T10:00:00Z"));
    expect((await followUpOf(school.a.student.id)).body.homework).toHaveLength(0);
  });
});

describe("weeks", () => {
  it("run from Monday to Sunday", () => {
    expect(weekOf("2027-01-11")).toEqual({ monday: "2027-01-11", sunday: "2027-01-17" });
    expect(weekOf("2027-01-17")).toEqual({ monday: "2027-01-11", sunday: "2027-01-17" });
    expect(weekOf("2027-01-01")).toEqual({ monday: "2026-12-28", sunday: "2027-01-03" });
  });
});
