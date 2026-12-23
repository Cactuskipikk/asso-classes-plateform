import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as attendance from "@/app/api/attendance/route";
import * as register from "@/app/api/auth/register/route";
import * as substitute from "@/app/api/courses/[id]/substitute/route";
import * as decisions from "@/app/api/meetings/[id]/decisions/route";
import * as notifications from "@/app/api/notifications/route";
import * as review from "@/app/api/registrations/[familyId]/route";
import * as sessionById from "@/app/api/sessions/[id]/route";
import { nextDateKeys } from "@/lib/center-time";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import {
  createSchool,
  createSession,
  createUser,
  resetDatabase,
  type School,
} from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Who received a notification of this type, as fixture names. */
async function recipients(type: string) {
  const rows = await prisma.notification.findMany({ where: { type } });
  const names = new Map<string, string>([
    [school.admin.id, "admin"],
    [school.substitute.id, "substitute"],
    ...(["a", "b"] as const).flatMap((g) =>
      (["teacher", "parent", "student"] as const).map(
        (r) => [school[g][r].id, `${g}.${r}`] as [string, string]
      )
    ),
  ]);
  return rows.map((r) => names.get(r.userId) ?? r.userId).sort();
}

describe("the notification service", () => {
  it("creates one notification per person and event, following their settings", async () => {
    await prisma.user.update({
      where: { id: school.a.parent.id },
      data: { notifyEmail: false },
    });
    const event = { type: "COURSE_CANCELLED" as const, key: "event-1", params: { x: 1 } };
    const ids = [school.a.parent.id, school.a.student.id, school.a.parent.id];
    expect(await notify(ids, event)).toBe(2);
    expect(await notify(ids, event)).toBe(0);
    const rows = await prisma.notification.findMany({ orderBy: { userId: "asc" } });
    expect(rows).toHaveLength(2);
    const parent = rows.find((r) => r.userId === school.a.parent.id);
    // Push wanted, but no device to send it to (030).
    expect(parent).toMatchObject({ emailStatus: null, pushStatus: "SKIPPED" });
  });

  it("never fails the action that triggered it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await notify(["missing"], { type: "COURSE_CANCELLED", key: "k" })).toBe(0);
    // A value that cannot be saved makes the write fail.
    const broken: Record<string, unknown> = {};
    broken.self = broken;
    expect(
      await notify([school.admin.id], { type: "COURSE_CANCELLED", key: "k", params: broken as never })
    ).toBe(0);
    expect(console.error).toHaveBeenCalled();
  });

  it("only lists one's own notifications", async () => {
    await notify([school.a.parent.id], { type: "COURSE_CANCELLED", key: "k" });
    signInAs(school.b.parent);
    expect((await call(notifications.GET)).body).toEqual([]);
    signInAs(school.a.parent);
    expect((await call(notifications.GET)).body).toHaveLength(1);
  });
});

describe("registrations", () => {
  const apply = () =>
    call(register.POST, {
      body: {
        parent: {
          firstName: "Claire",
          lastName: "Martin",
          email: "claire@famille.test",
          password: "Parent123!",
          phone: "0600000000",
          gdprConsent: true,
        },
        children: [
          {
            firstName: "Ana",
            lastName: "Martin",
            email: "ana@famille.test",
            password: "Enfant123!",
            gender: "F",
            birthDate: "2017-05-01",
          },
        ],
      },
    });
  const family = () =>
    prisma.user.findMany({
      where: { email: { endsWith: "@famille.test" } },
      orderBy: { role: "asc" },
    });

  it("tell the administrators, then the family, of each step", async () => {
    const otherAdmin = await createUser("ADMIN");
    const retired = await createUser("ADMIN");
    await prisma.user.update({ where: { id: retired.id }, data: { active: false } });
    await apply();
    expect(await recipients("REGISTRATION_SUBMITTED")).toEqual(["admin", otherAdmin.id].sort());
    const [parent, child] = await family();

    signInAs(school.admin);
    await call(review.POST, {
      params: { familyId: parent.id },
      body: { decision: "APPROVE", children: [{ id: child.id, classId: school.a.cls.id }] },
    });
    expect(await recipients("REGISTRATION_APPROVED")).toEqual([child.id, parent.id].sort());
    const [approved] = await prisma.notification.findMany({
      where: { type: "REGISTRATION_APPROVED" },
    });
    expect(approved.params).toEqual({ names: "Ana" });
  });

  it("tell a rejected family why, and let it apply again", async () => {
    await apply();
    const [parent] = await family();
    signInAs(school.admin);
    await call(review.POST, {
      params: { familyId: parent.id },
      body: { decision: "REJECT", reason: "Classe complète" },
    });
    expect(await recipients("REGISTRATION_REJECTED")).toEqual([parent.id]);
    expect((await apply()).status).toBe(201);
  });
});

