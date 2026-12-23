import { expect, test } from "@playwright/test";
import { centerDayOfWeek } from "../src/lib/center-time";
import { createTeacher, signIn, signInWith } from "./support";

test("a teacher runs a whole session, then reopens it without losing anything", async ({
  browser,
}) => {
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, "admin");
  const get = async (path: string) => (await admin.request.get(path)).json();
  const classes = await get("/api/classes");
  const cls = classes.find((c: { name: string }) => c.name === "Religion - Niveau 1");
  const teacher = await createTeacher(admin, "Paul", "Pointage");
  await admin.request.post("/api/students", {
    data: {
      email: "second@example.test",
      password: "Second123!",
      firstName: "Second",
      lastName: "Eleve",
      gender: "F",
      birthDate: "2016-01-01",
      classId: cls.id,
    },
  });
  const room = await (
    await admin.request.post("/api/rooms", { data: { name: "Salle test" } })
  ).json();
  const course = await (
    await admin.request.post("/api/courses", {
      data: {
        classId: cls.id,
        teacherId: teacher.id,
        roomId: room.id,
        dayOfWeek: centerDayOfWeek(new Date()),
        startTime: "00:00",
        endTime: "23:59",
        isCollective: false,
      },
    })
  ).json();
  const sessions = () => get(`/api/courses/${course.id}/sessions`);

  const page = await (await browser.newContext()).newPage();
  await signInWith(page, teacher);
  const open = async () => {
    await page.goto("/fr/dashboard/attendance");
    await page.getByRole("combobox").click();
    await page.getByRole("option", { name: /00:00/ }).click();
    await expect(page.getByRole("heading", { name: "Présences", level: 2 })).toBeVisible();
  };
  const yusuf = page.getByRole("group", { name: "Yusuf Ozturk" });
  const second = page.getByRole("group", { name: "Second Eleve" });
  const save = async () => {
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Enregistré" })).toBeVisible();
  };

  // Opening the register assumes nothing and creates nothing.
  await open();
  await expect(yusuf.getByText("Non pointé")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  expect(await sessions()).toHaveLength(0);

  // The teacher badges first: this creates the session.
  await page.getByRole("button", { name: "Badger mon arrivée" }).click();
  await expect(page.getByText(/^Arrivé à \d\d:\d\d$/)).toBeVisible();
  expect(await sessions()).toHaveLength(1);
  await page.screenshot({ path: "test-results/check-in.png" });

  await yusuf.getByRole("button", { name: "Présent" }).click();
  await save();

  const [session] = await sessions();
  const read = async () =>
    (await get(`/api/sessions/${session.id}`)).attendances.map(
      (a: { studentId: string; status: string }) => [a.studentId, a.status]
    );
  const before = await read();
  expect(before).toHaveLength(1);
  expect(before[0][1]).toBe("PRESENT");

  // Reopening shows what was saved, and saving again changes nothing.
  await open();
  await expect(yusuf.getByRole("button", { name: "Présent" })).toHaveAttribute("aria-pressed", "true");
  await expect(second.getByText("Non pointé")).toBeVisible();
  // The badge cannot be given twice.
  await expect(page.getByRole("button", { name: "Badger mon arrivée" })).toHaveCount(0);
  await expect(page.getByText(/^Arrivé à \d\d:\d\d$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Enregistrer" })).toBeDisabled();

  await expect(yusuf.getByRole("link", { name: "Appeler le parent" })).toHaveAttribute("href", "tel:0600000000");

  // Everyone left is marked present.
  await page.getByRole("button", { name: "Tous présents" }).click();
  await save();
  const all = await read();
  expect(all).toHaveLength(2);
  expect(all).toContainEqual(before[0]);
  expect(all.find((a: string[]) => a[0] !== before[0][0])[1]).toBe("PRESENT");

  await yusuf.getByRole("button", { name: "Progression" }).click();
  await yusuf.getByLabel("Ajouter un élément").fill("Sourate An-Nas");
  await yusuf.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(yusuf.getByText("Sourate An-Nas")).toBeVisible();

  // A general appraisal (020): a level and a short comment.
  await yusuf.getByRole("button", { name: "En cours", exact: true }).click();
  await yusuf.getByLabel("Commentaire (facultatif)").fill("Lit les lettres solaires sans aide.");
  await yusuf.getByRole("button", { name: "Enregistrer l'appréciation" }).click();
  await expect(yusuf.getByText("Appréciation enregistrée.")).toBeVisible();
  await expect(yusuf.getByText("Lit les lettres solaires sans aide.")).toBeVisible();

  // Closing without content asks for confirmation first.
  await page.getByRole("button", { name: "Clôturer le cours" }).click();
  await expect(page.getByText("Le contenu du cours n'est pas renseigné")).toBeVisible();
  await page.getByRole("button", { name: "Retour" }).click();
  await page.getByLabel("Contenu").fill("Les lettres solaires");
  await page.getByLabel("Devoirs pour la semaine suivante").fill("Page 12");
  await page.getByRole("button", { name: "Clôturer le cours" }).click();
  await expect(page.getByText("Cours clôturé")).toBeVisible();
  await page.screenshot({ path: "test-results/session.png", fullPage: true });

  const parent = await (await browser.newContext()).newPage();
  await signIn(parent, "parent");
  await expect(parent.getByText("Page 12").first()).toBeVisible();
  await expect(parent.getByText("Lit les lettres solaires sans aide.").first()).toBeVisible();

  await page.route("**/api/attendance", (route) => route.abort());
  await open();
  await second.getByRole("button", { name: "Absent" }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "enregistrement a échoué" })).toBeVisible();

});
