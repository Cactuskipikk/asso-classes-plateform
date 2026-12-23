import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { getTestDatabaseUrl } from "../tests/support/test-database";
import { signIn } from "./support";

const prisma = new PrismaClient({ datasources: { db: { url: getTestDatabaseUrl() } } });

test.afterAll(() => prisma.$disconnect());

/** Gives Yusuf 70 courses this year, on a course kept out of the planning. */
async function seventyCourses() {
  const yusuf = await prisma.user.findFirstOrThrow({
    where: { firstName: "Yusuf", role: "STUDENT" },
    include: { class: { include: { courseSchedules: true } } },
  });
  const model = yusuf.class!.courseSchedules[0];
  const course = await prisma.courseSchedule.create({
    data: {
      classId: model.classId,
      teacherId: model.teacherId,
      roomId: model.roomId,
      dayOfWeek: model.dayOfWeek,
      startTime: "06:00",
      endTime: "06:30",
      schoolYearId: model.schoolYearId,
      active: false,
    },
  });
  const start = Date.UTC(2026, 8, 2, 10);
  await prisma.courseSession.createMany({
    data: Array.from({ length: 70 }, (_, i) => ({
      courseScheduleId: course.id,
      date: new Date(start + i * 86_400_000),
      status: "COMPLETED",
    })),
  });
  const sessions = await prisma.courseSession.findMany({ where: { courseScheduleId: course.id } });
  await prisma.attendance.createMany({
    data: sessions.map((s) => ({ courseSessionId: s.id, studentId: yusuf.id, status: "PRESENT" })),
  });
  return async () => {
    await prisma.courseReward.deleteMany({ where: { studentId: yusuf.id } });
    await prisma.attendance.deleteMany({ where: { courseSession: { courseScheduleId: course.id } } });
    await prisma.courseSession.deleteMany({ where: { courseScheduleId: course.id } });
    await prisma.courseSchedule.delete({ where: { id: course.id } });
  };
}

test("a student reaches 70 courses and the office hands over the reward", async ({ browser }) => {
  const cleanUp = await seventyCourses();
  try {
    const parent = await (await browser.newContext()).newPage();
    await signIn(parent, "parent");
    await parent.goto("/fr/dashboard/children");
    const card = (name: string) =>
      parent.locator("div.overflow-hidden").filter({ hasText: name }).getByTestId("course-goal");
    await expect(card("Yusuf Ozturk").getByText("Objectif atteint")).toBeVisible();
    await expect(card("Yusuf Ozturk").getByText(/La récompense sera remise par l'école/)).toBeVisible();
    await expect(card("Zeynep Ozturk").getByText(/^Encore \d+ cours avant la récompense$/)).toBeVisible();

    const admin = await (await browser.newContext()).newPage();
    await signIn(admin, "admin");
    await admin.goto("/fr/dashboard");
    const rewards = admin.getByRole("region", { name: "Récompenses des 70 cours" });
    await expect(rewards.getByText(/1 élève a atteint 70 cours/)).toBeVisible();
    const row = rewards.getByRole("listitem").filter({ hasText: "Yusuf Ozturk" });
    await row.getByRole("button", { name: "Marquer comme remise" }).click();
    await expect(row.getByText(/^Remise le /)).toBeVisible();
    await expect(rewards.getByText("Toutes les récompenses ont été remises.")).toBeVisible();
    await admin.screenshot({ path: "test-results/course-rewards.png" });

    await parent.reload();
    await expect(card("Yusuf Ozturk").getByText(/^Bravo ! Récompense remise le /)).toBeVisible();

    // A reward ticked by mistake can be undone.
    await row.getByRole("button", { name: "Annuler la remise" }).click();
    await admin.getByRole("dialog").getByRole("button", { name: "Annuler la remise" }).click();
    await expect(row.getByRole("button", { name: "Marquer comme remise" })).toBeVisible();
  } finally {
    await cleanUp();
  }
});
