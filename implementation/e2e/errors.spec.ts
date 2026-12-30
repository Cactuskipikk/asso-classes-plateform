import { expect, test } from "@playwright/test";
import { signIn } from "./support";

test("failures are explained, and what was typed is kept", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/fr/dashboard/rooms");
  // A new name each run, so that a retry does not meet the first attempt's room.
  const room = `Salle ${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 6)}`;
  const openForm = async () => {
    await page.getByRole("button", { name: "Ajouter une salle" }).click();
    await page.getByRole("dialog").locator("input").first().fill(room);
  };

  // A failed save keeps the form open and filled in.
  await page.route("**/api/rooms", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 500, body: "{}" })
      : route.continue()
  );
  await openForm();
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("L'enregistrement a échoué. Votre saisie est conservée : réessayez.")).toBeVisible();
  await expect(page.getByRole("dialog").locator("input").first()).toHaveValue(room);

  // Once it works, the save is confirmed.
  await page.unroute("**/api/rooms");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Enregistré", { exact: true })).toBeVisible();

  // A page that cannot load says so, instead of looking empty.
  await page.route("**/api/rooms", (route) => route.abort());
  await page.reload();
  // Exact: the toast's copy for screen readers starts with "Notification".
  await expect(page.getByText("Pas de connexion internet. Réessayez dans un instant.", { exact: true })).toBeVisible();
  await page.unroute("**/api/rooms");

  // When the session has ended (401, checked in session.spec.ts), the next
  // action leads back to sign-in with an explanation.
  await page.route("**/api/rooms", (route) =>
    route.fulfill({ status: 401, body: '{"error":"Unauthorized"}' })
  );
  await openForm();
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page).toHaveURL(/\/fr\/login\?expired=1$/);
  await expect(page.getByText("Votre session a expiré. Reconnectez-vous pour continuer.")).toBeVisible();
});
