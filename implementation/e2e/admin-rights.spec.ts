import { expect, test } from "@playwright/test";
import { createTeacher, signIn, signInWith } from "./support";

test("a teacher given administration rights moves between both spaces", async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, "admin");
  // A new name each run, so that a retry does not meet the first attempt's teacher.
  const lastName = `Bureau${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 6)}`;
  const teacher = await createTeacher(admin, "Salma", lastName);

  // The office gives the rights from the settings, after confirmation.
  await admin.goto("/fr/dashboard/settings");
  await admin.getByLabel("Donner les droits d'administration à").click();
  await admin.getByRole("option", { name: new RegExp(`Salma ${lastName}`) }).click();
  await admin.getByRole("button", { name: "Donner les droits", exact: true }).click();
  const dialog = admin.getByRole("dialog");
  await expect(dialog).toContainText(`Salma ${lastName}`);
  await dialog.getByRole("button", { name: "Donner les droits" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    admin.getByRole("listitem").filter({ hasText: lastName }).getByText("Professeur et admin")
  ).toBeVisible();

  // The teacher keeps their space and switches to the admin one, and back.
  const page = await (await browser.newContext()).newPage();
  await signInWith(page, teacher);
  await page.getByRole("button", { name: /menu/i }).first().click();
  await page.getByRole("button", { name: "Passer à l'espace admin" }).click();
  await expect(page.getByText("Actions rapides")).toBeVisible();
  expect((await page.request.get("/api/admins")).status()).toBe(200);

  await page.getByRole("button", { name: /menu/i }).first().click();
  await page.getByRole("button", { name: "Revenir à mon espace" }).click();
  await expect(page.getByText("Actions rapides")).toBeHidden();
  expect((await page.request.get("/api/admins")).status()).toBe(403);

  // Withdrawn: the admin space closes at the next request.
  await admin.request.put(`/api/users/${teacher.id}/admin-rights`, {
    data: { granted: false, confirm: true },
  });
  await page.reload();
  await expect(page.getByRole("button", { name: "Passer à l'espace admin" })).toHaveCount(0);
});
