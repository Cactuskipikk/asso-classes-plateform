import { beforeEach, describe, expect, it, vi } from "vitest";
import * as members from "@/app/api/board-members/route";
import * as memberById from "@/app/api/board-members/[id]/route";
import * as attendances from "@/app/api/meetings/[id]/attendances/route";
import { inOffice, meetingRoster } from "@/lib/board";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

const add = (body: Record<string, unknown>) =>
  call(members.POST, { body: { firstName: "Ayşe", lastName: "Bulut", startDate: "2026-09-01", ...body } });
const list = async () =>
  (await call(members.GET)).body as Array<{
    id: string;
    marked: number;
    presence: { meetings: number; present: number };
  }>;
const meetingOn = (day: string) =>
  prisma.boardMeeting.create({ data: { date: new Date(day), schoolYearId: school.year.id } });
const mark = (meetingId: string, marks: Array<[string, boolean]>) =>
  call(attendances.PUT, {
    params: { id: meetingId },
    body: { attendances: marks.map(([memberId, present]) => ({ memberId, present })) },
  });

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  signInAs(school.admin);
});

describe("a mandate", () => {
  it("includes its first and last days", () => {
    const member = { id: "m", startDate: "2026-09-01", endDate: "2026-12-31" };
    expect(inOffice(member, "2026-08-31")).toBe(false);
    expect(inOffice(member, new Date("2026-09-01"))).toBe(true);
    expect(inOffice(member, "2026-12-31T19:00:00.000Z")).toBe(true);
    expect(inOffice(member, "2027-01-01")).toBe(false);
    expect(inOffice({ ...member, endDate: null }, "2030-01-01")).toBe(true);
    // Marked at a meeting: still listed there, mandate or not.
    const meeting = { date: "2027-02-01", attendances: [{ memberId: "m" }] };
    expect(meetingRoster([member], meeting)).toEqual([member]);
  });
});

describe("board members (036)", () => {
  it("are kept by the administrator only, with or without an account", async () => {
    const created = await add({ position: "Trésorière", userId: school.a.parent.id });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ position: "Trésorière", userId: school.a.parent.id });
    expect((await add({ userId: "nobody" })).status).toBe(400);
    expect((await add({ endDate: "2026-08-01" })).status).toBe(400);
    expect((await add({})).status).toBe(201);

    signInAs(school.a.teacher);
    expect((await call(members.GET)).status).toBe(403);
    expect((await add({})).status).toBe(403);
  });

  it("are marked only at the meetings of their mandate, which a later change keeps", async () => {
    const before = await meetingOn("2026-09-20");
    const during = await meetingOn("2026-10-18");
    const ayse = (await add({ startDate: "2026-10-01" })).body.id as string;
    const omar = (await add({ firstName: "Omar", lastName: "Kaya", startDate: "2026-09-01" })).body.id as string;

    expect((await mark(before.id, [[ayse, true]])).body).toEqual({
      error: "not_in_office",
      memberIds: [ayse],
    });
    expect((await mark(before.id, [[omar, true]])).status).toBe(200);
    expect((await mark(during.id, [[ayse, true], [omar, false]])).status).toBe(200);

    // Omar leaves before the October meeting: it keeps his attendance.
    const update = await call(memberById.PUT, {
      params: { id: omar },
      body: { firstName: "Omar", lastName: "Kaya", startDate: "2026-09-01", endDate: "2026-09-30" },
    });
    expect(update.status).toBe(200);
    expect(await prisma.boardAttendance.count({ where: { boardMeetingId: during.id } })).toBe(2);
    expect((await mark(during.id, [[omar, true]])).status).toBe(200);

    const presence = Object.fromEntries((await list()).map((m) => [m.id, m.presence]));
    expect(presence[ayse]).toEqual({ meetings: 1, present: 1 });
    expect(presence[omar]).toEqual({ meetings: 2, present: 2 });
  });

  it("can be deleted only before being marked", async () => {
    const meeting = await meetingOn("2026-10-18");
    const marked = (await add({})).body.id as string;
    const mistake = (await add({ firstName: "Erreur" })).body.id as string;
    await mark(meeting.id, [[marked, false]]);

    expect((await call(memberById.DELETE, { params: { id: marked } })).body).toEqual({
      error: "in_use",
      marked: 1,
    });
    expect((await call(memberById.DELETE, { params: { id: mistake } })).status).toBe(200);
    expect((await list()).map((m) => m.id)).toEqual([marked]);
  });
});
