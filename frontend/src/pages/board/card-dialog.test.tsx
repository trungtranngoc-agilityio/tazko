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
          ...tile(103, "Old idea", {
            archived_at: "2026-11-20T10:00:00.000Z",
            cover_color: "teal",
          }),
          description: "<p>Kept</p>",
        },
      },
      [`GET ${B}/cards/104`]: {
        status: 200,
        body: {
          ...tile(104, "Parked", { list_id: 99, cover_color: "teal" }),
          description: "<p>Kept</p>",
        },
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
      expect(within(dialog).queryByRole("button", { name: "Card menu" })).toBeNull();
      expect(within(dialog).queryByRole("button", { name: "Cover" })).toBeNull();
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

describe("card menu, dates and cover", () => {
  const local = (at: string) => new Date(at).toISOString();
  const menu = async () => {
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole("button", { name: "Card menu" }));
    return { dialog, panel: await screen.findByRole("dialog", { name: "Card menu" }) };
  };
  const datesFromMenu = async () => {
    const { dialog, panel } = await menu();
    fireEvent.click(within(panel).getByRole("button", { name: "Dates" }));
    return { dialog, panel: await screen.findByRole("dialog", { name: "Dates" }) };
  };
  const coverFromMenu = async () => {
    const { dialog, panel } = await menu();
    fireEvent.click(within(panel).getByRole("button", { name: "Cover" }));
    return { dialog, panel: await screen.findByRole("dialog", { name: "Cover" }) };
  };
  const coverOf = (el: HTMLElement) =>
    el.querySelector("[data-cover]")?.getAttribute("data-cover") ?? undefined;
  const changed = (body: unknown) => ({
    status: 200,
    body: detail(body as Record<string, unknown>),
  });

  it("the card menu offers dates and a cover to a member", async () => {
    signedIn();
    show();

    const { panel } = await menu();
    expect(within(panel).getByText("Add to card")).toBeVisible();
    expect(within(panel).getByRole("button", { name: "Dates" })).toBeVisible();
    expect(within(panel).getByRole("button", { name: "Cover" })).toBeVisible();
  });

  it("a member sets a due date and time and the card shows it", async () => {
    const calls = signedIn({ [`PATCH ${C}`]: changed });
    show();

    const { dialog, panel } = await datesFromMenu();
    fireEvent.change(within(panel).getByLabelText("Due date"), {
      target: { value: "2026-12-05" },
    });
    fireEvent.change(within(panel).getByLabelText("Due time"), { target: { value: "15:30" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(writes(calls).map((c) => c.body)).toEqual([{ due_at: local("2026-12-05T15:30:00") }]),
    );
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Dates" })).toBeNull());
    const dates = within(dialog).getByRole("group", { name: "Dates" });
    expect(within(dates).getByRole("button", { name: /Dec 5, 3:30 PM/ })).toBeVisible();
  });

  it("the dates popup asks only for a due date and time, never for a reminder", async () => {
    signedIn();
    show();

    const { panel } = await datesFromMenu();
    expect(within(panel).getByLabelText("Due date")).toHaveValue("");
    expect(within(panel).getByLabelText("Due time")).toHaveValue("12:00");
    expect(within(panel).getByRole("button", { name: "Save" })).toBeDisabled();
    expect(within(panel).queryByText(/remind/i)).toBeNull();
    expect(within(panel).queryByRole("combobox")).toBeNull();
  });

  it("the date button opens the popup with the saved due date", async () => {
    signedIn({
      [`GET ${C}`]: { status: 200, body: detail({ due_at: local("2026-12-05T08:05:00") }) },
    });
    show();

    const dialog = await open();
    const dates = within(dialog).getByRole("group", { name: "Dates" });
    fireEvent.click(within(dates).getByRole("button", { name: /Dec 5, 8:05 AM/ }));
    const panel = await screen.findByRole("dialog", { name: "Dates" });
    expect(within(panel).getByLabelText("Due date")).toHaveValue("2026-12-05");
    expect(within(panel).getByLabelText("Due time")).toHaveValue("08:05");
  });

  it("remove takes the due date off and leaves done as it was", async () => {
    const done = "2026-12-01T09:00:00.000Z";
    const calls = signedIn({
      [`GET ${C}`]: {
        status: 200,
        body: detail({ due_at: local("2026-12-05T08:05:00"), done_at: done }),
      },
      [`PATCH ${C}`]: { status: 200, body: detail({ due_at: null, done_at: done }) },
    });
    show();

    const { dialog, panel } = await datesFromMenu();
    fireEvent.click(within(panel).getByRole("button", { name: "Remove" }));

    await waitFor(() => expect(writes(calls).map((c) => c.body)).toEqual([{ due_at: null }]));
    await waitFor(() => expect(within(dialog).queryByRole("group", { name: "Dates" })).toBeNull());
    expect(within(dialog).getByRole("checkbox", { name: "Mark complete" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("a due date in the past says overdue, and complete once the card is done", async () => {
    const past = local("2020-01-10T09:00:00");
    signedIn({
      [`GET ${C}`]: { status: 200, body: detail({ due_at: past }) },
      [`PATCH ${C}`]: {
        status: 200,
        body: detail({ due_at: past, done_at: "2026-12-02T09:00:00.000Z" }),
      },
    });
    show();

    const dialog = await open();
    const dates = within(dialog).getByRole("group", { name: "Dates" });
    expect(within(dates).getByText("Overdue")).toBeVisible();
    fireEvent.click(within(dates).getByRole("checkbox", { name: "Mark complete" }));
    expect(await within(dates).findByText("Complete")).toBeVisible();
    expect(within(dates).queryByText("Overdue")).toBeNull();
  });

  it("a refused due date says why and keeps the popup open", async () => {
    signedIn({ [`PATCH ${C}`]: { status: 409, body: apiError("BOARD_CLOSED") } });
    show();

    const { dialog, panel } = await datesFromMenu();
    fireEvent.change(within(panel).getByLabelText("Due date"), {
      target: { value: "2026-12-05" },
    });
    fireEvent.click(within(panel).getByRole("button", { name: "Save" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "This board is closed. Reopen it to make changes.",
    );
    expect(screen.getByRole("dialog", { name: "Dates" })).toBeVisible();
  });

  it("a due date outside the years the server keeps says which years it keeps", async () => {
    signedIn({
      [`PATCH ${C}`]: {
        status: 422,
        body: {
          error: {
            code: "VALIDATION_ERROR",
            message: "due_at: between 1970 and 9998",
            details: [{ field: "due_at", message: "between 1970 and 9998" }],
          },
        },
      },
    });
    show();

    const { dialog, panel } = await datesFromMenu();
    const date = within(panel).getByLabelText("Due date");
    expect(date).toHaveAttribute("min", "1970-01-01");
    expect(date).toHaveAttribute("max", "9998-12-31");
    fireEvent.change(date, { target: { value: "1970-01-01" } });
    fireEvent.change(within(panel).getByLabelText("Due time"), { target: { value: "00:00" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Save" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Pick a due date between 1970 and 9998.",
    );
  });

  it("a member picks a cover colour and removes it, and the tile follows", async () => {
    const calls = signedIn({ [`PATCH ${C}`]: changed });
    show();

    const { dialog, panel } = await coverFromMenu();
    fireEvent.click(within(panel).getByRole("button", { name: "Teal" }));

    await waitFor(() =>
      expect(within(panel).getByRole("button", { name: "Teal" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
    expect(coverOf(dialog)).toBe("teal");
    const todo = screen.getByRole("region", { name: "To do" });
    expect(coverOf(within(todo).getByRole("article", { name: "Write the brief" }))).toBe("teal");

    fireEvent.click(within(panel).getByRole("button", { name: "Remove cover" }));
    await waitFor(() => expect(coverOf(dialog)).toBeUndefined());
    expect(writes(calls).map((c) => c.body)).toEqual([
      { cover_color: "teal" },
      { cover_color: null },
    ]);
  });

  it("the cover button on the cover opens the cover popup", async () => {
    signedIn({ [`GET ${C}`]: { status: 200, body: detail({ cover_color: "amber" }) } });
    show();

    const dialog = await open();
    expect(coverOf(dialog)).toBe("amber");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cover" }));
    const panel = await screen.findByRole("dialog", { name: "Cover" });
    expect(within(panel).getByRole("button", { name: "Amber" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("taking the cover off from its own button keeps the cover popup open", async () => {
    signedIn({
      [`GET ${C}`]: { status: 200, body: detail({ cover_color: "amber" }) },
      [`PATCH ${C}`]: changed,
    });
    show();

    const dialog = await open();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cover" }));
    const panel = await screen.findByRole("dialog", { name: "Cover" });
    fireEvent.click(within(panel).getByRole("button", { name: "Remove cover" }));

    await waitFor(() => expect(coverOf(dialog)).toBeUndefined());
    const still = screen.getByRole("dialog", { name: "Cover" });
    expect(within(still).getByRole("button", { name: "Amber" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("escape closes the open popup and leaves the card open", async () => {
    signedIn();
    show();

    // Focus outside any field: on the colour the popup focuses, then on a menu item.
    await coverFromMenu();
    expect(document.activeElement).toHaveAccessibleName("Indigo");
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Cover" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Write the brief" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Card menu" }));
    const menuPanel = await screen.findByRole("dialog", { name: "Card menu" });
    within(menuPanel).getByRole("button", { name: "Cover" }).focus();
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Card menu" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Write the brief" })).toBeVisible();

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Write the brief" })).toBeNull();
  });

  it("an observer sees the dates and the cover but no card menu and nothing to change", async () => {
    signedIn(
      {
        [`GET ${C}`]: {
          status: 200,
          body: detail({ due_at: local("2026-12-05T08:05:00"), cover_color: "teal" }),
        },
      },
      "observer",
    );
    show();

    const dialog = await open();
    expect(within(dialog).queryByRole("button", { name: "Card menu" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Cover" })).toBeNull();
    expect(coverOf(dialog)).toBe("teal");
    const dates = within(dialog).getByRole("group", { name: "Dates" });
    expect(within(dates).getByRole("button", { name: /Dec 5, 8:05 AM/ })).toBeDisabled();
    expect(within(dates).getByRole("checkbox", { name: "Mark complete" })).toBeDisabled();
  });
});
