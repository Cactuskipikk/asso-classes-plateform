import { expect, test, type Page } from "@playwright/test";
import { centerDayOfWeek } from "../src/lib/center-time";
import { createTeacher, signIn } from "./support";

const substitute = { email: "remi@example.test", password: "Remplace123!" };

async function signInSubstitute(page: Page) {
  await page.goto("/fr/login");
  await page.locator('input[type="email"]').fill(substitute.email);
  await page.locator('input[type="password"]').fill(substitute.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test("an administrator assigns a substitute, who runs that session only", async ({
  browser,
}) => {
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, "admin");
  const get = async (path: string) => (await admin.request.get(path)).json();
  const [classes, teachers, courses] = [
    await get("/api/classes"),
    await get("/api/teachers"),
    await get("/api/courses"),
  ];
  const cls = classes.find((c: { name: string }) => c.name === "Religion - Niveau 1");
  const teacher = teachers.find((t: { email: string }) => t.email === "teacher1@mustafa.edu");
  await admin.request.post("/api/teachers", {
    data: { ...substitute, firstName: "Rémi", lastName: "Placant", teacherType: "SUBSTITUTE" },
  });
  const room = await (
    await admin.request.post("/api/rooms", { data: { name: "Salle remplacement" } })
  ).json();
  const titular = await createTeacher(admin, "Tess", "Titulaire");
  await admin.request.post("/api/courses", {
    data: {
      classId: cls.id,
      teacherId: titular.id,
      roomId: room.id,
      dayOfWeek: centerDayOfWeek(new Date()),
      // All day long, so that the substitute can badge whenever the test runs.
      startTime: "00:00",
      endTime: "23:59",
      isCollective: false,
    },
  });

  await admin.goto("/fr/dashboard/courses");
  await admin.getByRole("button", { name: /Salle remplacement/ }).first().click();
  const form = admin.getByRole("region", { name: "Remplacement" });
  await form.getByLabel("Remplaçant").click();
  await admin.getByRole("option", { name: "Rémi Placant" }).click();
  await form.getByRole("button", { name: "Affecter" }).click();
  await expect(form.getByRole("status")).toHaveText("Remplacement enregistré.");
  await expect(admin.getByText("Remplacé par Rémi Placant")).toBeVisible();
  await admin.screenshot({ path: "test-results/substitute-admin.png", fullPage: true });

  const page = await (await browser.newContext()).newPage();
  await signInSubstitute(page);
  await page.goto("/fr/dashboard/courses");
  const card = page.getByRole("group", { name: "Religion - Niveau 1" });
  await expect(card.getByText(/^Vous remplacez /)).toBeVisible();
  await page.screenshot({ path: "test-results/substitute-courses.png", fullPage: true });
  await card.getByRole("link", { name: "Ouvrir la séance" }).click();
  await expect(page.getByText(/^Rémi Placant remplace .* pour cette séance\.$/)).toBeVisible();
  await page.getByRole("button", { name: "Badger mon arrivée" }).click();
  await expect(page.getByText(/^Arrivé à /)).toBeVisible();
  await page.getByRole("button", { name: "Tous présents" }).click();
  await page.getByLabel("Contenu").fill("Séance assurée par le remplaçant");
  await page.getByRole("button", { name: "Clôturer le cours" }).click();
  await expect(page.getByText("Cours clôturé")).toBeVisible();

  // Nothing else from the usual teacher's courses.
  const seeded = courses.find(
    (c: { teacher: { id: string } }) => c.teacher.id === teacher.id
  );
  const [past] = await get(`/api/courses/${seeded.id}/sessions`);
  expect((await page.request.get(`/api/sessions/${past.id}`)).status()).toBe(403);
  expect((await page.request.get("/api/courses")).ok()).toBe(true);
  expect(await (await page.request.get("/api/courses")).json()).toEqual([]);
});
