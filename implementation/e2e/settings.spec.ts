import { expect, test } from "@playwright/test";
import { accounts, signIn } from "./support";

test("an administrator changes the late arrival tolerance", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/fr/dashboard/settings");
  const field = page.getByLabel("Tolérance de retard (en minutes)");
  await expect(field).toHaveValue("10");
  for (const value of ["5", "10"]) {
    await field.fill(value);
    await page.locator("form", { has: field }).getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Enregistré" })).toBeVisible();
    await page.reload();
    await expect(field).toHaveValue(value);
  }
  await field.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/settings.png" });

  // No scheduler in the tests: the office is told the tasks do not run.
  await expect(page.getByText(/ne tournent pas depuis plus de 2 jours/)).toBeVisible();
  await expect(page.getByText("Rappels des demandes d'effacement")).toBeVisible();
  await expect(page.getByText("Rappels de revue des décisions")).toBeVisible();
  await expect(page.getByText("Rappels de cours", { exact: true })).toBeVisible();
  await expect(page.getByText("Anonymisation des archives après 3 ans")).toBeVisible();
  await expect(page.getByText("Alerte des impayés de 2 mois")).toBeVisible();
  await expect(page.getByText("Jamais lancée")).toHaveCount(7);
  await page.getByText("Tâches automatiques", { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/jobs.png" });

  // Emails (029): no provider in the tests, a test email is only prepared.
  await expect(page.getByText(/^Mode test : aucun email ne part/)).toBeVisible();
  await page.getByRole("button", { name: "M'envoyer un email de test" }).click();
  await expect(page.getByText("Mode test : l'email a été préparé mais n'est pas parti.")).toBeVisible();
});

test("an administrator enters a closure and prepares the year's closing", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/fr/dashboard/settings");

  await page.getByLabel("Nom", { exact: true }).fill("Vacances de Noël");
  await page.getByLabel("Du", { exact: true }).fill("2026-12-19");
  await page.getByLabel("Au (inclus)").fill("2027-01-03");
  await page.getByRole("button", { name: "Ajouter une fermeture" }).click();
  const remove = page.getByRole("button", { name: "Supprimer Vacances de Noël" });
  await expect(remove).toBeVisible();
  await remove.click();
  await expect(remove).toBeHidden();

  // Without a next year, the closing cannot be confirmed: nothing changes.
  await page.getByRole("button", { name: "Clôturer l'année" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("list", { name: "Résumé" })).toContainText("Conservé et archivé");
  await expect(dialog.getByRole("alert")).toContainText("Créez d'abord l'année suivante");
  await expect(dialog.getByRole("button", { name: "Clôturer et ouvrir l'année suivante" })).toBeDisabled();
  await page.waitForTimeout(300); // end of the opening animation
  await page.screenshot({ path: "test-results/close-year.png" });
  await dialog.getByRole("button", { name: "Annuler" }).click();

  // A prepared year does not replace the current one, but can be shown.
  await page.getByPlaceholder("Nom de l'année (ex. 2025-2026)").fill("2025-2026");
  const yearForm = page.locator("form", { has: page.getByPlaceholder("Nom de l'année (ex. 2025-2026)") });
  await yearForm.locator('input[type="date"]').nth(0).fill("2025-09-01");
  await yearForm.locator('input[type="date"]').nth(1).fill("2026-06-30");
  await yearForm.getByRole("button").click();
  await expect(page.getByText("(en préparation)")).toBeVisible();
  await expect(page.getByText("(Année en cours)")).toBeVisible();

  await page.goto("/fr/dashboard/students");
  const picker = page.getByLabel("Année affichée");
  await expect(picker).toContainText("2024-2025");
  await picker.click();
  await page.getByRole("option", { name: "2025-2026" }).click();
  await expect(picker).toContainText("2025-2026");
  await expect(page.getByRole("note")).toBeHidden();
  await page.screenshot({ path: "test-results/year-picker.png" });
});

test("the language chosen in the settings applies at once and at the next sign-in", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, "teacher");
  await page.goto("/fr/dashboard/settings");
  await page.getByRole("combobox").filter({ hasText: "Français" }).click();
  await page.getByRole("option", { name: "کوردی" }).click();
  await page.getByRole("button", { name: "Enregistrer" }).first().click();
  await expect(page).toHaveURL(/\/ku\/dashboard\/settings$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  // Signed in again from the French page: back in Sorani.
  const again = await (await browser.newContext()).newPage();
  await again.goto("/fr/login");
  await again.locator('input[type="email"]').fill(accounts.teacher.email);
  await again.locator('input[type="password"]').fill(accounts.teacher.password);
  await again.locator('button[type="submit"]').click();
  await expect(again).toHaveURL(/\/ku\/dashboard$/);

  // Back to French for the other tests.
  await again.request.put("/api/users/me", { data: { locale: "fr" } });
});