describe("courses", () => {
  const [day] = nextDateKeys(6, 1);

  it("a cancelled session is announced to its families and teachers only", async () => {
    const session = await createSession(school.a.course.id, `${day}T11:00:00Z`);
    await prisma.courseSession.update({
      where: { id: session.id },
      data: { substituteId: school.substitute.id },
    });
    signInAs(school.admin);
    const cancel = () =>
      call(sessionById.PUT, {
        method: "PUT",
        params: { id: session.id },
        body: { status: "CANCELLED", cancelReason: "Salle indisponible" },
      });
    await cancel();
    expect(await recipients("COURSE_CANCELLED")).toEqual(
      ["a.parent", "a.student", "a.teacher", "substitute"].sort()
    );
    // A content change does not announce anything.
    await call(sessionById.PUT, { method: "PUT", params: { id: session.id }, body: { status: "SCHEDULED" } });
    await call(sessionById.PUT, { method: "PUT", params: { id: session.id }, body: { content: "x" } });
    expect(await prisma.notification.count()).toBe(4);
  });

  it("a substitution is announced to the substitute, the teacher and the families", async () => {
    signInAs(school.admin);
    const assign = (substituteId: string | null) =>
      call(substitute.PUT, {
        method: "PUT",
        params: { id: school.a.course.id },
        body: { date: day, substituteId },
      });
    await assign(school.substitute.id);
    expect(await recipients("SUBSTITUTE_ASSIGNED")).toEqual(["substitute"]);
    expect(await recipients("SUBSTITUTION_IN_CLASS")).toEqual(
      ["a.parent", "a.student", "a.teacher"].sort()
    );
    // Saving the same substitute again tells nobody.
    await assign(school.substitute.id);
    expect(await prisma.notification.count()).toBe(4);

    const other = await createUser("TEACHER");
    await assign(other.id);
    expect(await recipients("SUBSTITUTE_REMOVED")).toEqual(["substitute"]);
    expect(await recipients("SUBSTITUTE_ASSIGNED")).toEqual([other.id, "substitute"].sort());
    expect(await prisma.notification.count({ where: { type: "SUBSTITUTION_IN_CLASS" } })).toBe(6);
  });
});

describe("other events", () => {
  it("a board decision is announced to the other administrators", async () => {
    const other = await createUser("ADMIN");
    const meeting = await prisma.boardMeeting.create({
      data: { date: new Date("2026-12-01"), schoolYearId: school.year.id },
    });
    signInAs(school.admin);
    await call(decisions.POST, {
      params: { id: meeting.id },
      body: { description: "Acheter des tapis" },
    });
    expect(await recipients("DECISION_CREATED")).toEqual([other.id]);
  });

  it("three absences in a row alert the parent once", async () => {
    signInAs(school.a.teacher);
    const absent = async (date: string) => {
      const session = await createSession(school.a.course.id, date);
      return call(attendance.POST, {
        body: {
          courseSessionId: session.id,
          attendances: [{ studentId: school.a.student.id, status: "ABSENT" }],
        },
      });
    };
    await absent("2026-11-21T11:00:00Z");
    await absent("2026-11-28T11:00:00Z");
    const last = await absent("2026-12-05T11:00:00Z");
    // Saving the last register again changes nothing.
    await call(attendance.POST, {
      body: {
        courseSessionId: last.body[0].courseSessionId,
        attendances: [{ studentId: school.a.student.id, status: "ABSENT" }],
      },
    });
    expect(await recipients("ABSENCE_ALERT")).toEqual(["a.parent"]);
  });
});
