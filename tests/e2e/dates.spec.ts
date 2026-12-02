import { expect, test } from "@playwright/test";
import { companyOwner } from "./accounts";

// The Dates and Cover popups through the browser: a due date and a cover
// colour survive a reload, the Dates popup never offers a reminder it would
// not keep, and Remove takes the due date off again.

test("a due date and a cover survive a reload, and the dates popup has no reminder", async ({
  page,
  browser,
}) => {
  const { slug, ownerPage, context } = await companyOwner(browser, page);
  await ownerPage.goto(`/c/${slug}/manage`);
  await ownerPage.getByRole("button", { name: "New project" }).click();
  const made = ownerPage.getByRole("dialog", { name: "New project" });
  await made.getByLabel("Project name").fill("Launch");
  await made.getByRole("button", { name: "Create project" }).click();
  await ownerPage.getByRole("button", { name: "Create new board" }).click();
  const boardDialog = ownerPage.getByRole("dialog", { name: "Create board" });
  await boardDialog.getByLabel("Board title").fill("Sprint 1");
  await boardDialog.getByRole("button", { name: "Create board" }).click();
  await ownerPage.getByRole("link", { name: "Sprint 1" }).click();
  await expect(ownerPage).toHaveURL(/\/b\/\d+$/);
  await ownerPage.getByRole("button", { name: "Add another list" }).click();
  await ownerPage.getByRole("textbox", { name: "List title" }).fill("To do");
  await ownerPage.getByRole("textbox", { name: "List title" }).press("Enter");
  const todo = ownerPage.getByRole("region", { name: "To do" });
  await todo.getByRole("button", { name: "Add a card" }).click();
  await todo.getByRole("textbox", { name: "Card title" }).fill("Book the venue");
  await todo.getByRole("textbox", { name: "Card title" }).press("Enter");
  await todo.getByRole("button", { name: "Book the venue" }).click();
  const card = ownerPage.getByRole("dialog", { name: "Book the venue" });

  // the Dates popup asks for a due date and time, and nothing about reminders
  await card.getByRole("button", { name: "Card menu" }).click();
  await ownerPage
    .getByRole("dialog", { name: "Card menu" })
    .getByRole("button", { name: "Dates" })
    .click();
  const dates = ownerPage.getByRole("dialog", { name: "Dates" });
  await expect(dates.getByText(/remind/i)).toHaveCount(0);
  await expect(dates.getByRole("combobox")).toHaveCount(0);
  await dates.getByLabel("Due date").fill("2031-03-14");
  await dates.getByLabel("Due time").fill("16:45");
  await dates.getByRole("button", { name: "Save" }).click();
  await expect(dates).toHaveCount(0);
  const when = card.getByRole("group", { name: "Dates" });
  await expect(when.getByRole("button", { name: "Mar 14, 4:45 PM" })).toBeVisible();

  // a cover colour shows on the card and its tile
  await card.getByRole("button", { name: "Card menu" }).click();
  await ownerPage
    .getByRole("dialog", { name: "Card menu" })
    .getByRole("button", { name: "Cover" })
    .click();
  const cover = ownerPage.getByRole("dialog", { name: "Cover" });
  await cover.getByRole("button", { name: "Teal" }).click();
  await expect(cover.getByRole("button", { name: "Teal" })).toHaveAttribute("aria-pressed", "true");
  await cover.getByRole("button", { name: "Close" }).click();
  await expect(card.locator('[data-cover="teal"]')).toBeVisible();
  await expect(todo.locator('article [data-cover="teal"]')).toBeVisible();

  // both survive a reload; Remove then takes the due date off
  await ownerPage.reload();
  await expect(card.locator('[data-cover="teal"]')).toBeVisible();
  await when.getByRole("button", { name: "Mar 14, 4:45 PM" }).click();
  await expect(dates.getByLabel("Due date")).toHaveValue("2031-03-14");
  await expect(dates.getByLabel("Due time")).toHaveValue("16:45");
  await dates.getByRole("button", { name: "Remove" }).click();
  await expect(when).toHaveCount(0);
  await ownerPage.reload();
  await expect(card.getByRole("heading", { level: 2, name: "Book the venue" })).toBeVisible();
  await expect(when).toHaveCount(0);
  await context.close();
});
