import { expect, test } from "@playwright/test";
import { CENTER_TIME_ZONE } from "../src/lib/center-time";
import { signIn } from "./support";

test("an administrator reviews a decision after 3 months", async ({ page }) => {
  await signIn(page, "admin");
  // A meeting a little more than 3 months ago: its decision is due.
  const date = new Date(Date.now() - 100 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const meeting = await page.request.post("/api/meetings", { data: { date } });
  expect(meeting.ok()).toBe(true);
  const meetingId = (await meeting.json()).id;
  const description = `Repeindre la salle ${Date.now()}`;
  const created = await page.request.post(`/api/meetings/${meetingId}/decisions`, {
    data: { description },
  });
  expect(created.ok()).toBe(true);

  await page.goto("/fr/dashboard/meetings");
  const due = page.locator("div.border-amber-300");
  const item = due.getByTestId("decision").filter({ hasText: description });
  await expect(item).toBeVisible();

  await item.getByRole("button", { name: "Non appliquée" }).click();
  const save = item.getByRole("button", { name: "Enregistrer" });
  await expect(save).toBeDisabled();
  await item.getByRole("textbox").fill("Devis trop élevé");
  await item.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/decisions.png" });
  await save.click();

  // Reviewed: out of the due list, still in the history of decisions.
  await expect(due.getByText(description)).toHaveCount(0);
  const history = await (await page.request.get(`/api/meetings/${meetingId}`)).json();
  expect(history.decisions).toEqual([
    expect.objectContaining({ description, applied: false, notAppliedReason: "Devis trop élevé" }),
  ]);
});

test("an administrator deletes an empty meeting", async ({ page }) => {
  await signIn(page, "admin");
  const day = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10);
  const created = await page.request.post("/api/meetings", { data: { date: day } });
  expect(created.ok()).toBe(true);
  const meeting = await created.json();

  await page.goto("/fr/dashboard/meetings");
  // Dates are written in the reader's language (044).
  const label = new Date(meeting.date).toLocaleDateString("fr", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: CENTER_TIME_ZONE,
  });
  const card = page.getByText(label, { exact: true });
  await card.first().click();
  await page.getByRole("button", { name: "Supprimer la réunion" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer la réunion" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await page.request.get(`/api/meetings/${meeting.id}`)).status()).toBe(404);
});
