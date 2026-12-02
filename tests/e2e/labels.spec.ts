import { expect, test } from "@playwright/test";
import { companyOwner, signIn, unique } from "./accounts";

// Labels through the browser: the owner makes a label from a card, puts it on
// the card, and the card and its tile keep it after a reload; renaming it
// shows everywhere; an observer sees it with nothing to change.

test("a label made from a card stays on the card and its tile, and an observer only reads it", async ({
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

  // make a red label from the card and put it on
  await card.getByRole("button", { name: "Card menu" }).click();
  await ownerPage
    .getByRole("dialog", { name: "Card menu" })
    .getByRole("button", { name: "Labels" })
    .click();
  const labels = ownerPage.getByRole("dialog", { name: "Labels" });
  await labels.getByRole("button", { name: "Create a new label" }).click();
  const create = ownerPage.getByRole("dialog", { name: "Create label" });
  await create.getByLabel("Name").fill("Urgent");
  await create.getByRole("button", { name: "Red" }).click();
  await create.getByRole("button", { name: "Save" }).click();
  await labels.getByRole("button", { name: "Urgent", exact: true }).click();
  await expect(labels.getByRole("button", { name: "Urgent", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await labels.getByRole("button", { name: "Close" }).click();
  const worn = card.getByRole("group", { name: "Labels" });
  await expect(worn.getByRole("listitem")).toHaveText(["Urgent"]);
  const tileLabels = todo.getByRole("list", { name: "Labels" });
  await expect(tileLabels.getByRole("listitem")).toHaveText(["Urgent"]);

  // both keep it after a reload; a rename shows on the card and its tile
  await ownerPage.reload();
  await expect(worn.getByRole("listitem")).toHaveText(["Urgent"]);
  await expect(tileLabels.getByRole("listitem")).toHaveText(["Urgent"]);
  await worn.getByRole("button", { name: "Edit labels" }).click();
  await labels.getByRole("button", { name: "Edit label Urgent" }).click();
  const edit = ownerPage.getByRole("dialog", { name: "Edit label" });
  await edit.getByLabel("Name").fill("Late");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(labels.getByRole("button", { name: "Late", exact: true })).toBeVisible();
  await expect(worn.getByRole("listitem")).toHaveText(["Late"]);
  await expect(tileLabels.getByRole("listitem")).toHaveText(["Late"]);
  const cardUrl = new URL(ownerPage.url());

  // an observer sees the label and nothing to change it with
  await ownerPage.goto(boardUrl.replace(/\/b\/\d+$/, "/members"));
  await ownerPage.getByPlaceholder("name@example.com").fill(watcher);
  await ownerPage.getByRole("combobox", { name: "Role", exact: true }).selectOption("observer");
  await ownerPage.getByRole("button", { name: "Invite" }).click();
  await expect(ownerPage.getByRole("table", { name: "Pending invites" })).toContainText(watcher);
  const other = await browser.newContext();
  const watcherPage = await other.newPage();
  await signIn(watcherPage, watcher, "Oscar Observer");
  await watcherPage.goto(cardUrl.pathname + cardUrl.search);
  const seen = watcherPage.getByRole("dialog", { name: "Book the venue" });
  const seenLabels = seen.getByRole("group", { name: "Labels" });
  await expect(seenLabels.getByRole("listitem")).toHaveText(["Late"]);
  await expect(seenLabels.getByRole("button")).toHaveCount(0);
  await expect(seen.getByRole("button", { name: "Card menu" })).toHaveCount(0);
  await other.close();
  await context.close();
});
