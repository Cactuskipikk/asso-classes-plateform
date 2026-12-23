import { beforeEach, describe, expect, it, vi } from "vitest";
import * as retention from "@/app/api/school-years/[id]/retention/route";
import { prisma } from "@/lib/prisma";
import { checkArchives, retentionDay } from "@/lib/retention";
import { call, signInAs } from "../support/api";
import { createSchool, createUser, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;
let oldYearId: string;
let gone: { id: string; parentId: string | null };
let goneSibling: { id: string };
let sessionId: string;

/** A year closed on 1 July 2023, with a family who left and one who stayed. */
beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  const old = await prisma.schoolYear.create({
    data: {
      name: "2022-2023",
      startDate: new Date("2022-09-01"),
      endDate: new Date("2023-06-30"),
      closedAt: new Date("2023-07-01T10:00:00Z"),
    },
  });
  oldYearId = old.id;
  const cls = await prisma.class.create({
    data: { name: "Ancienne", organizationType: "BY_SUBJECT", disciplineId: school.discipline.id, schoolYearId: old.id },
  });
  const course = await prisma.courseSchedule.create({
    data: {
      classId: cls.id,
      teacherId: school.a.teacher.id,
      roomId: school.a.room.id,
      dayOfWeek: 6,
      startTime: "09:00",
      endTime: "10:30",
      schoolYearId: old.id,
      active: false,
    },
  });
  const goneParent = await createUser("PARENT");
  gone = await createUser("STUDENT", { parentId: goneParent.id });
  // A child who left, whose sibling is still enrolled: the parent stays.
  goneSibling = await createUser("STUDENT", { parentId: school.a.parent.id });
  const session = await prisma.courseSession.create({
    data: {
      courseScheduleId: course.id,
      date: new Date("2023-03-04T11:00:00Z"),
      status: "COMPLETED",
      content: "Leçon 4",
      homework: "Réciter à Yusuf",
    },
  });
  sessionId = session.id;
  for (const studentId of [gone.id, goneSibling.id, school.a.student.id]) {
    await prisma.attendance.create({ data: { courseSessionId: session.id, studentId, status: "PRESENT" } });
  }
  await prisma.studentYear.create({ data: { studentId: gone.id, schoolYearId: old.id, classId: cls.id } });
  await prisma.payment.create({
    data: { studentId: gone.id, amount: 30, date: new Date("2023-01-10"), schoolYearId: old.id },
  });
  await prisma.progressItem.create({ data: { studentId: gone.id, title: "Alphabet", schoolYearId: old.id } });
  await prisma.studentAppraisal.create({
    data: { studentId: gone.id, level: "LEARNING", comment: "Timide en classe", schoolYearId: old.id },
  });
  await prisma.boardMeeting.create({
    data: { date: new Date("2023-05-10T18:00:00Z"), schoolYearId: old.id, notes: "Famille X en difficulté" },
  });
});

const notifications = (type: string) => prisma.notification.count({ where: { type } });

