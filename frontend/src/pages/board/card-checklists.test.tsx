import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError } from "@/test/fakeApi";
import { B, C, LISTS, open, show, signedIn, tile, writes, type Routes } from "@/test/boardPage";

const item = (id: number, checklist_id: number, text: string, done = false) => ({
  id,
  checklist_id,
  text,
  rank: `a${id}`,
  done_at: done ? "2026-11-20T10:00:00.000Z" : null,
  created_at: "2026-11-03T10:00:00.000Z",
});
const checklist = (id: number, title: string, items: ReturnType<typeof item>[]) => ({
  id,
  card_id: 101,
  title,
  rank: `a${id}`,
  created_at: "2026-11-03T10:00:00.000Z",
  items,
});
// "Write the brief" has two checklists, three items of four ticked between them.
const STEPS = checklist(31, "Steps", [
  item(41, 31, "Collect references", true),
  item(42, 31, "Sketch layouts"),
]);
const QA = checklist(32, "QA", [item(43, 32, "Tab order", true), item(44, 32, "Contrast", true)]);

const board = (routes: Routes = {}, role = "member") =>
  signedIn(
    {
      [`GET ${B}/lists`]: {
        status: 200,
        body: [
          {
            ...LISTS[0],
            cards: [
              tile(101, "Write the brief", { checklist_items: 4, checklist_done: 3 }),
              tile(102, "Pick a date", { checklist_items: 2, checklist_done: 2 }),
            ],
          },
        ],
      },
      [`GET ${C}/checklists`]: { status: 200, body: [STEPS, QA] },
      ...routes,
    },
    role,
  );

const tileOf = (title: string) =>
  screen
    .getByRole("region", { name: "To do" })
    .querySelector<HTMLElement>(`article[aria-label="${title}"]`) as HTMLElement;
const section = (name: string) => screen.findByRole("region", { name });
const box = (text: string) => screen.getByRole("checkbox", { name: text });
const progress = (el: HTMLElement) => within(el).getByRole("progressbar");

afterEach(() => vi.unstubAllGlobals());

describe("checklists on the tiles", () => {
  it("the tiles count checklist items and the done ones", async () => {
    board();
    show();

    await screen.findByRole("button", { name: "Write the brief" });
    const brief = within(tileOf("Write the brief")).getByTitle("Checklist items");
    expect(brief).toHaveTextContent("3/4");
    expect(brief).toHaveTextContent("Checklist: 3 of 4 done");
    expect(brief).not.toHaveAttribute("data-complete");
    const date = within(tileOf("Pick a date")).getByTitle("Checklist items");
    expect(date).toHaveTextContent("2/2");
    expect(date).toHaveAttribute("data-complete");
  });

  it("a card without checklist items shows no count", async () => {
    signedIn();
    show();

    await screen.findByRole("button", { name: "Write the brief" });
    expect(within(tileOf("Write the brief")).queryByTitle("Checklist items")).toBeNull();
  });
});

