import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError } from "@/test/fakeApi";
import {
  B,
  C,
  LISTS,
  detail,
  open,
  show,
  signedIn,
  tile,
  where,
  writes,
  type Routes,
} from "@/test/boardPage";

const label = (id: number, name: string, color: string) => ({
  id,
  board_id: 7,
  name,
  color,
  created_at: "2026-11-02T10:00:00.000Z",
});
const URGENT = label(1, "Urgent", "red");
const TEAL = label(2, "", "teal");
const DESIGN = label(3, "Design", "indigo");

// "Write the brief" wears Urgent and the colour-only teal label; 99 was deleted.
const worn = [1, 2, 99];
const board = (routes: Routes = {}, role = "member") =>
  signedIn(
    {
      [`GET ${B}/labels`]: { status: 200, body: [URGENT, TEAL, DESIGN] },
      [`GET ${B}/lists`]: {
        status: 200,
        body: [
          {
            ...LISTS[0],
            cards: [tile(101, "Write the brief", { label_ids: worn }), tile(102, "Pick a date")],
          },
        ],
      },
      [`GET ${C}`]: { status: 200, body: detail({ label_ids: worn }) },
      ...routes,
    },
    role,
  );

const tileOf = (title: string) =>
  screen
    .getByRole("region", { name: "To do" })
    .querySelector<HTMLElement>(`article[aria-label="${title}"]`) as HTMLElement;
const labelsOn = (el: HTMLElement) =>
  within(el)
    .queryAllByRole("listitem")
    .map((item) => item.textContent);

async function labelsPopup() {
  const dialog = await open();
  const fact = within(dialog).getByRole("group", { name: "Labels" });
  fireEvent.click(within(fact).getByRole("button", { name: "Edit labels" }));
  return { dialog, fact, panel: await screen.findByRole("dialog", { name: "Labels" }) };
}

afterEach(() => vi.unstubAllGlobals());

