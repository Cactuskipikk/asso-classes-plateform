import { beforeEach, describe, expect, it, vi } from "vitest";
import * as decision from "@/app/api/decisions/[id]/route";
import * as due from "@/app/api/decisions/due/route";
import * as meetingById from "@/app/api/meetings/[id]/route";
import { JOBS } from "@/lib/jobs";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;
let decisionId: string;
let meetingId: string;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  const meeting = await prisma.boardMeeting.create({
    data: { date: new Date("2026-09-10T18:00:00Z"), schoolYearId: school.year.id },
  });
  meetingId = meeting.id;
  decisionId = (
    await prisma.boardDecision.create({
      data: {
        boardMeetingId: meeting.id,
        description: "Acheter des tableaux blancs",
        reviewDate: new Date("2026-12-10T18:00:00Z"),
      },
    })
  ).id;
  signInAs(school.admin);
});

const review = (body: unknown) =>
  call(decision.PUT, { method: "PUT", params: { id: decisionId }, body });
const dueIds = async () => (await call(due.GET)).body.map((d: { id: string }) => d.id);

describe("the 3-month review", () => {
  it("is reserved to administrators", async () => {
    for (const user of [school.a.teacher, school.a.parent]) {
      signInAs(user);
      expect((await review({ applied: true })).status).toBe(403);
      expect((await call(due.GET)).status).toBe(403);
    }
  });

  it("needs a reason when the decision was not applied", async () => {
    expect((await review({ applied: false })).status).toBe(400);
    expect((await review({ applied: false, notAppliedReason: "   " })).status).toBe(400);
    const { status, body } = await review({ applied: false, notAppliedReason: "Pas de budget" });
    expect(status).toBe(200);
    expect(body).toMatchObject({ applied: false, notAppliedReason: "Pas de budget" });
    expect(body.reviewedAt).toBeTruthy();
  });

  it("leaves the due list but stays in the meeting's history", async () => {
    expect(await dueIds()).toEqual([decisionId]);
    await review({ applied: true });
    expect(await dueIds()).toEqual([]);
    const meeting = await call(meetingById.GET, { params: { id: meetingId } });
    expect(meeting.body.decisions).toEqual([
      expect.objectContaining({ id: decisionId, applied: true }),
    ]);
  });

  it("can be corrected or undone", async () => {
    await review({ applied: false, notAppliedReason: "Pas de budget" });
    // Corrected to "applied": the old reason goes.
    const { body } = await review({ applied: true });
    expect(body).toMatchObject({ applied: true, notAppliedReason: null });
    const undone = await review({ applied: null });
    expect(undone.body).toMatchObject({ applied: null, reviewedAt: null });
    expect(await dueIds()).toEqual([decisionId]);
  });

  it("stays possible once the year is closed", async () => {
    await prisma.schoolYear.update({
      where: { id: school.year.id },
      data: { active: false, closedAt: new Date() },
    });
    expect(await dueIds()).toEqual([decisionId]);
    expect((await review({ applied: true })).status).toBe(200);
  });

  it("is not due before its date", async () => {
    await prisma.boardDecision.update({
      where: { id: decisionId },
      data: { reviewDate: new Date(Date.now() + 2 * 24 * 3600 * 1000) },
    });
    expect(await dueIds()).toEqual([]);
  });
});

describe("the review reminder", () => {
  it("tells each administrator once", async () => {
    await JOBS["decision-reviews"]("2026-12-10");
    await JOBS["decision-reviews"]("2026-12-11");
    const reminders = await prisma.notification.findMany({
      where: { type: "DECISION_REVIEW_DUE" },
    });
    expect(reminders.map((n) => n.userId)).toEqual([school.admin.id]);
    expect(reminders[0].params).toEqual({
      date: "2026-09-10",
      description: "Acheter des tableaux blancs",
    });
  });

  it("does not come before the date, nor after the review", async () => {
    await JOBS["decision-reviews"]("2026-12-09");
    await review({ applied: true });
    await JOBS["decision-reviews"]("2026-12-10");
    expect(await prisma.notification.count({ where: { type: "DECISION_REVIEW_DUE" } })).toBe(0);
  });
});

describe("deleting a meeting", () => {
  const remove = (id: string) => call(meetingById.DELETE, { method: "DELETE", params: { id } });

  it("is refused while it has decisions, which are followed", async () => {
    const res = await remove(meetingId);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "in_use", decisions: 1 });
    expect(await prisma.boardMeeting.count({ where: { id: meetingId } })).toBe(1);
  });

  it("removes an empty meeting with its attendance", async () => {
    const member = await prisma.boardMember.create({
      data: { firstName: "Ayşe", lastName: "Bulut", startDate: new Date("2026-09-01") },
    });
    const empty = await prisma.boardMeeting.create({
      data: {
        date: new Date("2026-10-08T18:00:00Z"),
        schoolYearId: school.year.id,
        attendances: { create: [{ memberId: member.id, present: true }] },
      },
    });
    signInAs(school.a.teacher);
    expect((await remove(empty.id)).status).toBe(403);
    signInAs(school.admin);
    expect((await remove(empty.id)).status).toBe(200);
    expect(await prisma.boardMeeting.count({ where: { id: empty.id } })).toBe(0);
    expect(await prisma.boardAttendance.count()).toBe(0);
    expect((await remove(empty.id)).status).toBe(404);
  });
});
