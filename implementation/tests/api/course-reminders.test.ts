import { beforeEach, describe, expect, it, vi } from "vitest";
import * as dashboard from "@/app/api/dashboard/route";
import * as me from "@/app/api/users/me/route";
import { centerDateTime, shiftDay } from "@/lib/center-time";
import { nextSessionOf, sendCourseReminders } from "@/lib/course-reminders";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;
const TODAY = "2026-12-10";

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
});

function sessionOn(day: string, courseScheduleId = school.a.course.id, data = {}) {
  return prisma.courseSession.create({
    data: { courseScheduleId, date: centerDateTime(day, "12:00"), ...data },
  });
}

const reminders = () =>
  prisma.notification.findMany({ where: { type: "COURSE_REMINDER" }, orderBy: { userId: "asc" } });

describe("course reminders", () => {
  it("reach the student and the parent the day before, once", async () => {
    const session = await sessionOn(shiftDay(TODAY, 1));
    await sendCourseReminders(TODAY, TODAY);
    await sendCourseReminders(TODAY, TODAY);

    const sent = await reminders();
    expect(sent.map((n) => n.userId).sort()).toEqual(
      [school.a.student.id, school.a.parent.id].sort()
    );
    expect(sent[0].params).toMatchObject({
      name: school.a.student.firstName,
      className: "A",
      date: shiftDay(TODAY, 1),
      time: "09:00",
      room: "Salle A",
    });
    expect(sent[0].dedupeKey).toBe(`course-reminder:${session.id}:${school.a.student.id}`);
  });

  it("follow each person's choice: two days before, or none", async () => {
    await prisma.user.update({ where: { id: school.a.student.id }, data: { courseReminderDays: 2 } });
    await prisma.user.update({ where: { id: school.a.parent.id }, data: { courseReminderDays: 0 } });
    await sessionOn(shiftDay(TODAY, 1));
    await sessionOn(shiftDay(TODAY, 2));

    const result = await sendCourseReminders(TODAY, TODAY);
    expect(result).toEqual({ sessions: 2, reminded: 1 });
    const [sent] = await reminders();
    expect(sent.userId).toBe(school.a.student.id);
    expect(sent.params).toMatchObject({ date: shiftDay(TODAY, 2) });
  });

  it("carry the homework given at the previous session", async () => {
    await sessionOn(shiftDay(TODAY, -6), school.a.course.id, {
      status: "COMPLETED",
      homework: "Apprendre la sourate Al-Fatiha",
    });
    await sessionOn(shiftDay(TODAY, 1));
    await sendCourseReminders(TODAY, TODAY);
    const [sent] = await reminders();
    expect(sent.params).toMatchObject({ homework: "Apprendre la sourate Al-Fatiha" });
  });

  it("are not sent for a cancelled session, a closure, or late", async () => {
    await sessionOn(shiftDay(TODAY, 1), school.a.course.id, { status: "CANCELLED" });
    await sessionOn(shiftDay(TODAY, 1), school.b.course.id);
    await prisma.closure.create({
      data: { name: "Vacances", startDay: shiftDay(TODAY, 1), endDay: shiftDay(TODAY, 3) },
    });
    await sendCourseReminders(TODAY, TODAY);
    expect(await reminders()).toHaveLength(0);

    await prisma.closure.deleteMany();
    expect(await sendCourseReminders(shiftDay(TODAY, -1), TODAY)).toEqual({ skipped: "late" });
    expect(await reminders()).toHaveLength(0);
  });

  it("include every class for a collective course", async () => {
    const collective = await prisma.courseSchedule.create({
      data: {
        teacherId: school.a.teacher.id,
        roomId: school.a.room.id,
        dayOfWeek: 0,
        startTime: "14:00",
        endTime: "15:00",
        isCollective: true,
        schoolYearId: school.year.id,
      },
    });
    await sessionOn(shiftDay(TODAY, 1), collective.id);
    await sendCourseReminders(TODAY, TODAY);
    const sent = await reminders();
    expect(sent).toHaveLength(4);
    expect(sent[0].params).toMatchObject({ className: "" });
  });
});

describe("the reminder setting", () => {
  it("is one or two days before, or none", async () => {
    signInAs(school.a.student);
    expect((await call(me.GET)).body.courseReminderDays).toBe(1);
    const put = (courseReminderDays: number) =>
      call(me.PUT, { method: "PUT", body: { courseReminderDays } });
    expect((await put(2)).body.courseReminderDays).toBe(2);
    expect((await put(0)).body.courseReminderDays).toBe(0);
    expect((await put(3)).status).toBe(400);
  });
});

describe("the next course", () => {
  it("is the first session to come, cancelled ones aside", async () => {
    const now = centerDateTime(TODAY, "10:00");
    // Today's course has started at 9:00 but is not over: it is still the next one.
    await sessionOn(TODAY);
    expect((await nextSessionOf(school.a.student.id, now))?.day).toBe(TODAY);
    expect(await nextSessionOf(school.a.student.id, centerDateTime(TODAY, "11:00"))).toBeNull();

    await sessionOn(shiftDay(TODAY, 7), school.a.course.id, { status: "CANCELLED" });
    await sessionOn(shiftDay(TODAY, 14));
    const next = await nextSessionOf(school.a.student.id, centerDateTime(TODAY, "11:00"));
    expect(next).toMatchObject({ day: shiftDay(TODAY, 14), startTime: "09:00", room: "Salle A", className: "A" });
  });

  it("is on the student's dashboard", async () => {
    const day = shiftDay(new Date().toISOString().slice(0, 10), 3);
    await sessionOn(day);
    signInAs(school.a.student);
    const { body } = await call(dashboard.GET);
    expect(body.nextSession).toMatchObject({ day, className: "A" });
  });
});
