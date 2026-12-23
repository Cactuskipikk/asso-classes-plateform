import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./support";

async function trySignIn(page: Page, email: string, password: string) {
  await page.goto("/fr/login");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
}

test("a family registers, waits, and signs in once approved", async ({ browser }) => {
  const parent = await (await browser.newContext()).newPage();
  await parent.goto("/fr/register");
  await parent.locator("#firstName").fill("Claire");
  await parent.locator("#lastName").fill("Martin");
  await parent.locator("#email").fill("claire@famille.test");
  await parent.locator("#phone").fill("0600000000");
  const passwords = parent.locator('input[type="password"]');
  await passwords.nth(0).fill("Parent123!");
  await passwords.nth(1).fill("Parent123!");
  await passwords.nth(2).fill("Enfant123!");
  await parent.getByRole("checkbox").click();
  await parent.getByRole("textbox", { name: "Prénom" }).last().fill("Ana");
  await parent.getByRole("textbox", { name: "Nom", exact: true }).last().fill("Martin");
  await parent.getByRole("textbox", { name: "E-mail" }).last().fill("student1@mustafa.edu");
  await parent.getByRole("combobox").last().click();
  await parent.getByRole("option", { name: "Fille" }).click();
  await parent.getByLabel("Date de naissance").fill("2010-05-01");
  await parent.getByRole("button", { name: "S'inscrire" }).click();

  // The mistake is explained and nothing is lost: only the email is corrected.
  await expect(parent.getByText("déjà utilisée : student1@mustafa.edu")).toBeVisible();
  await parent.getByRole("textbox", { name: "E-mail" }).last().fill("ana@famille.test");
  await parent.getByRole("button", { name: "S'inscrire" }).click();
  await expect(parent.getByText("Inscription envoyée")).toBeVisible();

  await trySignIn(parent, "claire@famille.test", "Parent123!");
  await expect(parent.getByText("en attente de validation")).toBeVisible();

  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, "admin");
  await admin.goto("/fr/dashboard/notifications");
  await expect(admin.getByText("Claire Martin a inscrit 1 enfant. Inscription à valider.")).toBeVisible();
  await admin.getByRole("link", { name: "Voir" }).first().click();
  await expect(admin).toHaveURL(/\/dashboard\/registrations$/);
  const family = admin.getByRole("group", { name: "Claire Martin" });
  const approve = family.getByRole("button", { name: "Valider l'inscription" });
  await expect(approve).toBeDisabled();
  await family.getByRole("combobox").click();
  await admin.getByRole("option", { name: "Religion - Niveau 1" }).click();
  await expect(family.getByText("prévue pour les 6-8 ans")).toBeVisible();
  await admin.screenshot({ path: "test-results/registrations.png", fullPage: true });
  await approve.click();
  // Other families may still be waiting (see parent.spec.ts).
  await expect(family).toBeHidden();

  await trySignIn(parent, "claire@famille.test", "Parent123!");
  await expect(parent).toHaveURL(/\/dashboard$/);
  await expect(parent.getByText("Ana Martin").first()).toBeVisible();

  await parent.goto("/fr/dashboard/notifications");
  await expect(parent.getByText("L'inscription de Ana est validée. Bienvenue !")).toBeVisible();
  await parent.screenshot({ path: "test-results/notifications.png" });
  await parent.getByRole("button", { name: "Tout marquer comme lu" }).click();
  await expect(parent.getByRole("button", { name: "Tout marquer comme lu" })).toHaveCount(0);
});

test("too many failed sign-ins are blocked with a clear message", async ({ page }) => {
  for (let i = 0; i < 5; i++) {
    await trySignIn(page, "inconnu@example.test", "Mauvais123!");
    await expect(page.getByText("E-mail ou mot de passe incorrect")).toBeVisible();
  }
  await trySignIn(page, "inconnu@example.test", "Mauvais123!");
  await expect(page.getByText("Trop de tentatives")).toBeVisible();
});
