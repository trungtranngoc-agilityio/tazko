import { expect, test, type Locator } from "@playwright/test";
import { companyOwner, signIn, unique } from "./accounts";

// People and done through the browser: the owner puts themself on a card,
// whose tile then shows them, and marks it done from the tile; both survive a
// reload. An observer is listed in the Members popup but never offered, sees
// the person and the done card, and can change neither.

// Faces show initials; each is named on hover and for screen readers.
async function onlyOlive(list: Locator) {
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list.getByRole("listitem")).toHaveAttribute(
    "title",
    "Olive Owner",
  );
}

test("a person put on a card shows on its tile, done is ticked on the tile, and an observer only reads both", async ({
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

  // an observer joins the project first, so the Members popup lists them
  await ownerPage.goto(boardUrl.replace(/\/b\/\d+$/, "/members"));
  await ownerPage.getByPlaceholder("name@example.com").fill(watcher);
  await ownerPage
    .getByRole("combobox", { name: "Role", exact: true })
    .selectOption("observer");
  await ownerPage.getByRole("button", { name: "Invite" }).click();
  await expect(
    ownerPage.getByRole("table", { name: "Pending invites" }),
  ).toContainText(watcher);
  const other = await browser.newContext();
  const watcherPage = await other.newPage();
  await signIn(watcherPage, watcher, "Oscar Observer");

  await ownerPage.goto(boardUrl);
  await ownerPage.getByRole("button", { name: "Add another list" }).click();
  await ownerPage.getByRole("textbox", { name: "List title" }).fill("To do");
  await ownerPage.getByRole("textbox", { name: "List title" }).press("Enter");
  const todo = ownerPage.getByRole("region", { name: "To do" });
  await todo.getByRole("button", { name: "Add a card" }).click();
  await todo
    .getByRole("textbox", { name: "Card title" })
    .fill("Book the venue");
  await todo.getByRole("textbox", { name: "Card title" }).press("Enter");
  await todo.getByRole("button", { name: "Book the venue" }).click();
  const card = ownerPage.getByRole("dialog", { name: "Book the venue" });

  // the owner puts themself on the card; the observer is listed, not offered
  const fact = card.getByRole("group", { name: "Members" });
  await fact.getByRole("button", { name: "Add members" }).click();
  const members = ownerPage.getByRole("dialog", { name: "Members" });
  await expect(
    members.getByRole("button", { name: /Oscar Observer/ }),
  ).toBeDisabled();
  await members.getByRole("button", { name: "Olive Owner" }).click();
  await expect(
    members.getByRole("button", { name: "Olive Owner" }),
  ).toHaveAttribute("aria-pressed", "true");
  await members.getByRole("button", { name: "Close" }).click();
  await onlyOlive(fact);
  await card.getByRole("button", { name: "Close card" }).click();
  const tilePeople = todo.getByRole("list", { name: "Members" });
  await onlyOlive(tilePeople);

  // done from the tile, and both stay after a reload
  const done = todo.getByRole("checkbox", {
    name: "Mark Book the venue complete",
  });
  await todo.getByRole("button", { name: "Book the venue" }).hover();
  await done.click();
  await expect(done).toHaveAttribute("aria-checked", "true");
  await ownerPage.reload();
  await expect(done).toHaveAttribute("aria-checked", "true");
  await onlyOlive(tilePeople);

  // the observer sees both and can change neither
  await watcherPage.goto(new URL(boardUrl).pathname);
  const seenTodo = watcherPage.getByRole("region", { name: "To do" });
  const seenDone = seenTodo.getByRole("checkbox", {
    name: "Mark Book the venue complete",
  });
  await expect(seenDone).toHaveAttribute("aria-checked", "true");
  await expect(seenDone).toBeDisabled();
  await onlyOlive(seenTodo.getByRole("list", { name: "Members" }));
  await seenTodo.getByRole("button", { name: "Book the venue" }).click();
  const seen = watcherPage.getByRole("dialog", { name: "Book the venue" });
  const seenFact = seen.getByRole("group", { name: "Members" });
  await onlyOlive(seenFact);
  await expect(seenFact.getByRole("button")).toHaveCount(0);
  await other.close();
  await context.close();
});