describe("checklists in the card dialog", () => {
  it("the card shows its checklists in order with their progress", async () => {
    board();
    show();

    await open();
    const steps = await section("Steps");
    const qa = await section("QA");
    expect(steps.compareDocumentPosition(qa) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(progress(steps)).toHaveAttribute("aria-valuenow", "50");
    expect(progress(qa)).toHaveAttribute("aria-valuenow", "100");
    expect(within(steps).getByText("50%")).toBeVisible();
    expect(box("Collect references")).toHaveAttribute("aria-checked", "true");
    expect(box("Sketch layouts")).toHaveAttribute("aria-checked", "false");
  });

  it("a member adds a checklist from the card menu, then its items one after another", async () => {
    const calls = board({
      [`POST ${C}/checklists`]: (body) => ({
        status: 201,
        body: checklist(33, (body as { title: string }).title, []),
      }),
      [`POST ${B}/checklists/33/items`]: (body) => ({
        status: 201,
        body: item(50, 33, (body as { text: string }).text),
      }),
    });
    show();

    const dialog = await open();
    await section("QA");
    fireEvent.click(within(dialog).getByRole("button", { name: "Card menu" }));
    fireEvent.click(await screen.findByRole("button", { name: "Checklist" }));
    const panel = await screen.findByRole("dialog", { name: "Add checklist" });
    const title = within(panel).getByRole("textbox", { name: "Title" });
    expect(title).toHaveValue("Checklist");
    fireEvent.change(title, { target: { value: "Launch" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Add" }));

    const launch = await section("Launch");
    expect(screen.queryByRole("dialog", { name: "Add checklist" })).toBeNull();
    const text = within(launch).getByRole("textbox", { name: "New item" });
    expect(text).toHaveFocus();
    fireEvent.change(text, { target: { value: "Book the room" } });
    fireEvent.keyDown(text, { key: "Enter" });

    await within(launch).findByRole("checkbox", { name: "Book the room" });
    // The box stays open for the next item.
    expect(within(launch).getByRole("textbox", { name: "New item" })).toHaveValue("");
    expect(writes(calls).map((c) => [c.method, c.path, c.body])).toEqual([
      ["POST", `${C}/checklists`, { title: "Launch" }],
      ["POST", `${B}/checklists/33/items`, { text: "Book the room" }],
    ]);
    expect(within(tileOf("Write the brief")).getByTitle("Checklist items")).toHaveTextContent(
      "3/5",
    );
  });

  it("add checklist under the checklists opens the same popup", async () => {
    board();
    show();

    const dialog = await open();
    await section("QA");
    fireEvent.click(within(dialog).getByRole("button", { name: "Add checklist" }));
    expect(await screen.findByRole("dialog", { name: "Add checklist" })).toBeVisible();
  });

  it("cancel and escape in the new item box add nothing and keep the card open", async () => {
    const calls = board();
    show();

    const dialog = await open();
    const steps = await section("Steps");
    fireEvent.click(within(steps).getByRole("button", { name: "Add an item" }));
    const text = within(steps).getByRole("textbox", { name: "New item" });
    fireEvent.change(text, { target: { value: "Half typed" } });
    fireEvent.keyDown(text, { key: "Escape" });
    expect(within(steps).queryByRole("textbox", { name: "New item" })).toBeNull();
    expect(dialog).toBeInTheDocument();

    fireEvent.click(within(steps).getByRole("button", { name: "Add an item" }));
    fireEvent.click(within(steps).getByRole("button", { name: "Cancel" }));
    expect(within(steps).queryByRole("textbox", { name: "New item" })).toBeNull();
    expect(writes(calls)).toEqual([]);
  });

  it("a member ticks and unticks an item, and the progress and the tile follow", async () => {
    const calls = board({
      [`PATCH ${B}/checklist-items/42`]: (body) => ({
        status: 200,
        body: item(42, 31, "Sketch layouts", (body as { done: boolean }).done),
      }),
    });
    show();

    await open();
    const steps = await section("Steps");
    fireEvent.click(box("Sketch layouts"));
    await waitFor(() => expect(box("Sketch layouts")).toHaveAttribute("aria-checked", "true"));
    expect(progress(steps)).toHaveAttribute("aria-valuenow", "100");
    expect(within(tileOf("Write the brief")).getByTitle("Checklist items")).toHaveTextContent(
      "4/4",
    );

    fireEvent.click(box("Sketch layouts"));
    await waitFor(() => expect(box("Sketch layouts")).toHaveAttribute("aria-checked", "false"));
    expect(writes(calls).map((c) => c.body)).toEqual([{ done: true }, { done: false }]);
  });

  it("a member renames a checklist and an item", async () => {
    const calls = board({
      [`PATCH ${B}/checklists/31`]: { status: 200, body: { ...STEPS, title: "Plan" } },
      [`PATCH ${B}/checklist-items/42`]: {
        status: 200,
        body: item(42, 31, "Sketch three layouts"),
      },
    });
    show();

    await open();
    const steps = await section("Steps");
    fireEvent.click(within(steps).getByRole("button", { name: "Steps" }));
    const name = within(steps).getByRole("textbox", { name: "Checklist title" });
    fireEvent.change(name, { target: { value: "Plan" } });
    fireEvent.keyDown(name, { key: "Enter" });
    const plan = await section("Plan");

    fireEvent.click(within(plan).getByRole("button", { name: "Sketch layouts" }));
    const text = within(plan).getByRole("textbox", { name: "Item text" });
    fireEvent.change(text, { target: { value: "Sketch three layouts" } });
    fireEvent.keyDown(text, { key: "Enter" });

    await within(plan).findByRole("checkbox", { name: "Sketch three layouts" });
    expect(writes(calls).map((c) => [c.method, c.path, c.body])).toEqual([
      ["PATCH", `${B}/checklists/31`, { title: "Plan" }],
      ["PATCH", `${B}/checklist-items/42`, { text: "Sketch three layouts" }],
    ]);
  });

  it("a member deletes an item and a checklist, and the tile follows", async () => {
    const calls = board({
      [`DELETE ${B}/checklist-items/41`]: { status: 204 },
      [`DELETE ${B}/checklists/32`]: { status: 204 },
    });
    show();

    await open();
    const steps = await section("Steps");
    fireEvent.click(within(steps).getByRole("button", { name: "Delete Collect references" }));
    await waitFor(() => expect(within(steps).queryByText("Collect references")).toBeNull());
    expect(progress(steps)).toHaveAttribute("aria-valuenow", "0");

    fireEvent.click(within(await section("QA")).getByRole("button", { name: "Delete QA" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "QA" })).toBeNull());
    expect(within(tileOf("Write the brief")).getByTitle("Checklist items")).toHaveTextContent(
      "0/1",
    );
    expect(writes(calls).map((c) => [c.method, c.path])).toEqual([
      ["DELETE", `${B}/checklist-items/41`],
      ["DELETE", `${B}/checklists/32`],
    ]);
  });

  it("checklists move up and down", async () => {
    const calls = board({
      [`PUT ${B}/checklists/32/position`]: { status: 200, body: { ...QA, rank: "a0" } },
      [`PUT ${B}/checklists/31/position`]: { status: 200, body: STEPS },
    });
    show();

    await open();
    const qa = await section("QA");
    const steps = await section("Steps");
    expect(within(steps).getByRole("button", { name: "Move Steps up" })).toBeDisabled();
    expect(within(qa).getByRole("button", { name: "Move QA down" })).toBeDisabled();

    fireEvent.click(within(qa).getByRole("button", { name: "Move QA up" }));
    await waitFor(() =>
      expect(
        screen
          .getByRole("region", { name: "QA" })
          .compareDocumentPosition(screen.getByRole("region", { name: "Steps" })) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy(),
    );
    fireEvent.click(
      within(screen.getByRole("region", { name: "QA" })).getByRole("button", {
        name: "Move QA down",
      }),
    );
    await waitFor(() => expect(writes(calls)).toHaveLength(2));
    expect(writes(calls).map((c) => [c.path, c.body])).toEqual([
      [`${B}/checklists/32/position`, { after_id: null }],
      [`${B}/checklists/32/position`, { after_id: 31 }],
    ]);
  });

  it("hide checked items hides the ticked ones until they are shown again", async () => {
    board();
    show();

    await open();
    const steps = await section("Steps");
    fireEvent.click(within(steps).getByRole("button", { name: "Hide checked items (1)" }));
    expect(within(steps).queryByText("Collect references")).toBeNull();
    expect(within(steps).getByText("Sketch layouts")).toBeVisible();

    fireEvent.click(within(steps).getByRole("button", { name: "Show checked items" }));
    expect(within(steps).getByText("Collect references")).toBeVisible();
  });

  it("a refused change says why and changes nothing", async () => {
    board({
      [`POST ${B}/checklists/31/items`]: { status: 409, body: apiError("TOO_MANY_ITEMS") },
    });
    show();

    const dialog = await open();
    const steps = await section("Steps");
    fireEvent.click(within(steps).getByRole("button", { name: "Add an item" }));
    const text = within(steps).getByRole("textbox", { name: "New item" });
    fireEvent.change(text, { target: { value: "One too many" } });
    fireEvent.keyDown(text, { key: "Enter" });

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "This checklist has 200 items. Delete some first.",
    );
    // What was typed stays, to try again after deleting one.
    expect(within(steps).getByRole("textbox", { name: "New item" })).toHaveValue("One too many");
    expect(within(steps).getAllByRole("checkbox")).toHaveLength(2);
  });

  it("checklists that cannot be read say so, and try again", async () => {
    let fail = true;
    board({
      [`GET ${C}/checklists`]: () =>
        fail ? { status: 500, body: apiError("INTERNAL") } : { status: 200, body: [STEPS] },
    });
    show();

    const dialog = await open();
    expect(await within(dialog).findByText("The checklists could not load.")).toBeVisible();
    fail = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Try again" }));
    expect(await section("Steps")).toBeVisible();
  });

  it("until the checklists are read, the card menu offers no checklist and the tile keeps its count", async () => {
    board({ [`GET ${C}/checklists`]: { status: 500, body: apiError("INTERNAL") } });
    show();

    const dialog = await open();
    await within(dialog).findByText("The checklists could not load.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Card menu" }));
    const menu = await screen.findByRole("dialog", { name: "Card menu" });
    expect(within(menu).getByRole("button", { name: "Labels" })).toBeVisible();
    expect(within(menu).queryByRole("button", { name: "Checklist" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Add checklist" })).toBeNull();
    expect(within(tileOf("Write the brief")).getByTitle("Checklist items")).toHaveTextContent(
      "3/4",
    );
  });

  it("an observer reads the checklists with nothing to change", async () => {
    board({}, "observer");
    show();

    const dialog = await open();
    const steps = await section("Steps");
    expect(box("Sketch layouts")).toBeDisabled();
    expect(within(steps).queryByRole("button", { name: "Steps" })).toBeNull();
    expect(within(steps).queryByRole("button", { name: "Sketch layouts" })).toBeNull();
    expect(within(steps).queryByRole("button", { name: "Delete Steps" })).toBeNull();
    expect(within(steps).queryByRole("button", { name: /Delete Collect/ })).toBeNull();
    expect(within(steps).queryByRole("button", { name: "Add an item" })).toBeNull();
    expect(within(steps).queryByRole("button", { name: "Move Steps down" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Add checklist" })).toBeNull();
    // Hiding ticked items only changes the view, so an observer may.
    expect(within(steps).getByRole("button", { name: "Hide checked items (1)" })).toBeEnabled();
  });
});
