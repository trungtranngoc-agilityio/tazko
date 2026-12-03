import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError } from "@/test/fakeApi";
import {
  B,
  C,
  LISTS,
  P,
  boardBody,
  detail,
  open,
  show,
  signedIn,
  tile,
  writes,
  type Routes,
} from "@/test/boardPage";

const person = (user_id: number, name: string, role = "member") => ({
  user_id,
  name,
  avatar_url: null,
  role,
});
const ANA = person(1, "Ana Tran");
const BAO = person(2, "Bao Le", "owner");
const OLGA = person(3, "Olga Ivanova", "observer");

// "Write the brief" has Ana and Bao on it, and 99, who no longer opens the
// board; it was due in 2020. "Pick a date" is done and due in 2099.
const on = [1, 2, 99];
const PAST = "2020-01-15T12:00:00.000Z";
const LATER = "2099-06-10T12:00:00.000Z";
const DONE = "2026-11-20T10:00:00.000Z";
const board = (routes: Routes = {}, role = "member") =>
  signedIn(
    {
      [`GET ${B}/people`]: { status: 200, body: [ANA, BAO, OLGA] },
      [`GET ${B}/lists`]: {
        status: 200,
        body: [
          {
            ...LISTS[0],
            cards: [
              tile(101, "Write the brief", { member_ids: on, due_at: PAST }),
              tile(102, "Pick a date", { due_at: LATER, done_at: DONE }),
            ],
          },
        ],
      },
      [`GET ${C}`]: { status: 200, body: detail({ member_ids: on, due_at: PAST }) },
      ...routes,
    },
    role,
  );

const tileOf = (title: string) =>
  screen
    .getByRole("region", { name: "To do" })
    .querySelector<HTMLElement>(`article[aria-label="${title}"]`) as HTMLElement;
// Each face is named for screen readers and on hover.
const peopleOn = (el: HTMLElement) =>
  within(el)
    .queryAllByRole("listitem")
    .map((item) => item.title);
const doneBox = (title: string) =>
  within(tileOf(title)).getByRole("checkbox", { name: `Mark ${title} complete` });

async function membersPopup() {
  const dialog = await open();
  const fact = within(dialog).getByRole("group", { name: "Members" });
  fireEvent.click(within(fact).getByRole("button", { name: "Add members" }));
  return { dialog, fact, panel: await screen.findByRole("dialog", { name: "Members" }) };
}

afterEach(() => vi.unstubAllGlobals());

