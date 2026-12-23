import { createHash } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { getTestDatabaseUrl } from "../tests/support/test-database";
import { createTeacher, signIn, signInWith } from "./support";

const prisma = new PrismaClient({ datasources: { db: { url: getTestDatabaseUrl() } } });
test.afterAll(() => prisma.$disconnect());

test("a forgotten password is chosen again from an email link, then changed in the settings", async ({
  page,
}) => {
  await signIn(page, "admin");
  const teacher = await createTeacher(page, "Oubli", "Motdepasse");
  await page.context().clearCookies();

  await page.goto("/fr/login");
  await page.getByRole("link", { name: "Mot de passe oublié ?" }).click();
  await expect(page).toHaveURL(/\/fr\/forgot-password$/);
  await page.getByLabel("E-mail").fill(teacher.email);
  await page.getByRole("button", { name: "Envoyer le lien" }).click();
  await expect(page.getByText(/Si un compte existe avec cette adresse/)).toBeVisible();
  await expect.poll(() => prisma.passwordReset.count({ where: { userId: teacher.id } })).toBe(1);

  // The email holds the only copy of its token: this test makes its own link.
  const token = "jeton-de-test-e2e-0123456789";
  await prisma.passwordReset.create({
    data: {
      userId: teacher.id,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  await page.goto(`/fr/reset-password?token=${token}`);
  await page.getByLabel("Nouveau mot de passe", { exact: true }).fill("Choisi-Apres1oubli");
  await page.getByLabel("Confirmer le mot de passe").fill("Choisi-Apres1oubli");
  await page.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
  await expect(page).toHaveURL(/\/fr\/login\?reset=1$/);
  await expect(page.getByText("Mot de passe changé. Connectez-vous avec le nouveau.")).toBeVisible();

  // The same link does not serve twice.
  await page.goto(`/fr/reset-password?token=${token}`);
  await page.getByLabel("Nouveau mot de passe", { exact: true }).fill("Encore-Un2essai");
  await page.getByLabel("Confirmer le mot de passe").fill("Encore-Un2essai");
  await page.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
  await expect(page.getByText(/Ce lien n'est plus valable/)).toBeVisible();

  await signInWith(page, { email: teacher.email, password: "Choisi-Apres1oubli" });
  await page.goto("/fr/dashboard/settings");
  const card = page.locator("form").filter({ has: page.getByLabel("Mot de passe actuel") });
  await card.getByLabel("Mot de passe actuel").fill("Choisi-Apres1oubli");
  await card.getByLabel("Nouveau mot de passe", { exact: true }).fill("Change-Dans3reglages");
  await card.getByLabel("Confirmer le mot de passe").fill("Change-Dans3reglages");
  await card.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(page).toHaveURL(/\/fr\/login\?changed=1$/);
  await expect(page.getByText("Mot de passe changé. Reconnectez-vous avec le nouveau.")).toBeVisible();
  await signInWith(page, { email: teacher.email, password: "Change-Dans3reglages" });
});
