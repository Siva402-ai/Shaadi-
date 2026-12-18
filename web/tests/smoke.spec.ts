import { expect, test } from "@playwright/test";

test("explore demo -> overview generate plan -> guests -> seating plan -> late RSVP -> approve revised plan", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto("/");

  // 1. Landing page -> Explore the demo
  await expect(page.getByRole("heading", { name: /A place for\s*everyone\./i })).toBeVisible();
  await page.getByRole("button", { name: "Explore the demo" }).click();

  // 2. Overview -> Generate plan
  await expect(page.getByRole("heading", { name: /Winter Wedding Seating/i })).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: /Generate plan/i }).click();
  await expect(page.getByRole("button", { name: /Re-generate plan/i })).toBeVisible({ timeout: 60_000 });

  const nav = page.getByRole("navigation", { name: "Primary application screens" });

  // 3. Guests view
  await nav.getByRole("button", { name: /^Guests$/i }).click();
  await expect(page.getByRole("heading", { name: /Guests/i }).first()).toBeVisible({ timeout: 10_000 });

  // 4. Seating Plan view
  await nav.getByRole("button", { name: /^Seating Plan$/i }).click();
  await expect(page.getByRole("heading", { name: /Seating Plan/i }).first()).toBeVisible({ timeout: 10_000 });

  // 5. Changes -> Late RSVP -> Approve revised plan
  await nav.getByRole("button", { name: /^Changes/i }).click();
  await expect(page.getByRole("heading", { name: /Review the change/i })).toBeVisible({ timeout: 10_000 });

  const runBtn = page.getByRole("button", { name: /Run RSVP repair/i });
  if (await runBtn.isVisible()) {
    await runBtn.click();
  }
  await expect(page.getByText(/Solver result:/i)).toBeVisible({ timeout: 45_000 });
  await page.getByRole("button", { name: /Approve revised plan/i }).click();
});
