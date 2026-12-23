import { expect, test } from "@playwright/test";
import { signIn } from "./support";

test("the site can be installed on a phone, and the family is shown how", async ({ page }) => {
  // What a phone needs to install it.
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "École Mustafa", display: "standalone", start_url: "/" });
  for (const icon of manifest.icons) {
    const response = await page.request.get(icon.src);
    expect(response.headers()["content-type"]).toBe("image/png");
  }
  expect((await page.request.get("/sw.js")).ok()).toBe(true);
  expect((await page.request.get("/icons/apple-touch-icon.png")).ok()).toBe(true);

  await signIn(page, "parent");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", /manifest\.webmanifest/);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  const registered = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return registration.active?.scriptURL ?? "";
  });
  expect(registered).toMatch(/\/sw\.js$/);

  // On the phone's dashboard, an invitation, until dismissed.
  const banner = page.getByRole("region", { name: "Installer l'application" });
  await expect(banner).toBeVisible();
  await banner.getByRole("link", { name: "Comment faire ?" }).click();
  await expect(page).toHaveURL(/\/dashboard\/settings#installer$/);
  await expect(page.getByText("Sur iPhone (Safari)")).toBeInViewport();
  await expect(page.getByText(/Choisissez «\s?Sur l'écran d'accueil\s?», puis «\s?Ajouter\s?»\./)).toBeVisible();
  await page.screenshot({ path: "test-results/install-steps.png" });

  await page.goto("/fr/dashboard");
  await banner.getByRole("button", { name: "Plus tard" }).first().click();
  await expect(banner).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(banner).toBeHidden();
});
