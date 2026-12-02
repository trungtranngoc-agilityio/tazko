import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CompanyLayout } from "@/app/layouts/CompanyLayout";
import { BoardPage } from "@/pages/board/BoardPage";
import { apiError, fakeApi, type Call, type Reply } from "@/test/fakeApi";

const ANA = { id: 1, email: "ana@harbor.vn", name: "Ana Tran", avatar_url: null };
const HARBOR = { slug: "harbor", name: "Harbor Studio", role: "member", status: "active" };
const P = "/api/orgs/harbor/projects/5";
const B = `${P}/boards/7`;
const C = `${B}/cards/101`;

const project = (role = "member") => ({
  id: 5,
  name: "Website relaunch",
  description: "",
  color: "c0",
  default_background: "sea",
  members_can_create_boards: true,
  members_can_invite: false,
  aging_enabled: true,
  aging_days: 7,
  created_at: "2026-11-01T10:00:00.000Z",
  archived_at: null,
  role,
});
const BOARD = {
  id: 7,
  project_id: 5,
  name: "Launch plan",
  background: "sea",
  restricted: false,
  starred: false,
  access: null,
  lists: 1,
  cards: 2,
  created_at: "2026-11-02T10:00:00.000Z",
  archived_at: null,
};
const tile = (id: number, title: string, over: Record<string, unknown> = {}) => ({
  id,
  list_id: 11,
  title,
  rank: `a${id}`,
  due_at: null,
  done_at: null,
  cover_color: null,
  created_at: "2026-11-03T10:00:00.000Z",
  updated_at: "2026-11-03T10:00:00.000Z",
  archived_at: null,
  label_ids: [],
  member_ids: [],
  checklist_items: 0,
  checklist_done: 0,
  comments: 0,
  ...over,
});
const LISTS = [
  {
    id: 11,
    board_id: 7,
    name: "To do",
    rank: "a",
    created_at: "2026-11-02T10:00:00.000Z",
    archived_at: null,
    cards: [tile(101, "Write the brief"), tile(102, "Pick a date")],
  },
];
const DESCRIPTION = "<p>Ship it by <b>Friday</b></p>";
const detail = (over: Record<string, unknown> = {}) => ({
  ...tile(101, "Write the brief"),
  description: DESCRIPTION,
  ...over,
});

type Routes = Record<string, Reply | "hang" | ((body: unknown) => Reply | Promise<Reply>)>;

function signedIn(routes: Routes = {}, role = "member"): Call[] {
  return fakeApi({
    "GET /api/me": { status: 200, body: ANA },
    "GET /api/orgs": { status: 200, body: [HARBOR] },
    [`GET ${P}`]: { status: 200, body: project(role) },
    [`GET ${B}`]: { status: 200, body: BOARD },
    [`GET ${B}/lists`]: { status: 200, body: LISTS },
    [`GET ${C}`]: { status: 200, body: detail() },
    ...routes,
  });
}

let where = "";
function Where() {
  const location = useLocation();
  where = location.pathname + location.search;
  return null;
}

