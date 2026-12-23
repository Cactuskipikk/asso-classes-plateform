import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { getTestDatabaseUrl } from "../tests/support/test-database";
import { createTeacher, signIn, signInWith } from "./support";

const prisma = new PrismaClient({ datasources: { db: { url: getTestDatabaseUrl() } } });
test.afterAll(() => prisma.$disconnect());

test.use({ permissions: ["notifications"] });

test("push notifications are turned on for one device, after an explanation", async ({ page, browser }) => {
  const admin = await browser.newPage();
  await signIn(admin, "admin");
  const teacher = await createTeacher(admin, "Pauline", `Push${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 6)}`);
  await admin.close();

  // A headless browser has no push service: it gets a pretend subscription.
  await page.addInitScript(() => {
    const subscription = () => {
      const endpoint = localStorage.getItem("test-push");
      return endpoint
        ? {
            endpoint,
            toJSON: () => ({ endpoint, keys: { p256dh: "BTestKey", auth: "TestAuth" } }),
            unsubscribe: async () => (localStorage.removeItem("test-push"), true),
          }
        : null;
    };
    PushManager.prototype.getSubscription = async () => subscription() as unknown as PushSubscription;
    PushManager.prototype.subscribe = async () => {
      localStorage.setItem("test-push", `https://push.example.test/${Date.now()}`);
      return subscription() as unknown as PushSubscription;
    };
  });

  await signInWith(page, teacher);
  await page.goto("/fr/dashboard/settings");
  const panel = page.getByTestId("push-panel");
  await expect(panel).toContainText("Recevez les messages de l'école même application fermée");
  await panel.getByRole("button", { name: "Activer sur cet appareil" }).click();
  await expect(panel).toContainText("Activées sur cet appareil.");
  const devices = () => prisma.pushDevice.count({ where: { userId: teacher.id } });
  await expect.poll(devices).toBe(1);
  await page.screenshot({ path: "test-results/push.png" });

  await panel.getByRole("button", { name: "Envoyer un essai" }).click();
  await expect(panel.getByRole("status")).toHaveText(/Essai envoyé/);

  await panel.getByRole("button", { name: "Désactiver sur cet appareil" }).click();
  await expect(panel.getByRole("button", { name: "Activer sur cet appareil" })).toBeVisible();
  await expect.poll(devices).toBe(0);
});
