import { expect, test } from "@playwright/test";
import { signIn, toastMessage } from "./support";

test("an administrator corrects rooms, disciplines and payments", async ({ page }) => {
  await signIn(page, "admin");

  // A room is renamed, then deactivated after confirmation.
  await page.request.post("/api/rooms", { data: { name: "Salle a corriger" } });
  await page.goto("/fr/dashboard/rooms");
  await page.getByRole("button", { name: "Modifier Salle a corriger" }).click();
  await page.getByLabel("Nom").fill("Salle corrigée");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Salle corrigée", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Désactiver Salle corrigée" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Désactiver" }).click();
  await expect(page.getByText("Salle corrigée", { exact: true })).toHaveCount(0);

  // A room still used by a course is kept, and the office is told why.
  const courses = await (await page.request.get("/api/courses")).json();
  const used = courses[0].room.name as string;
  await page.getByRole("button", { name: `Désactiver ${used}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Désactiver" }).click();
  await expect(toastMessage(page, /Impossible : encore utilisé par \d+ cours/)).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByText(used, { exact: true })).toBeVisible();

  // A discipline is renamed, then deleted since no class uses it.
  await page.request.post("/api/disciplines", { data: { name: "Calligrafie" } });
  await page.goto("/fr/dashboard/settings");
  await page.getByRole("button", { name: "Renommer Calligrafie" }).click();
  const rename = page
    .locator("li form", { has: page.getByRole("textbox", { name: "Nom de la discipline" }) });
  await rename.getByRole("textbox").fill("Calligraphie");
  await rename.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Calligraphie", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Supprimer Calligraphie" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByText("Calligraphie", { exact: true })).toHaveCount(0);

  // A payment's amount is corrected.
  await page.goto("/fr/dashboard/payments");
  await page.getByRole("button", { name: /^Modifier le paiement de / }).first().click();
  await page.getByRole("dialog").getByLabel("Montant").fill("42");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("42.00 €")).toBeVisible();
  await page.screenshot({ path: "test-results/payments-edit.png" });
});
