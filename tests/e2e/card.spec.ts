import { expect, test } from "@playwright/test";
import { companyOwner, signIn, unique } from "./accounts";

// A card through the browser: a tile opens it, the owner renames it, marks it
// done and writes a formatted description, and all of it survives a reload;
// then an observer opens the same card and finds nothing to change.

test("a card keeps its title, done and description, and an observer only reads it", async ({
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
  await todo.getByRole("textbox", { name: "Card title" }).fill("Write the brief");
  await todo.getByRole("textbox", { name: "Card title" }).press("Enter");

  // the tile opens the card; rename it and mark it done
  await todo.getByRole("button", { name: "Write the brief" }).click();
  let card = ownerPage.getByRole("dialog", { name: "Write the brief" });
  await expect(card.getByText("in list To do")).toBeVisible();
  await expect(ownerPage).toHaveURL(/\?card=\d+$/);
  await card.getByRole("button", { name: "Write the brief" }).click();
  await card.getByRole("textbox", { name: "Card title" }).fill("Write the short brief");
  await card.getByRole("textbox", { name: "Card title" }).press("Enter");
  card = ownerPage.getByRole("dialog", { name: "Write the short brief" });
  await expect(todo.getByRole("article", { name: "Write the short brief" })).toBeVisible();
  await card.getByRole("checkbox", { name: "Mark complete" }).click();
  await expect(card.getByRole("checkbox", { name: "Mark complete" })).toHaveAttribute(
    "aria-checked",
    "true",
  );

  // a description with a heading, bold text and a link
  await card.getByRole("button", { name: "Add a more detailed description…" }).click();
  const editor = card.getByRole("textbox", { name: "Description" });
  await expect(editor).toBeFocused();
  await card.getByRole("button", { name: "Heading" }).click();
  await editor.pressSequentially("Goals");
  await editor.press("Enter");
  await editor.press("ControlOrMeta+b");
  await editor.pressSequentially("Ship it");
  await editor.press("ControlOrMeta+b");
  await editor.pressSequentially(" by Friday, see ");
  await card.getByRole("button", { name: "Link" }).click();
  await card.getByRole("textbox", { name: "Link address" }).fill("https://example.com/brief");
  await card.getByRole("button", { name: "Apply" }).click();
  await card.getByRole("button", { name: "Save", exact: true }).click();
  const description = card.getByRole("region", { name: "Description" });
  await expect(description.getByRole("textbox")).toHaveCount(0);
  await expect(description.getByRole("heading", { level: 3, name: "Goals" })).toBeVisible();
  await expect(description.locator("strong")).toHaveText("Ship it");

  // all of it survives a reload, with the card still open
  await ownerPage.reload();
  card = ownerPage.getByRole("dialog", { name: "Write the short brief" });
  await expect(card.getByRole("checkbox", { name: "Mark complete" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(description.getByRole("heading", { level: 3, name: "Goals" })).toBeVisible();
  await expect(description.locator("strong")).toHaveText("Ship it");
  const link = description.getByRole("link", { name: "https://example.com/brief" });
  await expect(link).toHaveAttribute("href", "https://example.com/brief");
  await expect(link).toHaveAttribute("target", "_blank");
  const cardUrl = new URL(ownerPage.url());
  await card.getByRole("button", { name: "Close card" }).click();
  await expect(ownerPage.getByRole("dialog")).toHaveCount(0);
  await expect(ownerPage).toHaveURL(boardUrl);

  // an observer opens the same card and can change nothing
  await ownerPage.goto(boardUrl.replace(/\/b\/\d+$/, "/members"));
  await ownerPage.getByPlaceholder("name@example.com").fill(watcher);
  await ownerPage.getByRole("combobox", { name: "Role", exact: true }).selectOption("observer");
  await ownerPage.getByRole("button", { name: "Invite" }).click();
  await expect(ownerPage.getByRole("table", { name: "Pending invites" })).toContainText(watcher);
  const other = await browser.newContext();
  const watcherPage = await other.newPage();
  await signIn(watcherPage, watcher, "Oscar Observer");
  await watcherPage.goto(cardUrl.pathname + cardUrl.search);
  const seen = watcherPage.getByRole("dialog", { name: "Write the short brief" });
  await expect(seen.locator("strong")).toHaveText("Ship it");
  await expect(seen.getByRole("checkbox", { name: "Mark complete" })).toBeDisabled();
  await expect(seen.getByRole("button", { name: "Write the short brief" })).toHaveCount(0);
  await expect(seen.getByRole("button", { name: "Edit the description" })).toHaveCount(0);
  await seen.getByRole("heading", { level: 3, name: "Goals" }).click();
  await expect(seen.getByRole("textbox")).toHaveCount(0);
  await other.close();
  await context.close();
});