describe("archives after 3 years", () => {
  it("are due 3 years after the closure day", () => {
    expect(retentionDay(new Date("2023-07-01T10:00:00Z"))).toBe("2026-07-01");
    expect(retentionDay(new Date("2028-02-29T10:00:00Z"))).toBe("2031-03-01");
  });

  it("warn the office 30 days before, once", async () => {
    await checkArchives("2026-05-31");
    expect(await notifications("ARCHIVE_PURGE_SOON")).toBe(0);
    await checkArchives("2026-06-01");
    await checkArchives("2026-06-02");
    const [warning] = await prisma.notification.findMany({ where: { type: "ARCHIVE_PURGE_SOON" } });
    expect(warning).toMatchObject({ userId: school.admin.id, params: { year: "2022-2023", date: "2026-07-01" } });
    expect(await notifications("ARCHIVE_PURGE_SOON")).toBe(1);
  });

  it("can be simulated by the office, without any change", async () => {
    signInAs(school.a.teacher);
    expect((await call(retention.GET, { params: { id: oldYearId } })).status).toBe(403);
    signInAs(school.admin);
    const { body } = await call(retention.GET, { params: { id: oldYearId } });
    expect(body).toMatchObject({
      dueOn: "2026-07-01",
      students: 2,
      parents: 1,
      sessionTexts: 1,
      meetingNotes: 1,
      progressItems: 1,
      appraisals: 1,
    });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: gone.id } })).firstName).not.toBe("Anonyme");
  });

  it("keep everything at 2 years and 364 days", async () => {
    await checkArchives("2026-06-30");
    expect((await prisma.schoolYear.findUniqueOrThrow({ where: { id: oldYearId } })).purgedAt).toBeNull();
    expect((await prisma.user.findUniqueOrThrow({ where: { id: gone.id } })).registrationStatus).toBe("APPROVED");
  });

  it("are anonymised after 3 years, those still enrolled kept", async () => {
    const attendances = await prisma.attendance.count();
    const result = await checkArchives("2026-07-01");
    expect(result.purged).toEqual(["2022-2023"]);

    const left = await prisma.user.findUniqueOrThrow({ where: { id: gone.id } });
    expect(left).toMatchObject({ firstName: "Anonyme", registrationStatus: "ERASED", active: false, parentId: null });
    expect(left.email).toBe(`erased-${gone.id}@erased.invalid`);
    const parent = await prisma.user.findUniqueOrThrow({ where: { id: gone.parentId! } });
    expect(parent).toMatchObject({ firstName: "Anonyme", active: false });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: goneSibling.id } })).firstName).toBe("Anonyme");

    // Still enrolled: the child and their parent keep everything.
    expect(await prisma.user.findUniqueOrThrow({ where: { id: school.a.student.id } })).toMatchObject({
      firstName: school.a.student.firstName,
      registrationStatus: "APPROVED",
    });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: school.a.parent.id } })).firstName).toBe(
      school.a.parent.firstName
    );

    // History without names; payments with frozen names; free texts emptied.
    expect(await prisma.attendance.count()).toBe(attendances);
    const payment = await prisma.payment.findFirstOrThrow({ where: { studentId: gone.id } });
    expect(payment.studentName).toMatch(/^STUDENT\d+ Test$/);
    expect(payment.payerName).toMatch(/^PARENT\d+ Test$/);
    expect(await prisma.courseSession.findUniqueOrThrow({ where: { id: sessionId } })).toMatchObject({
      content: null,
      homework: null,
    });
    expect(await prisma.boardMeeting.findFirstOrThrow({ where: { schoolYearId: oldYearId } })).toMatchObject({
      notes: null,
    });
    expect(await prisma.progressItem.count({ where: { schoolYearId: oldYearId } })).toBe(0);
    expect(await prisma.studentAppraisal.count({ where: { schoolYearId: oldYearId } })).toBe(0);
    expect((await prisma.schoolYear.findUniqueOrThrow({ where: { id: oldYearId } })).purgedAt).not.toBeNull();
    expect(await notifications("ARCHIVE_PURGED")).toBe(1);

    // Done once.
    expect((await checkArchives("2026-07-02")).purged).toEqual([]);
  });

  it("spare a student who came back in a year still kept", async () => {
    const recent = await prisma.schoolYear.create({
      data: {
        name: "2024-2025",
        startDate: new Date("2024-09-01"),
        endDate: new Date("2025-06-30"),
        closedAt: new Date("2025-07-01T10:00:00Z"),
      },
    });
    await prisma.payment.create({
      data: { studentId: gone.id, amount: 30, date: new Date("2024-10-10"), schoolYearId: recent.id },
    });
    await checkArchives("2026-07-01");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: gone.id } })).firstName).not.toBe("Anonyme");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: gone.parentId! } })).firstName).not.toBe("Anonyme");
  });
});
