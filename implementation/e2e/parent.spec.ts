import { expect, test } from "@playwright/test";
import { signIn } from "./support";

test("a parent follows each child's week, and a student their own", async ({ page }) => {
  await signIn(page, "parent");
  const learned = page.getByRole("heading", { name: "Appris cette semaine" });
  await expect(learned.first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Devoirs à faire" }).first()).toBeVisible();
  await page.screenshot({ path: "test-results/parent-dashboard.png", fullPage: true });

  await page.goto("/fr/dashboard/children");
  await page.getByRole("link", { name: "Voir les détails" }).first().click();
  await page.getByRole("tab", { name: "Devoirs" }).click();
  await expect(page.getByRole("heading", { name: "Devoirs à faire" })).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, "student");
  await expect(page.getByText("Ma semaine")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Appris cette semaine" })).toBeVisible();
});

test("a parent corrects a child's details and asks to add a child", async ({ page }) => {
  await signIn(page, "parent");
  await page.goto("/fr/dashboard/children");
  await page.getByRole("link", { name: "Voir les détails" }).first().click();

  const edit = page.getByRole("button", { name: "Modifier ses informations" });
  const firstName = page.getByLabel("Prénom");
  await edit.click();
  const original = await firstName.inputValue();
  for (const name of ["Yusuf-Ali", original]) {
    if (!(await firstName.isVisible())) await edit.click();
    await firstName.fill(name);
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByRole("heading", { level: 1, name: new RegExp(`^${name} `) })).toBeVisible();
  }

  await page.goto("/fr/dashboard/children");
  await page.getByRole("button", { name: "Ajouter un enfant" }).click();
  await page.getByLabel("Prénom").fill("Nour");
  await page.getByLabel("Nom", { exact: true }).fill("Ozturk");
  await page.getByLabel("E-mail").fill("nour.e2e@example.test");
  await page.locator("#child-password").fill("Enfant-123");
  await page.getByRole("combobox", { name: "Genre" }).click();
  await page.getByRole("option", { name: "Fille" }).click();
  await page.getByLabel("Date de naissance").fill("2016-05-01");
  await page.getByRole("button", { name: "Envoyer la demande" }).click();
  await expect(page.getByText("En attente de validation")).toBeVisible();
  await expect(page.getByText("Nour Ozturk")).toBeVisible();
  await page.screenshot({ path: "test-results/children.png", fullPage: true });
});

test("a parent asks for a child's account to be deleted, and the office sees the deadline", async ({
  page,
  browser,
}) => {
  await signIn(page, "parent");
  await page.goto("/fr/dashboard/children");
  await page.getByRole("link", { name: "Voir les détails" }).last().click();
  await page.getByRole("button", { name: "Demander la suppression du compte de cet enfant" }).click();
  await page.getByRole("button", { name: "Envoyer la demande" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Demande de suppression envoyée" })).toBeVisible();

  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, "admin");
  await expect(admin.getByText("1 demande d'effacement à traiter")).toBeVisible();
  await admin.goto("/fr/dashboard/registrations");
  await expect(admin.getByText("Demandes d'effacement")).toBeVisible();
  await expect(admin.getByText(/À traiter avant le .* \(30 jours\)/)).toBeVisible();
  await admin.getByRole("button", { name: "Effacer définitivement" }).click();
  await expect(admin.getByRole("button", { name: "Effacer", exact: true })).toBeDisabled();
  await admin.waitForTimeout(300); // end of the opening animation
  await admin.screenshot({ path: "test-results/erasure.png" });
  await admin.getByRole("button", { name: "Annuler" }).click();
});
