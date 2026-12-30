import { expect, test } from "@playwright/test";
import { centerDayOfWeek } from "../src/lib/center-time";
import { createTeacher, signIn, signInWith, toastMessage } from "./support";

const DAYS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

test("a collective course gathers every class, with a searchable register", async ({
  browser,
}) => {
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, "admin");
  const get = async (path: string) => (await admin.request.get(path)).json();
  const teacher = await createTeacher(admin, "Colette", "Collectif");
  const room = await (
    await admin.request.post("/api/rooms", { data: { name: "Grande salle" } })
  ).json();

  const created = await admin.request.post("/api/courses", {
    data: {
      teacherId: teacher.id,
      roomId: room.id,
      dayOfWeek: centerDayOfWeek(new Date()),
      startTime: "00:00",
      endTime: "23:59",
      isCollective: true,
    },
  });
  expect(created.status()).toBe(201);
  const course = await created.json();

  try {
    // The office creates one without choosing a class; a busy room is named.
    await admin.goto("/fr/dashboard/courses");
    await admin.getByRole("button", { name: "Ajouter un cours" }).click();
    const dialog = admin.getByRole("dialog");
    await dialog.getByLabel(/Cours collectif/).check();
    await expect(dialog.getByText("Pas de classe : le cours concerne tous les élèves.")).toBeVisible();
    await expect(dialog.getByText("Classe", { exact: true })).toHaveCount(0);
    const [teacherBox, roomBox, dayBox] = await dialog.getByRole("combobox").all();
    await teacherBox.click();
    await admin.getByRole("option", { name: "Colette Collectif" }).click();
    await roomBox.click();
    await admin.getByRole("option", { name: "Grande salle" }).click();
    await dayBox.click();
    await admin.getByRole("option", { name: DAYS[centerDayOfWeek(new Date())] }).click();
    await admin.screenshot({ path: "test-results/collective-form.png" });
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await expect(
      toastMessage(admin, "Salle déjà prise : Grande salle accueille « Cours collectif » de 00:00 à 23:59.")
    ).toBeVisible();
    await admin.keyboard.press("Escape");

    const page = await (await browser.newContext()).newPage();
    await signInWith(page, teacher);

    await page.goto("/fr/dashboard/attendance");
    await page.getByRole("combobox").click();
    await page.getByRole("option", { name: /Cours collectif · 00:00/ }).click();
    await expect(page.getByText(/Un élève non marqué n'est pas compté absent/)).toBeVisible();
    // Marking everyone present makes no sense for a course open to all.
    await expect(page.getByRole("button", { name: "Tous présents" })).toHaveCount(0);

    const yusuf = page.getByRole("group", { name: "Yusuf Ozturk" });
    const zeynep = page.getByRole("group", { name: /^Zeynep / });
    await expect(yusuf).toBeVisible();
    await expect(zeynep).toBeVisible();

    // Search ignores case and accents.
    await page.getByRole("searchbox", { name: "Rechercher un élève" }).fill("YÜS");
    await expect(yusuf).toBeVisible();
    await expect(zeynep).toHaveCount(0);
    await page.screenshot({ path: "test-results/collective-register.png" });

    await yusuf.getByRole("button", { name: "Présent" }).click();
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Enregistré" })).toBeVisible();

    const [session] = await get(`/api/courses/${course.id}/sessions`);
    const saved = await get(`/api/sessions/${session.id}`);
    expect(saved.attendances.map((a: { status: string }) => a.status)).toEqual(["PRESENT"]);
  } finally {
    await admin.request.delete(`/api/courses/${course.id}`);
  }
});