function show(at = "/c/harbor/p/5/b/7") {
  render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/c/:slug" element={<CompanyLayout />}>
          <Route
            path="p/:projectId/b/:boardId"
            element={
              <>
                <BoardPage />
                <Where />
              </>
            }
          />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const writes = (calls: Call[]) => calls.filter((c) => c.method !== "GET");
const theCard = () => screen.findByRole("dialog", { name: "Write the brief" });

async function open() {
  fireEvent.click(await screen.findByRole("button", { name: "Write the brief" }));
  return theCard();
}

async function openEditor() {
  const dialog = await open();
  fireEvent.click(within(dialog).getByRole("button", { name: "Edit the description" }));
  // The editor is its own chunk; the first load in a busy test run can be slow.
  return within(dialog).findByRole("textbox", { name: "Description" }, { timeout: 5000 });
}

const keys = (target: HTMLElement, key: string, mod = true) =>
  fireEvent.keyDown(target, { key, ctrlKey: mod });

afterEach(() => vi.unstubAllGlobals());

describe("card dialog", () => {
  it("a tile opens its card and Close puts the board back", async () => {
    signedIn();
    show();

    const dialog = await open();
    expect(
      within(dialog).getByRole("heading", { level: 2, name: "Write the brief" }),
    ).toBeVisible();
    expect(within(dialog).getByText("in list")).toHaveTextContent("in list To do");
    const description = within(dialog).getByRole("region", { name: "Description" });
    expect(within(description).getByText("Friday").tagName).toBe("B");
    expect(
      within(dialog).getByRole("complementary", { name: "Comments and activity" }),
    ).toBeVisible();
    expect(where).toBe("/c/harbor/p/5/b/7?card=101");

    fireEvent.click(within(dialog).getByRole("button", { name: "Close card" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(where).toBe("/c/harbor/p/5/b/7");
  });

  it("Escape and a press beside the dialog close the card", async () => {
    signedIn();
    show();

    await open();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();

    const dialog = await open();
    fireEvent.click(dialog);
    expect(screen.getByRole("dialog")).toBeVisible();
    fireEvent.click(dialog.parentElement as HTMLElement);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a card named in the address opens with the board", async () => {
    signedIn();
    show("/c/harbor/p/5/b/7?card=101");

    expect(await theCard()).toBeVisible();
    expect(screen.getByRole("region", { name: "To do" })).toBeInTheDocument();
  });

  it("a card that is not there says so", async () => {
    signedIn({ [`GET ${B}/cards/999`]: { status: 404, body: apiError("NOT_FOUND") } });
    show("/c/harbor/p/5/b/7?card=999");

    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("This card is not on the board.")).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close card" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a member renames the card and the tile follows", async () => {
    const calls = signedIn({
      [`PATCH ${C}`]: (body) => ({ status: 200, body: { ...detail(), ...(body as object) } }),
    });
    show();

    const dialog = await open();
    fireEvent.click(within(dialog).getByRole("button", { name: "Write the brief" }));
    const input = within(dialog).getByRole("textbox", { name: "Card title" });
    fireEvent.change(input, { target: { value: " Write the short brief " } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() =>
      expect(writes(calls)).toEqual([
        expect.objectContaining({
          method: "PATCH",
          path: C,
          body: { title: "Write the short brief" },
        }),
      ]),
    );
    expect(await screen.findByRole("dialog", { name: "Write the short brief" })).toBeVisible();
    const todo = screen.getByRole("region", { name: "To do" });
    expect(within(todo).getByRole("article", { name: "Write the short brief" })).toBeVisible();
  });

  it("a member marks the card done and not done", async () => {
    const calls = signedIn({
      [`PATCH ${C}`]: (body) => ({
        status: 200,
        body: detail({
          done_at: (body as { done: boolean }).done ? "2026-12-02T09:00:00.000Z" : null,
        }),
      }),
    });
    show();

    const dialog = await open();
    const done = within(dialog).getByRole("checkbox", { name: "Mark complete" });
    expect(done).toHaveAttribute("aria-checked", "false");
    fireEvent.click(done);
    await waitFor(() => expect(done).toHaveAttribute("aria-checked", "true"));
    fireEvent.click(done);
    await waitFor(() => expect(done).toHaveAttribute("aria-checked", "false"));
    expect(writes(calls).map((c) => c.body)).toEqual([{ done: true }, { done: false }]);
  });

  it("a refused change says why", async () => {
    signedIn({ [`PATCH ${C}`]: { status: 409, body: apiError("BOARD_CLOSED") } });
    show();

    const dialog = await open();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Mark complete" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "This board is closed. Reopen it to make changes.",
    );
    expect(within(dialog).getByRole("checkbox", { name: "Mark complete" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  it("a member edits the description and saves it", async () => {
    const saved = "<p><strong>Ship it by Friday</strong></p>";
    const calls = signedIn({
      [`PATCH ${C}`]: { status: 200, body: detail({ description: saved }) },
    });
    show();

    const editor = await openEditor();
    expect(editor).toHaveTextContent("Ship it by Friday");
    keys(editor, "a");
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(writes(calls)).toEqual([
        expect.objectContaining({ method: "PATCH", path: C, body: { description: saved } }),
      ]),
    );
    const description = await screen.findByRole("region", { name: "Description" });
    await waitFor(() => expect(within(description).queryByRole("textbox")).toBeNull());
    expect(within(description).getByText("Ship it by Friday").tagName).toBe("STRONG");
  });

  it("the editor adds no inline style, which the site's content policy refuses", async () => {
    signedIn();
    show();
    const before = document.querySelectorAll("style").length;

    await openEditor();

    expect(document.querySelectorAll("style")).toHaveLength(before);
  });

  it("ctrl+enter saves the description", async () => {
    const calls = signedIn({ [`PATCH ${C}`]: { status: 200, body: detail() } });
    show();

    const editor = await openEditor();
    keys(editor, "Enter");

    await waitFor(() => expect(writes(calls)).toHaveLength(1));
    expect(writes(calls)[0]?.body).toEqual({
      description: "<p>Ship it by <strong>Friday</strong></p>",
    });
  });

  it("cancel and escape leave the description as it was", async () => {
    const calls = signedIn();
    show();

    let editor = await openEditor();
    keys(editor, "a");
    keys(editor, "Backspace", false);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("textbox", { name: "Description" })).toBeNull();
    expect(screen.getByText("Friday")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Edit the description" }));
    editor = await screen.findByRole("textbox", { name: "Description" });
    keys(editor, "Escape", false);
    expect(screen.queryByRole("textbox", { name: "Description" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Write the brief" })).toBeVisible();
    expect(writes(calls)).toEqual([]);
  });

  it("an emptied description is saved empty", async () => {
    const calls = signedIn({ [`PATCH ${C}`]: { status: 200, body: detail({ description: "" }) } });
    show();

    const editor = await openEditor();
    keys(editor, "a");
    keys(editor, "Backspace", false);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(writes(calls).map((c) => c.body)).toEqual([{ description: "" }]));
    expect(
      await screen.findByRole("button", { name: "Add a more detailed description…" }),
    ).toBeVisible();
  });

  it("a link must start with http or https", async () => {
    const calls = signedIn();
    show();

    await openEditor();
    fireEvent.click(screen.getByRole("button", { name: "Link" }));
    const address = screen.getByRole("textbox", { name: "Link address" });
    fireEvent.change(address, { target: { value: "javascript:alert(1)" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a link that starts with https:// or http://",
    );
    expect(screen.getByRole("textbox", { name: "Description" }).querySelector("a")).toBeNull();
    expect(writes(calls)).toEqual([]);
  });

  it("a refused save keeps the draft", async () => {
    signedIn({ [`PATCH ${C}`]: { status: 409, body: apiError("BOARD_CLOSED") } });
    show();

    const editor = await openEditor();
    keys(editor, "a");
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This board is closed. Reopen it to make changes.",
    );
    const still = screen.getByRole("textbox", { name: "Description" });
    expect(still.querySelector("strong")).toHaveTextContent("Ship it by Friday");
  });

  it("a description over the cap says so", async () => {
    const tooLong = {
      error: {
        code: "VALIDATION_ERROR",
        message: "description: too long",
        details: [{ field: "description", message: "at most 20000 characters" }],
      },
    };
    signedIn({ [`PATCH ${C}`]: { status: 422, body: tooLong } });
    show();

    await openEditor();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The description is too long. Keep it under 20,000 characters.",
    );
    expect(screen.getByRole("textbox", { name: "Description" })).toBeVisible();
  });

  it("an open draft keeps the card open on escape and a press beside it", async () => {
    signedIn();
    show();

    await openEditor();
    const save = screen.getByRole("button", { name: "Save" });
    save.focus();
    fireEvent.keyDown(save, { key: "Escape" });
    fireEvent.click(screen.getByRole("dialog").parentElement as HTMLElement);

    expect(screen.getByRole("textbox", { name: "Description" })).toBeVisible();
    expect(screen.getByRole("dialog", { name: "Write the brief" })).toBeVisible();
  });

  it("escape in the title or link box keeps the card open", async () => {
    signedIn();
    show();

    const dialog = await open();
    fireEvent.click(within(dialog).getByRole("button", { name: "Write the brief" }));
    const title = within(dialog).getByRole("textbox", { name: "Card title" });
    fireEvent.change(title, { target: { value: "Something else" } });
    fireEvent.keyDown(title, { key: "Escape" });
    expect(within(dialog).queryByRole("textbox", { name: "Card title" })).toBeNull();
    expect(within(dialog).getByRole("heading", { level: 2 })).toHaveTextContent("Write the brief");

    fireEvent.click(within(dialog).getByRole("button", { name: "Edit the description" }));
    fireEvent.click(await within(dialog).findByRole("button", { name: "Link" }, { timeout: 5000 }));
    fireEvent.keyDown(within(dialog).getByRole("textbox", { name: "Link address" }), {
      key: "Escape",
    });
    expect(screen.getByRole("dialog", { name: "Write the brief" })).toBeVisible();
  });

  it("an archived card, or one whose list is not on the board, only reads", async () => {
    signedIn({
      [`GET ${B}/cards/103`]: {
        status: 200,
        body: {
          ...tile(103, "Old idea", { archived_at: "2026-11-20T10:00:00.000Z" }),
          description: "<p>Kept</p>",
        },
      },
      [`GET ${B}/cards/104`]: {
        status: 200,
        body: { ...tile(104, "Parked", { list_id: 99 }), description: "<p>Kept</p>" },
      },
    });
    for (const [id, name] of [
      [103, "Old idea"],
      [104, "Parked"],
    ] as const) {
      show(`/c/harbor/p/5/b/7?card=${id}`);
      const dialog = await screen.findByRole("dialog", { name });
      expect(within(dialog).getByRole("checkbox", { name: "Mark complete" })).toBeDisabled();
      expect(within(dialog).queryByRole("button", { name })).toBeNull();
      expect(within(dialog).queryByRole("button", { name: "Edit the description" })).toBeNull();
      if (id === 104) expect(within(dialog).queryByText("in list")).toBeNull();
      cleanup();
    }
  });

  it("an empty description invites one", async () => {
    signedIn({ [`GET ${C}`]: { status: 200, body: detail({ description: "" }) } });
    show();

    const dialog = await open();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Add a more detailed description…" }),
    );
    expect(
      await within(dialog).findByRole("textbox", { name: "Description" }, { timeout: 5000 }),
    ).toBeVisible();
  });

  it("an observer reads the card with nothing to change", async () => {
    signedIn(
      {
        [`GET ${B}/cards/102`]: {
          status: 200,
          body: { ...tile(102, "Pick a date"), description: "" },
        },
      },
      "observer",
    );
    show();

    const dialog = await open();
    expect(within(dialog).getByText("Friday")).toBeVisible();
    expect(within(dialog).getByRole("checkbox", { name: "Mark complete" })).toBeDisabled();
    expect(within(dialog).queryByRole("button", { name: "Write the brief" })).toBeNull();
    expect(
      within(dialog).getByRole("heading", { level: 2, name: "Write the brief" }),
    ).toBeVisible();
    expect(within(dialog).queryByRole("button", { name: "Edit the description" })).toBeNull();
    fireEvent.click(within(dialog).getByText("Friday"));
    expect(within(dialog).queryByRole("textbox")).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: "Close card" }));
    fireEvent.click(await screen.findByRole("button", { name: "Pick a date" }));
    const other = await screen.findByRole("dialog", { name: "Pick a date" });
    expect(within(other).getByText("No description.")).toBeVisible();
  });
});
