import { expect, test, type Locator, type Page } from "@playwright/test";
import { companyOwner, signIn, unique } from "./accounts";

// A board through the browser: open it from its tile, add a list and a card,
// rename the list, archive it and take it back, star the board, drag cards and
// lists, reload; then an observer reads it without any way to change it, and
// their drag moves nothing, until the board is restricted.

test("a board keeps its lists and cards, and an observer only reads it", async ({
  page,
  browser,
}) => {
  const { slug, ownerPage, context } = await companyOwner(browser, page);
  const watcher = `${unique("obs")}@gmail.com`;
  await ownerPage.goto(`/c/${slug}/manage`);
  await ownerPage.getByRole("button", { name: "New project" }).click();
  const dialog = ownerPage.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Launch");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(ownerPage).toHaveURL(/\/boards$/);
  await ownerPage.getByRole("button", { name: "Create new board" }).click();
  const boardDialog = ownerPage.getByRole("dialog", { name: "Create board" });
  await boardDialog.getByLabel("Board title").fill("Sprint 1");
  await boardDialog.getByRole("button", { name: "Create board" }).click();

  // the tile opens the board
  await ownerPage.getByRole("link", { name: "Sprint 1" }).click();
  await expect(ownerPage).toHaveURL(new RegExp(`/c/${slug}/p/\\d+/b/\\d+$`));
  await expect(ownerPage.getByRole("heading", { level: 1, name: "Sprint 1" })).toBeVisible();
  const boardUrl = ownerPage.url();

  // a list, a card in it, and the list renamed
  await ownerPage.getByRole("button", { name: "Add another list" }).click();
  await ownerPage.getByRole("textbox", { name: "List title" }).fill("To do");
  await ownerPage.getByRole("textbox", { name: "List title" }).press("Enter");
  const todo = ownerPage.getByRole("region", { name: "To do" });
  await todo.getByRole("button", { name: "Add a card" }).click();
  await todo.getByRole("textbox", { name: "Card title" }).fill("Write the brief");
  await todo.getByRole("textbox", { name: "Card title" }).press("Enter");
  await expect(todo.getByRole("article", { name: "Write the brief" })).toBeVisible();
  await todo.getByRole("heading", { name: "To do" }).getByRole("button").click();
  await ownerPage.getByRole("textbox", { name: "List name" }).fill("Doing");
  await ownerPage.getByRole("textbox", { name: "List name" }).press("Enter");
  await expect(ownerPage.getByRole("region", { name: "Doing" })).toBeVisible();

  // archived and taken back with Undo, and the board starred
  await ownerPage
    .getByRole("region", { name: "Doing" })
    .getByRole("button", { name: "List actions" })
    .click();
  await ownerPage.getByRole("button", { name: "Archive this list" }).click();
  await expect(ownerPage.getByRole("region", { name: "Doing" })).toHaveCount(0);
  await ownerPage.getByRole("status").getByRole("button", { name: "Undo" }).click();
  await expect(ownerPage.getByRole("region", { name: "Doing" })).toBeVisible();
  await ownerPage.getByRole("button", { name: "Star board" }).click();
  await expect(ownerPage.getByRole("button", { name: "Star board" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // a card dragged above another, one into a new list, and that list dragged first
  const doing = ownerPage.getByRole("region", { name: "Doing" });
  await doing.getByRole("button", { name: "Add a card" }).click();
  await doing.getByRole("textbox", { name: "Card title" }).fill("Pick a date");
  await doing.getByRole("textbox", { name: "Card title" }).press("Enter");
  await ownerPage.getByRole("button", { name: "Add another list" }).click();
  await ownerPage.getByRole("textbox", { name: "List title" }).fill("Done");
  await ownerPage.getByRole("textbox", { name: "List title" }).press("Enter");
  const done = ownerPage.getByRole("region", { name: "Done" });
  await expect(done).toBeVisible();
  await drag(
    ownerPage,
    doing.getByRole("article", { name: "Pick a date" }),
    doing.getByRole("article", { name: "Write the brief" }),
    { x: 20, y: 4 },
  );
  await expect(doing.getByRole("article")).toHaveText(["Pick a date", "Write the brief"]);
  // Nothing can be dragged until the last move is saved.
  const saved = () => expect(ownerPage.locator('[draggable="false"]')).toHaveCount(0);
  await saved();
  await drag(ownerPage, doing.getByRole("article", { name: "Write the brief" }), done, {
    x: 100,
    y: 60,
  });
  await expect(done.getByRole("article")).toHaveText(["Write the brief"]);
  await saved();
  await drag(ownerPage, done.locator("header"), doing.locator("header"), {
    x: 8,
    y: 10,
  });
  await expect(ownerPage.getByRole("region")).toHaveText([/^Done/, /^Doing/]);
  await saved();

  // all of it survives a reload
  await ownerPage.reload();
  await expect(ownerPage.getByRole("region")).toHaveText([/^Done/, /^Doing/]);
  await expect(doing.getByRole("article")).toHaveText(["Pick a date"]);
  await expect(done.getByRole("article")).toHaveText(["Write the brief"]);
  await expect(ownerPage.getByRole("button", { name: "Star board" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // an observer reads the board with no way to change it
  await ownerPage.goto(boardUrl.replace(/\/b\/\d+$/, "/members"));
  await ownerPage.getByPlaceholder("name@example.com").fill(watcher);
  await ownerPage.getByRole("combobox", { name: "Role", exact: true }).selectOption("observer");
  await ownerPage.getByRole("button", { name: "Invite" }).click();
  await expect(ownerPage.getByRole("table", { name: "Pending invites" })).toContainText(watcher);

  const other = await browser.newContext();
  const watcherPage = await other.newPage();
  await signIn(watcherPage, watcher, "Oscar Observer");
  await watcherPage.goto(new URL(boardUrl).pathname);
  const seen = watcherPage.getByRole("region", { name: "Doing" });
  await expect(seen.getByRole("article", { name: "Pick a date" })).toBeVisible();
  await expect(watcherPage.getByText(/You are an observer on this project/)).toBeVisible();
  await expect(watcherPage.getByRole("button", { name: "Add a card" })).toHaveCount(0);
  await expect(watcherPage.getByRole("button", { name: "Add another list" })).toHaveCount(0);
  await expect(watcherPage.getByRole("button", { name: "List actions" })).toHaveCount(0);
  await expect(watcherPage.locator('[draggable="true"]')).toHaveCount(0);
  await drag(
    watcherPage,
    seen.getByRole("article", { name: "Pick a date" }),
    watcherPage.getByRole("region", { name: "Done" }),
    { x: 100, y: 60 },
  );
  await watcherPage.reload();
  await expect(seen.getByRole("article")).toHaveText(["Pick a date"]);

  // restricted to its owners, the board is gone for the observer
  await ownerPage.goto(boardUrl);
  await ownerPage.getByRole("button", { name: "Whole project" }).click();
  await ownerPage
    .getByRole("dialog", { name: "Board access" })
    .getByRole("switch", { name: "Restrict this board" })
    .click();
  await expect(ownerPage.getByRole("button", { name: "Restricted" })).toBeVisible();
  await watcherPage.reload();
  await expect(watcherPage.getByRole("heading", { name: "Board not found" })).toBeVisible();
  await other.close();
  await context.close();
});

// Drags the way a pointer does: the browser keeps sending dragover while the
// pointer moves, and the slot that opens under it must take the drop too.
async function drag(page: Page, from: Locator, to: Locator, at: { x: number; y: number }) {
  await from.hover();
  await page.mouse.down();
  await to.hover({ position: at });
  await to.hover({ position: { x: at.x + 4, y: at.y + 4 } });
  await page.mouse.up();
}