describe("people, due dates and done on the board", () => {
  it("the tiles show their people, due dates and done", async () => {
    board();
    show();

    await screen.findByRole("button", { name: "Write the brief" });
    const brief = tileOf("Write the brief");
    expect(peopleOn(within(brief).getByRole("list", { name: "Members" }))).toEqual([
      "Ana Tran",
      "Bao Le",
    ]);
    expect(within(brief).getByText("Jan 15")).toBeVisible();
    expect(brief).toHaveTextContent("Due Jan 15, Overdue");
    expect(doneBox("Write the brief")).toHaveAttribute("aria-checked", "false");

    const date = tileOf("Pick a date");
    expect(within(date).queryByRole("list", { name: "Members" })).toBeNull();
    expect(date).toHaveTextContent("Due Jun 10, Complete");
    expect(doneBox("Pick a date")).toHaveAttribute("aria-checked", "true");
  });

  it("a tile's due date says due soon within a day and nothing more later", async () => {
    const soon = new Date(Date.now() + 3 * 3600_000).toISOString();
    board({
      [`GET ${B}/lists`]: {
        status: 200,
        body: [
          {
            ...LISTS[0],
            cards: [
              tile(101, "Write the brief", { due_at: soon }),
              tile(102, "Pick a date", { due_at: LATER }),
            ],
          },
        ],
      },
    });
    show();

    await screen.findByRole("button", { name: "Write the brief" });
    expect(tileOf("Write the brief")).toHaveTextContent(/Due \w+ \d+, Due soon/);
    expect(tileOf("Pick a date")).toHaveTextContent("Due Jun 10");
    expect(tileOf("Pick a date")).not.toHaveTextContent("Due Jun 10,");
  });

  it("a member marks a card done and not done from its tile", async () => {
    const calls = board({
      [`PATCH ${C}`]: (body) => ({
        status: 200,
        body: detail({
          member_ids: on,
          due_at: PAST,
          done_at: (body as { done: boolean }).done ? DONE : null,
        }),
      }),
    });
    show();

    await screen.findByRole("button", { name: "Write the brief" });
    fireEvent.click(doneBox("Write the brief"));
    await waitFor(() => expect(doneBox("Write the brief")).toHaveAttribute("aria-checked", "true"));
    expect(tileOf("Write the brief")).toHaveTextContent("Due Jan 15, Complete");
    fireEvent.click(doneBox("Write the brief"));
    await waitFor(() =>
      expect(doneBox("Write the brief")).toHaveAttribute("aria-checked", "false"),
    );

    expect(writes(calls).map((c) => c.body)).toEqual([{ done: true }, { done: false }]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a refused done on a tile says why and leaves the box as it was", async () => {
    board({ [`PATCH ${C}`]: { status: 409, body: apiError("BOARD_CLOSED") } });
    show();

    await screen.findByRole("button", { name: "Write the brief" });
    fireEvent.click(doneBox("Write the brief"));

    expect(await screen.findByRole("alert")).toHaveTextContent("This board is closed");
    expect(doneBox("Write the brief")).toHaveAttribute("aria-checked", "false");
  });

  it("an observer sees done on the tiles but cannot tick it", async () => {
    board({}, "observer");
    show();

    await screen.findByRole("button", { name: "Write the brief" });
    expect(doneBox("Pick a date")).toBeDisabled();
    expect(doneBox("Write the brief")).toBeDisabled();
  });

  it("the board waits for its people, and a failed load tries again", async () => {
    let fail = true;
    board({
      [`GET ${B}/people`]: () =>
        fail ? { status: 500, body: apiError("INTERNAL") } : { status: 200, body: [ANA, BAO] },
    });
    show();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong on our side. Try again.",
    );
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("button", { name: "Write the brief" });
    expect(peopleOn(tileOf("Write the brief"))).toEqual(["Ana Tran", "Bao Le"]);
  });
});

