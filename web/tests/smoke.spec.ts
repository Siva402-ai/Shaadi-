import { expect, test } from "@playwright/test";

test("create event -> import guests -> solve -> manual drag/edit -> late RSVP -> approve diff", async ({ page }) => {
  await page.goto("/");

  // 1. Create event
  const eventInput = page.getByLabel("Event Name");
  await eventInput.fill("Playwright Winter Shaadi");
  await page.getByRole("button", { name: "Create / Update Event" }).click();

  // 2. Import guests CSV
  await expect(page.getByText(/Guests & Party Grouping/i)).toBeVisible();
  const csvContent = "name,partyId,partyName,side,closeness,age,meal\nCSV Auntie Meera,P_CSV_1,CSV Family,bride,2,66,VEG\nCSV Uncle Raj,P_CSV_1,CSV Family,bride,2,68,JAIN\n";
  await page.getByLabel("Import guests CSV").setInputFiles({
    name: "extra-guests.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csvContent, "utf-8"),
  });
  await expect(page.getByRole("heading", { name: /402 guests/i })).toBeVisible({ timeout: 10_000 });

  // 3. Solve
  await page.getByRole("button", { name: "Seating Plan" }).click();
  await page.getByRole("button", { name: "Run Solver" }).click();
  await expect(page.getByText(/Heat-Shaded Venue Seating Plan \(v1\)/i)).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId("why-here-card")).toBeVisible();

  // 4. Manual drag / move validation feedback
  const firstGuestHandle = page.locator('[data-testid^="guest-item-"] button[aria-label^="Drag "]').first();
  const targetDrop = page.getByTestId("drop-table-T20");
  await firstGuestHandle.dragTo(targetDrop);
  // Also trigger keyboard/select move validation if drag happened onto same table
  const moveSelect = page.getByLabel("Move selected guest to target table");
  await moveSelect.selectOption("T21");
  await page.getByRole("button", { name: "Test Move" }).click();
  await expect(page.getByTestId("edit-validation-banner")).toBeVisible({ timeout: 10_000 });

  // 5. Late RSVP -> Approve diff
  await page.getByRole("button", { name: /Add family of 6, 2 elders/i }).click();
  await expect(page.getByTestId("rsvp-diff-panel")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /Approve Diff/i }).click();
  await expect(page.getByText(/Heat-Shaded Venue Seating Plan \(v2\)/i)).toBeVisible({ timeout: 15_000 });
});
