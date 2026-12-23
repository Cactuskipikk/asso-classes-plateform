import { beforeEach, describe, expect, it, vi } from "vitest";
import * as students from "@/app/api/students/route";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  await prisma.user.update({
    where: { id: school.a.student.id },
    data: { firstName: "Yusuf", lastName: "Öztürk" },
  });
});

describe("searching students (056)", () => {
  it("finds the same student whatever the case, accents or name order", async () => {
    signInAs(school.admin);
    for (const search of ["yusuf", "YUSUF", "ozturk yusuf", "Öztürk"]) {
      const { body } = await call(students.GET, { query: { search } });
      expect(body.map((s: { id: string }) => s.id)).toEqual([school.a.student.id]);
    }
    const none = await call(students.GET, { query: { search: "yusuf martin" } });
    expect(none.body).toEqual([]);
  });
});
