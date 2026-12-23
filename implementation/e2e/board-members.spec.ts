import { expect, test, type Page } from "@playwright/test";
import { CENTER_TIME_ZONE } from "../src/lib/center-time";
import { signIn } from "./support";

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 3600 * 1000).toISOString().slice(0, 10);

async function openMeeting(page: Page, date: string) {
  const label = new Date(date).toLocaleDateString("fr", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: CENTER_TIME_ZONE,
  });
  await page.getByText(label, { exact: true }).first().click();
}

test("the board is a list of names, marked at the meetings of their mandate", async ({ page }) => {
  await signIn(page, "admin");
  const created = await page.request.post("/api/meetings", { data: { date: daysAgo(45) } });
  expect(created.ok()).toBe(true);
  const meeting = await created.json();

  await page.goto("/fr/dashboard/meetings");
  const card = page.getByTestId("board-members");
  // Seeded: a treasurer with no account.
  await expect(card.getByText("Trésorière")).toBeVisible();

  await card.getByRole("button", { name: "Ajouter un membre" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Prénom").fill("Leyla");
  await dialog.getByLabel("Nom", { exact: true }).fill("Arslan");
  await dialog.getByLabel("Fonction").fill("Vice-présidente");
  await dialog.getByLabel("Début du mandat").fill(daysAgo(60));
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toHaveCount(0);
  const leyla = card.getByRole("listitem").filter({ hasText: "Leyla" });
  await expect(leyla).toContainText("Vice-présidente");

  await openMeeting(page, meeting.date);
  const detail = page.getByTestId("meeting-detail");
  const tick = detail.locator("label").filter({ hasText: "Leyla Arslan" }).getByRole("checkbox");
  await tick.click();
  await detail.getByRole("button", { name: "Enregistrer" }).click();
  await expect.poll(async () => {
    const saved = await (await page.request.get(`/api/meetings/${meeting.id}`)).json();
    return saved.attendances.filter((a: { present: boolean; member: { firstName: string } }) =>
      a.present && a.member.firstName === "Leyla").length;
  }).toBe(1);
  await expect(leyla).toContainText(/1 réunion\(s\) sur \d+ cette année/);

  // Her mandate ended before that meeting: it still shows her, marked.
  await leyla.getByRole("button", { name: /Modifier le membre/ }).click();
  await dialog.getByLabel("Fin du mandat").fill(daysAgo(50));
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toHaveCount(0);
  await card.getByText(/Anciens membres/).click();
  await expect(leyla).toContainText("Du ");
  await page.reload();
  await openMeeting(page, meeting.date);
  await expect(tick).toBeChecked();
  await page.screenshot({ path: "test-results/board-members.png", fullPage: true });
});
