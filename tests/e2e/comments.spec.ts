import { expect, test } from "@playwright/test";
import { companyOwner, signIn, unique } from "./accounts";

// Comments through the browser: the owner comments on a card and edits the
// comment; the comment, its edited mark and the tile count stay after a
// reload; an observer reads it with no comment box and nothing to change.

test("a comment on a card stays after a reload, and an observer only reads it", async ({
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

  // comment, then edit the comment in the same box
  const column = card.getByRole("complementary", { name: "Comments and activity" });
  const box = column.getByRole("textbox", { name: "Comment" });
  await box.fill("Two places answered.\nWaiting on the third.");
  await column.getByRole("button", { name: "Save comment" }).click();
  const mine = column.getByRole("article", { name: "Comment by Olive Owner" });
  await expect(mine).toContainText("Waiting on the third.");
  await expect(box).toHaveValue("");
  await mine.getByRole("button", { name: "Edit" }).click();
  await box.fill("All three answered.");
  await box.press("Control+Enter");
  await expect(mine).toContainText("All three answered.");
  await expect(mine).toContainText("(edited)");
  await expect(todo.getByTitle("Comments")).toContainText("1");

  // the comment and the tile count stay after a reload
  await ownerPage.reload();
  await expect(mine).toContainText("All three answered.");
  await expect(mine).toContainText("(edited)");
  await expect(todo.getByTitle("Comments")).toContainText("1");
  const cardUrl = new URL(ownerPage.url());

  // an observer reads the comment with no box and nothing to change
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
    .getByRole("complementary", { name: "Comments and activity" });
  await expect(seen.getByRole("article")).toContainText("All three answered.");
  await expect(seen.getByRole("textbox", { name: "Comment" })).toHaveCount(0);
  await expect(seen.getByRole("article").getByRole("button")).toHaveCount(0);
  await other.close();
  await context.close();
});
