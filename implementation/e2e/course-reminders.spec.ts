import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { centerDateKey, centerDateTime, shiftDay } from "../src/lib/center-time";
import { getTestDatabaseUrl } from "../tests/support/test-database";
import { accounts, signIn, toastMessage } from "./support";

const prisma = new PrismaClient({ datasources: { db: { url: getTestDatabaseUrl() } } });

test.afterAll(() => prisma.$disconnect());

test("a student sees their next course and chooses when to be reminded", async ({ page }) => {
  const student = await prisma.user.findUniqueOrThrow({
    where: { email: accounts.student.email },
    include: { class: { include: { courseSchedules: true } } },
  });
  const course = student.class!.courseSchedules[0];
  const tomorrow = shiftDay(centerDateKey(new Date()), 1);
  const created = await Promise.all([
    prisma.courseSession.create({
      data: {
        courseScheduleId: course.id,
        date: centerDateTime(shiftDay(tomorrow, -7), "12:00"),
        status: "COMPLETED",
        homework: "Lire la page 12",
      },
    }),
    prisma.courseSession.create({
      data: { courseScheduleId: course.id, date: centerDateTime(tomorrow, "12:00") },
    }),
  ]);
  try {
    await signIn(page, "student");
    // Other tests may leave a course of the same class today, which then comes
    // first: the details of the next course are checked in tests/api.
    const next = page.getByRole("region", { name: "Prochain cours" });
    await expect(next).toContainText(student.class!.name);
    await expect(next).toContainText(/\d{2}:\d{2}–\d{2}:\d{2}/);
    await expect(next.getByText("Aucun cours prévu")).toHaveCount(0);
    await page.screenshot({ path: "test-results/next-course.png" });

    await page.goto("/fr/dashboard/settings");
    const reminder = page.getByRole("combobox", { name: "Rappel de cours" });
    await expect(reminder).toHaveText("La veille");
    await reminder.click();
    await page.getByRole("option", { name: "Deux jours avant" }).click();
    await page.getByRole("button", { name: "Enregistrer" }).first().click();
    await expect(toastMessage(page, "Enregistré", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Rappel de cours" })).toHaveText("Deux jours avant");
  } finally {
    await prisma.courseSession.deleteMany({ where: { id: { in: created.map((s) => s.id) } } });
    await prisma.user.update({ where: { id: student.id }, data: { courseReminderDays: 1 } });
  }
});
