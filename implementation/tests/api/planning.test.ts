import { beforeEach, describe, expect, it, vi } from "vitest";
import * as courseById from "@/app/api/courses/[id]/route";
import * as courses from "@/app/api/courses/route";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  signInAs(school.admin);
});

/** Both fixture courses take place on Saturday, 09:00-10:30. */
const course = (extra: Record<string, unknown> = {}) => ({
  classId: school.b.cls.id,
  teacherId: school.b.teacher.id,
  roomId: school.b.room.id,
  dayOfWeek: 6,
  startTime: "11:00",
  endTime: "12:00",
  isCollective: false,
  ...extra,
});

describe("planning conflicts", () => {
  it("says which course already holds the room", async () => {
    const { status, body } = await call(courses.POST, {
      body: course({ roomId: school.a.room.id, startTime: "10:00", endTime: "11:00" }),
    });
    expect(status).toBe(409);
    expect(body).toEqual({
      error: "room_taken",
      course: "A",
      teacher: `${school.a.teacher.firstName} ${school.a.teacher.lastName}`,
      room: school.a.room.name,
      startTime: "09:00",
      endTime: "10:30",
    });
  });

  it("refuses a teacher in two places at once, and accepts back-to-back courses", async () => {
    const free = await prisma.room.create({ data: { name: "Salle libre" } });
    const busy = await call(courses.POST, {
      body: course({
        roomId: free.id,
        teacherId: school.a.teacher.id,
        startTime: "10:00",
        endTime: "11:00",
      }),
    });
    expect(busy.status).toBe(409);
    expect(busy.body).toMatchObject({ error: "teacher_busy", course: "A" });

    const after = await call(courses.POST, {
      body: course({
        roomId: free.id,
        teacherId: school.a.teacher.id,
        startTime: "10:30",
        endTime: "11:30",
      }),
    });
    expect(after.status).toBe(201);
  });

  it("checks changes too, without the course clashing with itself", async () => {
    const id = school.b.course.id;
    const same = await call(courseById.PUT, {
      method: "PUT",
      params: { id },
      body: course({ startTime: "09:30", endTime: "11:00" }),
    });
    expect(same.status).toBe(200);

    const clash = await call(courseById.PUT, {
      method: "PUT",
      params: { id },
      body: course({ teacherId: school.a.teacher.id, startTime: "09:30", endTime: "11:00" }),
    });
    expect(clash.status).toBe(409);

    const missing = await call(courseById.PUT, {
      method: "PUT",
      params: { id },
      body: course({ roomId: "no-such-room" }),
    });
    expect(missing.status).toBe(400);
  });

  it("is not blocked by a course of another school year", async () => {
    const past = await prisma.schoolYear.create({
      data: { name: "2025-2026", startDate: new Date("2025-09-01"), endDate: new Date("2026-06-30") },
    });
    // Courses of a closed year stay active in its history.
    await prisma.courseSchedule.create({
      data: { ...course(), classId: null, isCollective: true, schoolYearId: past.id },
    });
    expect((await call(courses.POST, { body: course() })).status).toBe(201);
  });

  it("lets only one of two simultaneous bookings through", async () => {
    const results = await Promise.all([
      call(courses.POST, { body: course() }),
      call(courses.POST, { body: course({ classId: school.a.cls.id, teacherId: school.a.teacher.id }) }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.courseSchedule.count({ where: { startTime: "11:00" } })).toBe(1);
  });
});
