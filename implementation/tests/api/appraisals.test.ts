import { beforeEach, describe, expect, it, vi } from "vitest";
import * as appraisals from "@/app/api/students/[id]/appraisals/route";
import * as followUp from "@/app/api/students/[id]/follow-up/route";
import { studentAnonymisation } from "@/lib/erasure";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

const give = (body: Record<string, unknown>, id = school.a.student.id) =>
  call(appraisals.POST, { params: { id }, body });
const read = (id = school.a.student.id) => call(appraisals.GET, { params: { id } });

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
});

describe("a general appraisal (020)", () => {
  it("is given by the student's teacher, with a level and a short comment", async () => {
    signInAs(school.a.teacher);
    const given = await give({ level: "IN_PROGRESS", comment: "  Lit sans aide.  " });
    expect(given.status).toBe(201);
    expect(given.body).toMatchObject({
      level: "IN_PROGRESS",
      comment: "Lit sans aide.",
      author: { firstName: school.a.teacher.firstName },
    });
    expect((await give({ level: "EXCELLENT" })).status).toBe(400);
    expect((await give({ level: "ACQUIRED", comment: "x".repeat(501) })).status).toBe(400);
    expect((await give({ level: "ACQUIRED" }, school.b.student.id)).status).toBe(403);

    signInAs(school.a.parent);
    expect((await give({ level: "ACQUIRED" })).status).toBe(403);
  });

  it("keeps its history for the teacher; the family sees the last one", async () => {
    signInAs(school.a.teacher);
    await give({ level: "LEARNING", comment: "Débute." });
    await prisma.studentAppraisal.updateMany({ data: { createdAt: new Date("2026-10-01") } });
    await give({ level: "IN_PROGRESS" });

    const history = await read();
    expect(history.body.map((a: { level: string }) => a.level)).toEqual(["IN_PROGRESS", "LEARNING"]);

    for (const reader of [school.a.parent, school.a.student]) {
      signInAs(reader);
      const latest = await read();
      expect(latest.body).toHaveLength(1);
      expect(latest.body[0]).toMatchObject({ level: "IN_PROGRESS", comment: null });
      const follow = await call(followUp.GET, { params: { id: school.a.student.id } });
      expect(follow.body.appraisal).toMatchObject({ level: "IN_PROGRESS" });
    }

    signInAs(school.b.parent);
    expect((await read()).status).toBe(403);
  });

  it("is deleted with the child's data on erasure", async () => {
    signInAs(school.a.teacher);
    await give({ level: "LEARNING", comment: "Difficultés à la maison." });
    const student = await prisma.user.findUniqueOrThrow({
      where: { id: school.a.student.id },
      include: { parent: { select: { firstName: true, lastName: true } } },
    });
    await prisma.$transaction(await studentAnonymisation(student));
    expect(await prisma.studentAppraisal.count()).toBe(0);
  });
});
