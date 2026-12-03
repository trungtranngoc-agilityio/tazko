import { expect, test } from "@playwright/test";
import { companyOwner, signIn, unique } from "./accounts";

// Checklists through the browser: the owner adds a checklist from a card with
// two items and ticks one; the card, its progress and the tile count keep it
// after a reload; an observer reads it with nothing to change.

test("a checklist made on a card keeps its items and ticks, and an observer only reads it", async ({
  page,
  browser,
}) => {
  const { slug, ownerPage, context } = await companyOwner(browser, page);
  const watcher = `${unique("obs")}@gmail.com`;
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
  const boardUrl = ownerPage.url();
  await ownerPage.getByRole("button", { name: "Add another list" }).click();
  await ownerPage.getByRole("textbox", { name: "List title" }).fill("To do");
  await ownerPage.getByRole("textbox", { name: "List title" }).press("Enter");
  const todo = ownerPage.getByRole("region", { name: "To do" });
  await todo.getByRole("button", { name: "Add a card" }).click();
  await todo.getByRole("textbox", { name: "Card title" }).fill("Book the venue");
  await todo.getByRole("textbox", { name: "Card title" }).press("Enter");
  await todo.getByRole("button", { name: "Book the venue" }).click();
  const card = ownerPage.getByRole("dialog", { name: "Book the venue" });

  // add a checklist from the card menu, two items, and tick the first
  await card.getByRole("button", { name: "Card menu" }).click();
  await ownerPage
    .getByRole("dialog", { name: "Card menu" })
    .getByRole("button", { name: "Checklist" })
    .click();
  const adding = ownerPage.getByRole("dialog", { name: "Add checklist" });
  await adding.getByLabel("Title").fill("Venue");
  await adding.getByRole("button", { name: "Add" }).click();
  const venue = card.getByRole("region", { name: "Venue" });
  const item = venue.getByRole("textbox", { name: "New item" });
  await item.fill("Call three places");
  await item.press("Enter");
  await expect(venue.getByRole("checkbox", { name: "Call three places" })).toBeVisible();
  await item.fill("Sign the contract");
  await item.press("Enter");
  await venue.getByRole("checkbox", { name: "Call three places" }).click();
  await expect(venue.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  const count = todo.getByTitle("Checklist items");
  await expect(count).toContainText("1/2");

  // the card and its tile keep it after a reload
  await ownerPage.reload();
  await expect(venue.getByRole("checkbox", { name: "Call three places" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(venue.getByRole("checkbox", { name: "Sign the contract" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await expect(venue.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  await expect(count).toContainText("1/2");
  const cardUrl = new URL(ownerPage.url());

  // an observer reads the checklist and cannot tick or change it
  await ownerPage.goto(boardUrl.replace(/\/b\/\d+$/, "/members"));
  await ownerPage.getByPlaceholder("name@example.com").fill(watcher);
  await ownerPage.getByRole("combobox", { name: "Role", exact: true }).selectOption("observer");
  await ownerPage.getByRole("button", { name: "Invite" }).click();
  await expect(ownerPage.getByRole("table", { name: "Pending invites" })).toContainText(watcher);
  const other = await browser.newContext();
  const watcherPage = await other.newPage();
  await signIn(watcherPage, watcher, "Oscar Observer");
  await watcherPage.goto(cardUrl.pathname + cardUrl.search);
  const seen = watcherPage
    .getByRole("dialog", { name: "Book the venue" })
    .getByRole("region", { name: "Venue" });
  await expect(seen.getByRole("checkbox", { name: "Sign the contract" })).toBeDisabled();
  await expect(seen.getByRole("button", { name: "Add an item" })).toHaveCount(0);
  await expect(seen.getByRole("button", { name: "Delete Venue" })).toHaveCount(0);
  await other.close();
  await context.close();
});