describe("labels on a card", () => {
  it("the tiles show the labels of their cards", async () => {
    board();
    show();

    await screen.findByRole("button", { name: "Write the brief" });
    const labels = within(tileOf("Write the brief")).getByRole("list", { name: "Labels" });
    expect(labelsOn(labels)).toEqual(["Urgent", "Teal label"]);
    expect(within(tileOf("Pick a date")).queryByRole("list", { name: "Labels" })).toBeNull();
  });

  it("a press on a tile's labels opens its card", async () => {
    board();
    show();

    await screen.findByRole("button", { name: "Write the brief" });
    fireEvent.click(within(tileOf("Write the brief")).getByRole("list", { name: "Labels" }));
    expect(await screen.findByRole("dialog", { name: "Write the brief" })).toBeVisible();
    expect(where).toBe("/c/harbor/p/5/b/7?card=101");
  });

  it("the board waits for its labels, and a failed load tries again", async () => {
    let fail = true;
    board({
      [`GET ${B}/labels`]: () =>
        fail
          ? { status: 500, body: apiError("INTERNAL") }
          : { status: 200, body: [URGENT, TEAL, DESIGN] },
    });
    show();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong on our side. Try again.",
    );
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("button", { name: "Write the brief" });
    expect(labelsOn(tileOf("Write the brief"))).toEqual(["Urgent", "Teal label"]);
  });

  it("a card with no labels offers the labels button to a member", async () => {
    board({
      [`GET ${B}/cards/102`]: { status: 200, body: detail(tile(102, "Pick a date")) },
    });
    show();

    fireEvent.click(await screen.findByRole("button", { name: "Pick a date" }));
    const dialog = await screen.findByRole("dialog", { name: "Pick a date" });
    const fact = within(dialog).getByRole("group", { name: "Labels" });
    expect(labelsOn(fact)).toEqual([]);
    fireEvent.click(within(fact).getByRole("button", { name: "Edit labels" }));
    expect(await screen.findByRole("dialog", { name: "Labels" })).toBeVisible();
  });

  it("the card shows its labels and the card menu offers them to a member", async () => {
    board();
    show();

    const dialog = await open();
    const fact = within(dialog).getByRole("group", { name: "Labels" });
    expect(labelsOn(fact)).toEqual(["Urgent", "Teal label"]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Card menu" }));
    const menu = await screen.findByRole("dialog", { name: "Card menu" });
    fireEvent.click(within(menu).getByRole("button", { name: "Labels" }));
    const panel = await screen.findByRole("dialog", { name: "Labels" });
    expect(within(panel).getByRole("button", { name: "Urgent" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(panel).getByRole("button", { name: "Teal label" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(panel).getByRole("button", { name: "Design" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("a member puts a label on the card and takes one off, and the tile follows", async () => {
    const calls = board({
      [`PUT ${C}/labels/3`]: { status: 204 },
      [`DELETE ${C}/labels/1`]: { status: 204 },
    });
    show();

    const { fact, panel } = await labelsPopup();
    fireEvent.click(within(panel).getByRole("button", { name: "Design" }));
    await waitFor(() =>
      expect(within(panel).getByRole("button", { name: "Design" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
    fireEvent.click(within(panel).getByRole("button", { name: "Urgent" }));
    await waitFor(() =>
      expect(within(panel).getByRole("button", { name: "Urgent" })).toHaveAttribute(
        "aria-pressed",
        "false",
      ),
    );

    expect(writes(calls).map((c) => `${c.method} ${c.path}`)).toEqual([
      `PUT ${C}/labels/3`,
      `DELETE ${C}/labels/1`,
    ]);
    expect(labelsOn(fact)).toEqual(["Teal label", "Design"]);
    expect(labelsOn(tileOf("Write the brief"))).toEqual(["Teal label", "Design"]);
  });

  it("the labels popup finds labels by name", async () => {
    board();
    show();

    const { panel } = await labelsPopup();
    fireEvent.change(within(panel).getByRole("searchbox", { name: "Search labels" }), {
      target: { value: "des" },
    });
    expect(within(panel).getByRole("button", { name: "Design" })).toBeVisible();
    expect(within(panel).queryByRole("button", { name: "Urgent" })).toBeNull();

    fireEvent.change(within(panel).getByRole("searchbox", { name: "Search labels" }), {
      target: { value: "teal" },
    });
    expect(within(panel).getByRole("button", { name: "Teal label" })).toBeVisible();
    expect(within(panel).queryByRole("button", { name: "Design" })).toBeNull();
  });

  it("a member creates a label, which the popup lists", async () => {
    const calls = board({
      [`POST ${B}/labels`]: (body) => ({
        status: 201,
        body: { ...label(4, "", "teal"), ...(body as object) },
      }),
    });
    show();

    const { panel } = await labelsPopup();
    fireEvent.click(within(panel).getByRole("button", { name: "Create a new label" }));
    const create = await screen.findByRole("dialog", { name: "Create label" });
    fireEvent.change(within(create).getByRole("textbox", { name: "Name" }), {
      target: { value: "  Blocked " },
    });
    fireEvent.click(within(create).getByRole("button", { name: "Green" }));
    expect(within(create).getByRole("button", { name: "Green" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(within(create).getByRole("button", { name: "Save" }));

    const back = await screen.findByRole("dialog", { name: "Labels" });
    expect(within(back).getByRole("button", { name: "Blocked" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(writes(calls).map((c) => c.body)).toEqual([{ name: "Blocked", color: "green" }]);
  });

  it("a member renames and recolours a label, and the card and its tile follow", async () => {
    const calls = board({
      [`PATCH ${B}/labels/1`]: (body) => ({
        status: 200,
        body: { ...URGENT, ...(body as object) },
      }),
    });
    show();

    const { fact, panel } = await labelsPopup();
    fireEvent.click(within(panel).getByRole("button", { name: "Edit label Urgent" }));
    const edit = await screen.findByRole("dialog", { name: "Edit label" });
    const name = within(edit).getByRole("textbox", { name: "Name" });
    expect(name).toHaveValue("Urgent");
    expect(within(edit).getByRole("button", { name: "Red" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.change(name, { target: { value: "Late" } });
    fireEvent.click(within(edit).getByRole("button", { name: "Amber" }));
    fireEvent.click(within(edit).getByRole("button", { name: "Save" }));

    await screen.findByRole("dialog", { name: "Labels" });
    expect(writes(calls).map((c) => c.body)).toEqual([{ name: "Late", color: "amber" }]);
    expect(labelsOn(fact)).toEqual(["Late", "Teal label"]);
    expect(labelsOn(tileOf("Write the brief"))).toEqual(["Late", "Teal label"]);
  });

  it("deleting a label takes it off the card and its tile", async () => {
    const calls = board({ [`DELETE ${B}/labels/1`]: { status: 204 } });
    show();

    const { fact, panel } = await labelsPopup();
    fireEvent.click(within(panel).getByRole("button", { name: "Edit label Urgent" }));
    const edit = await screen.findByRole("dialog", { name: "Edit label" });
    fireEvent.click(within(edit).getByRole("button", { name: "Delete" }));

    const back = await screen.findByRole("dialog", { name: "Labels" });
    expect(within(back).queryByRole("button", { name: "Urgent" })).toBeNull();
    expect(writes(calls).map((c) => `${c.method} ${c.path}`)).toEqual([`DELETE ${B}/labels/1`]);
    expect(labelsOn(fact)).toEqual(["Teal label"]);
    expect(labelsOn(tileOf("Write the brief"))).toEqual(["Teal label"]);
  });

  it("back in the label view returns to the labels and saves nothing", async () => {
    const calls = board();
    show();

    const { panel } = await labelsPopup();
    fireEvent.click(within(panel).getByRole("button", { name: "Edit label Urgent" }));
    const edit = await screen.findByRole("dialog", { name: "Edit label" });
    fireEvent.change(within(edit).getByRole("textbox", { name: "Name" }), {
      target: { value: "Late" },
    });
    fireEvent.click(within(edit).getByRole("button", { name: "Back to labels" }));

    const back = await screen.findByRole("dialog", { name: "Labels" });
    expect(within(back).getByRole("button", { name: "Urgent" })).toBeVisible();
    expect(writes(calls)).toEqual([]);
  });

  it("a refused label change says why and keeps the popup open", async () => {
    board({ [`POST ${B}/labels`]: { status: 409, body: apiError("TOO_MANY_LABELS") } });
    show();

    const { dialog, panel } = await labelsPopup();
    fireEvent.click(within(panel).getByRole("button", { name: "Create a new label" }));
    const create = await screen.findByRole("dialog", { name: "Create label" });
    fireEvent.click(within(create).getByRole("button", { name: "Save" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "This board has 100 labels. Delete some first.",
    );
    expect(screen.getByRole("dialog", { name: "Create label" })).toBeVisible();
  });

  it("an observer reads the labels with nothing to change", async () => {
    board(
      { [`GET ${B}/cards/102`]: { status: 200, body: detail(tile(102, "Pick a date")) } },
      "observer",
    );
    show();

    const dialog = await open();
    const fact = within(dialog).getByRole("group", { name: "Labels" });
    expect(labelsOn(fact)).toEqual(["Urgent", "Teal label"]);
    expect(within(fact).queryByRole("button")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close card" }));
    fireEvent.click(await screen.findByRole("button", { name: "Pick a date" }));
    const bare = await screen.findByRole("dialog", { name: "Pick a date" });
    expect(within(bare).queryByRole("group", { name: "Labels" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Card menu" })).toBeNull();
  });
});
