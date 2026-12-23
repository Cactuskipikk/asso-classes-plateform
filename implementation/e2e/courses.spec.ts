import { expect, test } from "@playwright/test";
import { signIn } from "./support";

test("teachers and students see their own courses, without management buttons", async ({
  browser,
}) => {
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, "admin");
  const get = async (path: string) => (await admin.request.get(path)).json();
  const [courses, room] = [
    await get("/api/courses"),
    await (await admin.request.post("/api/rooms", { data: { name: "Salle midi" } })).json(),
  ];
  // The seeded course: other tests add courses to the same class.
  const own = courses.find(
    (c: { class: { name: string } | null; startTime: string }) =>
      c.class?.name === "Religion - Niveau 1" && c.startTime === "09:00"
  );
  // Outside the hours the timetable used to be limited to.
  await admin.request.post("/api/courses", {
    data: {
      classId: own.class.id,
      teacherId: own.teacher.id,
      roomId: room.id,
      dayOfWeek: 2,
      startTime: "12:30",
      endTime: "13:30",
      isCollective: false,
    },
  });

  for (const role of ["teacher", "student"] as const) {
    const page = await (await browser.newContext()).newPage();
    await signIn(page, role);
    await page.goto("/fr/dashboard/courses");
    await expect(page.getByRole("heading", { name: "Mes cours", level: 1 })).toBeVisible();
    await expect(page.getByText("12:30-13:30").locator("visible=true")).toHaveCount(1);
    await expect(page.getByText("Arabe - Débutant").locator("visible=true")).toHaveCount(
      role === "teacher" ? 1 : 0
    );
    await expect(page.getByRole("button", { name: "Ajouter un cours" })).toHaveCount(0);

    await page.getByRole("button", { name: /09:00-10:30/ }).click();
    await expect(page.getByText("Réviser les leçons du jour").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Annuler le cours" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Ouvrir la séance" })).toHaveCount(
      role === "teacher" ? 1 : 0
    );
    if (role === "teacher") {
      await page.getByRole("link", { name: "Ouvrir la séance" }).click();
      await expect(page.getByLabel("Contenu")).toHaveValue("Cours complété avec succès");
    }
  }

  await admin.setViewportSize({ width: 1280, height: 800 });
  await admin.goto("/fr/dashboard/courses");
  await expect(admin.getByRole("button", { name: "Ajouter un cours" })).toBeVisible();
  await expect(admin.getByText("12:30-13:30").locator("visible=true")).toHaveCount(1);
  await admin.screenshot({ path: "test-results/courses.png" });

  // Administrators read the attendance but do not take it.
  await admin.getByRole("button", { name: /09:00-10:30/ }).first().click();
  await admin.getByRole("link", { name: "Ouvrir la séance" }).first().click();
  await expect(admin.getByLabel("Contenu")).toBeVisible();
  await expect(admin.getByRole("group", { name: "Yusuf Ozturk" })).toBeVisible();
  await expect(admin.getByRole("region", { name: "Arrivée du professeur" })).toBeVisible();
  for (const name of ["Présent", "Absent", "Tous présents", "Badger mon arrivée"]) {
    await expect(admin.getByRole("button", { name, exact: true })).toHaveCount(0);
  }
  await admin.screenshot({ path: "test-results/session-admin.png" });
});