describe("people on a card", () => {
  it("the card shows its people first and the card menu offers them to a member", async () => {
    board();
    show();

    const dialog = await open();
    const groups = within(dialog).getAllByRole("group");
    expect(groups[0]).toHaveAccessibleName("Members");
    expect(peopleOn(groups[0] as HTMLElement)).toEqual(["Ana Tran", "Bao Le"]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Card menu" }));
    const menu = await screen.findByRole("dialog", { name: "Card menu" });
    const items = within(menu)
      .getAllByRole("button")
      .map((b) => b.textContent)
      .filter(Boolean);
    expect(items).toEqual(["Members", "Labels", "Checklist", "Dates", "Cover"]);
    fireEvent.click(within(menu).getByRole("button", { name: "Members" }));
    const panel = await screen.findByRole("dialog", { name: "Members" });
    expect(within(panel).getByRole("button", { name: "Ana Tran" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(panel).getByRole("button", { name: "Bao Le" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("a member puts someone on the card and takes someone off, and the tile follows", async () => {
    const three = [ANA, BAO, person(4, "Chi Pham")];
    const calls = board({
      [`GET ${B}/people`]: { status: 200, body: three },
      [`PUT ${C}/members/4`]: { status: 204 },
      [`DELETE ${C}/members/1`]: { status: 204 },
    });
    show();

    const { fact, panel } = await membersPopup();
    fireEvent.click(within(panel).getByRole("button", { name: "Chi Pham" }));
    await waitFor(() =>
      expect(within(panel).getByRole("button", { name: "Chi Pham" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
    fireEvent.click(within(panel).getByRole("button", { name: "Ana Tran" }));
    await waitFor(() =>
      expect(within(panel).getByRole("button", { name: "Ana Tran" })).toHaveAttribute(
        "aria-pressed",
        "false",
      ),
    );

    expect(writes(calls).map((c) => `${c.method} ${c.path}`)).toEqual([
      `PUT ${C}/members/4`,
      `DELETE ${C}/members/1`,
    ]);
    expect(peopleOn(fact)).toEqual(["Bao Le", "Chi Pham"]);
    expect(peopleOn(tileOf("Write the brief"))).toEqual(["Bao Le", "Chi Pham"]);
  });

  it("the members popup finds people by name and never offers an observer", async () => {
    board();
    show();

    const { panel } = await membersPopup();
    const olga = within(panel).getByRole("button", { name: /Olga Ivanova/ });
    expect(olga).toBeDisabled();
    expect(olga).toHaveTextContent("observer");
    expect(olga).toHaveAttribute("title", "Observers cannot be assigned");
    fireEvent.change(within(panel).getByRole("searchbox", { name: "Search members" }), {
      target: { value: "bao" },
    });
    expect(within(panel).getByRole("button", { name: "Bao Le" })).toBeVisible();
    expect(within(panel).queryByRole("button", { name: "Ana Tran" })).toBeNull();
    expect(within(panel).queryByRole("button", { name: /Olga Ivanova/ })).toBeNull();
  });

  it("a refused change says why and keeps the members popup open", async () => {
    // Chi became an observer after the board was read.
    board({
      [`GET ${B}/people`]: { status: 200, body: [ANA, BAO, person(4, "Chi Pham")] },
      [`PUT ${C}/members/4`]: { status: 409, body: apiError("OBSERVER_NOT_ASSIGNED") },
    });
    show();

    const { dialog, panel } = await membersPopup();
    fireEvent.click(within(panel).getByRole("button", { name: "Chi Pham" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Observers cannot be put on a card.",
    );
    expect(screen.getByRole("dialog", { name: "Members" })).toBeVisible();
    expect(within(panel).getByRole("button", { name: "Chi Pham" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("restricting the board from its access panel stops offering the people left off it", async () => {
    let restricted = false;
    const projectMember = (p: typeof ANA) => ({
      ...p,
      email: "x@harbor.vn",
      account: "active",
      last_seen_at: null,
    });
    board(
      {
        [`GET ${P}/members`]: {
          status: 200,
          body: [ANA, BAO].map((p) =>
            projectMember({ ...p, role: p === ANA ? "owner" : "member" }),
          ),
        },
        [`GET ${B}/people`]: () => ({
          status: 200,
          body: restricted ? [{ ...ANA, role: "owner" }] : [{ ...ANA, role: "owner" }, BAO],
        }),
        [`PUT ${B}/access`]: () => {
          restricted = true;
          return { status: 200, body: boardBody({ restricted: true, access: [] }) };
        },
      },
      "owner",
    );
    show();

    fireEvent.click(await screen.findByRole("button", { name: "Whole project" }));
    const access = screen.getByRole("dialog", { name: "Board access" });
    fireEvent.click(await within(access).findByRole("switch", { name: "Restrict this board" }));
    await screen.findByRole("button", { name: "Restricted" });

    await waitFor(() => expect(peopleOn(tileOf("Write the brief"))).toEqual(["Ana Tran"]));
    fireEvent.click(within(access).getByRole("button", { name: "Close board access" }));
    const { panel } = await membersPopup();
    expect(within(panel).queryByRole("button", { name: "Bao Le" })).toBeNull();
    expect(within(panel).getByRole("button", { name: "Ana Tran" })).toBeVisible();
  });

  it("an observer reads the people with nothing to change", async () => {
    board(
      { [`GET ${B}/cards/102`]: { status: 200, body: detail(tile(102, "Pick a date")) } },
      "observer",
    );
    show();

    const dialog = await open();
    const fact = within(dialog).getByRole("group", { name: "Members" });
    expect(peopleOn(fact)).toEqual(["Ana Tran", "Bao Le"]);
    expect(within(fact).queryByRole("button")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close card" }));
    fireEvent.click(await screen.findByRole("button", { name: "Pick a date" }));
    const bare = await screen.findByRole("dialog", { name: "Pick a date" });
    expect(within(bare).queryByRole("group", { name: "Members" })).toBeNull();
  });
});
