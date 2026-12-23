import { beforeEach, describe, expect, it, vi } from "vitest";
import * as attendance from "@/app/api/attendance/route";
import * as rewards from "@/app/api/course-rewards/route";
import * as rewardById from "@/app/api/course-rewards/[studentId]/route";
import * as students from "@/app/api/students/route";
import * as studentById from "@/app/api/students/[id]/route";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
});

/** Held sessions of group A's course, on consecutive days from 1 October. */
async function sessions(count: number, status = "COMPLETED") {
  const start = Date.UTC(2026, 9, 1, 12);
  const offset = await prisma.courseSession.count({ where: { courseScheduleId: school.a.course.id } });
  await prisma.courseSession.createMany({
    data: Array.from({ length: count }, (_, i) => ({
      courseScheduleId: school.a.course.id,
      date: new Date(start + (offset + i) * 86_400_000),
      status,
    })),
  });
  return prisma.courseSession.findMany({
    where: { courseScheduleId: school.a.course.id, status },
    orderBy: { date: "asc" },
    skip: offset,
  });
}

async function attend(sessionIds: string[], status = "PRESENT") {
  await prisma.attendance.createMany({
    data: sessionIds.map((courseSessionId) => ({
      courseSessionId,
      studentId: school.a.student.id,
      status,
    })),
  });
}

/** Records the next course through the API, as a teacher does. */
async function recordOne(status: "PRESENT" | "ABSENT" = "PRESENT") {
  const [session] = await sessions(1);
  signInAs(school.a.teacher);
  const res = await call(attendance.POST, {
    body: { courseSessionId: session.id, attendances: [{ studentId: school.a.student.id, status }] },
  });
  expect(res.status).toBe(201);
}

const goalNotifications = () =>
  prisma.notification.findMany({ where: { type: "COURSE_GOAL_REACHED" } });

async function counter() {
  signInAs(school.a.parent);
  const [child] = (await call(students.GET)).body;
  return { attended: child.coursesAttended, rewardGivenAt: child.rewardGivenAt };
}

describe("the 70-course counter", () => {
  it("counts present and late, not absent nor cancelled sessions", async () => {
    await attend((await sessions(3)).map((s) => s.id), "PRESENT");
    await attend((await sessions(2)).map((s) => s.id), "LATE");
    await attend((await sessions(4)).map((s) => s.id), "ABSENT");
    await attend((await sessions(5, "CANCELLED")).map((s) => s.id), "PRESENT");
    expect((await counter()).attended).toBe(5);

    signInAs(school.a.student);
    const me = await call(studentById.GET, { params: { id: school.a.student.id } });
    expect(me.body.coursesAttended).toBe(5);
  });

  it("congratulates the student and the parent once, at the 70th course", async () => {
    await attend((await sessions(68)).map((s) => s.id));
    await recordOne();
    await recordOne("ABSENT");
    expect(await goalNotifications()).toHaveLength(0);

    await recordOne();
    const sent = await goalNotifications();
    expect(sent.map((n) => n.userId).sort()).toEqual(
      [school.a.student.id, school.a.parent.id].sort()
    );
    expect(sent[0].params).toMatchObject({ name: school.a.student.firstName, goal: 70 });

    await recordOne();
    expect(await goalNotifications()).toHaveLength(2);
    expect((await counter()).attended).toBe(71);
  });
});

describe("collective courses (059)", () => {
  it("do not count: 69 class courses and 5 collective ones are not the goal", async () => {
    await attend((await sessions(68)).map((s) => s.id));
    const collective = await prisma.courseSchedule.create({
      data: {
        isCollective: true,
        teacherId: school.a.teacher.id,
        roomId: school.a.room.id,
        dayOfWeek: 3,
        startTime: "14:00",
        endTime: "15:30",
        schoolYearId: school.year.id,
      },
    });
    const together = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        prisma.courseSession.create({
          data: { courseScheduleId: collective.id, date: new Date(Date.UTC(2026, 8, 2 + i, 14)), status: "COMPLETED" },
        })
      )
    );
    await attend(together.map((s) => s.id));
    await recordOne();
    expect((await counter()).attended).toBe(69);
    expect(await goalNotifications()).toHaveLength(0);
    signInAs(school.admin);
    expect((await call(rewards.GET)).body).toEqual([]);

    await recordOne();
    expect((await counter()).attended).toBe(70);
    expect(await goalNotifications()).toHaveLength(2);
  });
});

describe("the reward", () => {
  it("lists the students to reward for the office only", async () => {
    await attend((await sessions(70)).map((s) => s.id));
    for (const user of [school.a.teacher, school.a.parent, school.a.student]) {
      signInAs(user);
      expect((await call(rewards.GET)).status).toBe(403);
      expect((await call(rewards.POST, { body: { studentId: school.a.student.id } })).status).toBe(403);
    }
    signInAs(school.admin);
    const list = (await call(rewards.GET)).body;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: school.a.student.id, attended: 70, rewardGivenAt: null });
  });

  it("is handed over once a year, and can be undone", async () => {
    signInAs(school.admin);
    const give = () => call(rewards.POST, { body: { studentId: school.a.student.id } });
    await attend((await sessions(69)).map((s) => s.id));
    expect((await give()).body.error).toBe("goal_not_reached");

    await attend((await sessions(1)).map((s) => s.id));
    expect((await give()).status).toBe(201);
    const again = await give();
    expect(again.status).toBe(409);
    expect(again.body.error).toBe("already_given");
    expect((await counter()).rewardGivenAt).not.toBeNull();

    signInAs(school.admin);
    const undo = () => call(rewardById.DELETE, { params: { studentId: school.a.student.id } });
    expect((await undo()).status).toBe(200);
    expect((await undo()).status).toBe(404);
    expect((await counter()).rewardGivenAt).toBeNull();
  });
});
