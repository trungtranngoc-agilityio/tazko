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
  writes,
  type Routes,
} from "@/test/boardPage";

const HOUR = 60 * 60 * 1000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const comment = (
  id: number,
  body: string,
  author: { id: number; name: string } | null,
  over: Record<string, unknown> = {},
) => ({
  id,
  card_id: 101,
  author,
  body,
  created_at: ago(3 * HOUR),
  edited_at: null,
  ...over,
});
const ANA = { id: 1, name: "Ana Tran" };
const BAO = { id: 2, name: "Bao Le" };
// Newest first: Ana's own comment, Bao's, and one whose author is gone.
const MINE = comment(61, "Draft is ready.\nSee the second page.", ANA, {
  created_at: ago(5 * 60 * 1000),
  edited_at: ago(60 * 1000),
});
const BAOS = comment(60, "Remember the skip link.", BAO);
const GONE = comment(59, "Old note.", null, { created_at: ago(50 * HOUR) });

const board = (routes: Routes = {}, role = "member") =>
  signedIn(
    {
      [`GET ${B}/lists`]: {
        status: 200,
        body: [
          {
            ...LISTS[0],
            cards: [
              tile(101, "Write the brief", { comments: 3 }),
              tile(102, "Pick a date"),
              tile(103, "Book a room", { comments: 1 }),
            ],
          },
        ],
      },
      [`GET ${C}`]: { status: 200, body: detail({ comments: 3 }) },
      [`GET ${C}/comments`]: { status: 200, body: { items: [MINE, BAOS, GONE], next: null } },
      ...routes,
    },
    role,
  );

const tileOf = (title: string) =>
  screen
    .getByRole("region", { name: "To do" })
    .querySelector<HTMLElement>(`article[aria-label="${title}"]`) as HTMLElement;
const column = () => screen.getByRole("complementary", { name: "Comments and activity" });
const listed = () =>
  within(column())
    .getAllByRole("article")
    .map((a) => a.getAttribute("aria-label"));
const commentBy = (name: string) =>
  within(column()).getByRole("article", { name: `Comment by ${name}` });
const box = () => within(column()).getByRole("textbox", { name: "Comment" });

afterEach(() => vi.unstubAllGlobals());

describe("comments on the tiles", () => {
  it("the tiles count the comments, and a card without any shows none", async () => {
    board();
    show();

    await screen.findByRole("button", { name: "Write the brief" });
    const count = within(tileOf("Write the brief")).getByTitle("Comments");
    expect(count).toHaveTextContent("3");
    expect(count).toHaveTextContent("3 comments");
    expect(within(tileOf("Pick a date")).queryByTitle("Comments")).toBeNull();
    expect(within(tileOf("Book a room")).getByTitle("Comments")).toHaveTextContent("1 comment");
    expect(within(tileOf("Book a room")).getByTitle("Comments")).not.toHaveTextContent(
      "1 comments",
    );
  });
});

describe("comments in the card dialog", () => {
  it("the card shows its comments newest first with their authors and times", async () => {
    board();
    show();

    await open();
    await within(column()).findByText("Remember the skip link.");
    expect(listed()).toEqual([
      "Comment by Ana Tran",
      "Comment by Bao Le",
      "Comment by Former member",
    ]);
    const mine = commentBy("Ana Tran");
    expect(mine).toHaveTextContent("5 min ago (edited)");
    // Line breaks are kept, the text shown as written.
    expect(within(mine).getByText(/Draft is ready\.\s+See the second page\./)).toHaveClass(
      "whitespace-pre-wrap",
    );
    expect(commentBy("Bao Le")).toHaveTextContent("3 h ago");
    expect(commentBy("Former member")).toHaveTextContent("2 d ago");
  });

  it("a member writes a comment, which goes on top, and the tile follows", async () => {
    const calls = board({
      [`POST ${C}/comments`]: (body) => ({
        status: 201,
        body: comment(62, (body as { body: string }).body, ANA, { created_at: ago(0) }),
      }),
    });
    show();

    await open();
    await within(column()).findByText("Remember the skip link.");
    const save = within(column()).getByRole("button", { name: "Save comment" });
    expect(save).toBeDisabled();
    fireEvent.change(box(), { target: { value: "   " } });
    expect(save).toBeDisabled();
    fireEvent.change(box(), { target: { value: "  Looks good  " } });
    fireEvent.click(save);

    await within(column()).findByText("Looks good");
    expect(listed()[0]).toBe("Comment by Ana Tran");
    expect(within(column()).getAllByRole("article")[0]).toHaveTextContent("Just now");
    expect(box()).toHaveValue("");
    expect(writes(calls).map((c) => [c.method, c.path, c.body])).toEqual([
      ["POST", `${C}/comments`, { body: "Looks good" }],
    ]);
    expect(within(tileOf("Write the brief")).getByTitle("Comments")).toHaveTextContent("4");
  });

  it("the comment box only reads while a comment is saved, so nothing typed is lost", async () => {
    board({ [`POST ${C}/comments`]: "hang" });
    show();

    await open();
    await within(column()).findByText("Remember the skip link.");
    expect(box()).not.toHaveAttribute("readonly");
    fireEvent.change(box(), { target: { value: "On its way" } });
    fireEvent.keyDown(box(), { key: "Enter", ctrlKey: true });

    await waitFor(() => expect(box()).toHaveAttribute("readonly"));
    expect(box()).toHaveValue("On its way");
  });

  it("ctrl+enter saves the comment", async () => {
    const calls = board({
      [`POST ${C}/comments`]: { status: 201, body: comment(62, "Quick one", ANA) },
    });
    show();

    await open();
    await within(column()).findByText("Remember the skip link.");
    fireEvent.change(box(), { target: { value: "Quick one" } });
    fireEvent.keyDown(box(), { key: "Enter", ctrlKey: true });

    await within(column()).findByText("Quick one");
    expect(writes(calls)).toHaveLength(1);
  });

  it("the author edits their comment in the box, and cancel leaves it as it was", async () => {
    const calls = board({
      [`PATCH ${B}/comments/61`]: (body) => ({
        status: 200,
        body: { ...MINE, body: (body as { body: string }).body, edited_at: ago(0) },
      }),
    });
    show();

    await open();
    await within(column()).findByText("Remember the skip link.");
    expect(within(commentBy("Bao Le")).queryByRole("button", { name: "Edit" })).toBeNull();
    expect(within(commentBy("Former member")).queryByRole("button", { name: "Delete" })).toBeNull();

    fireEvent.click(within(commentBy("Ana Tran")).getByRole("button", { name: "Edit" }));
    expect(box()).toHaveValue("Draft is ready.\nSee the second page.");
    expect(box()).toHaveFocus();
    fireEvent.click(within(column()).getByRole("button", { name: "Cancel" }));
    expect(box()).toHaveValue("");
    expect(writes(calls)).toEqual([]);

    fireEvent.click(within(commentBy("Ana Tran")).getByRole("button", { name: "Edit" }));
    fireEvent.change(box(), { target: { value: "Draft is final." } });
    fireEvent.click(within(column()).getByRole("button", { name: "Save comment" }));

    await within(column()).findByText("Draft is final.");
    expect(listed()[0]).toBe("Comment by Ana Tran");
    expect(box()).toHaveValue("");
    expect(writes(calls).map((c) => [c.method, c.path, c.body])).toEqual([
      ["PATCH", `${B}/comments/61`, { body: "Draft is final." }],
    ]);
  });

  it("the author deletes their comment, and the tile follows", async () => {
    const calls = board({ [`DELETE ${B}/comments/61`]: { status: 204 } });
    show();

    await open();
    await within(column()).findByText("Remember the skip link.");
    fireEvent.click(within(commentBy("Ana Tran")).getByRole("button", { name: "Delete" }));

    await waitFor(() =>
      expect(listed()).toEqual(["Comment by Bao Le", "Comment by Former member"]),
    );
    expect(writes(calls).map((c) => [c.method, c.path])).toEqual([["DELETE", `${B}/comments/61`]]);
    expect(within(tileOf("Write the brief")).getByTitle("Comments")).toHaveTextContent("2");
  });

  it("a refused comment says why and keeps what was typed", async () => {
    board({ [`POST ${C}/comments`]: { status: 409, body: apiError("CARD_ARCHIVED") } });
    show();

    const dialog = await open();
    await within(column()).findByText("Remember the skip link.");
    fireEvent.change(box(), { target: { value: "Too late" } });
    fireEvent.click(within(column()).getByRole("button", { name: "Save comment" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "This card is archived. Restore it first.",
    );
    expect(box()).toHaveValue("Too late");
    expect(listed()).toHaveLength(3);
  });

  it("a typed comment keeps the card open on escape and a press beside it", async () => {
    board();
    show();

    const dialog = await open();
    await within(column()).findByText("Remember the skip link.");
    fireEvent.change(box(), { target: { value: "Half a thought" } });
    fireEvent.keyDown(document.body, { key: "Escape" });
    fireEvent.click(dialog.parentElement as HTMLElement);
    expect(screen.getByRole("dialog", { name: "Write the brief" })).toBeInTheDocument();
    expect(box()).toHaveValue("Half a thought");
  });

  it("older comments are read a page at a time", async () => {
    const calls = board({
      [`GET ${C}/comments`]: (_body, query) =>
        query.get("before") === "60"
          ? { status: 200, body: { items: [GONE], next: null } }
          : { status: 200, body: { items: [MINE, BAOS], next: 60 } },
    });
    show();

    await open();
    await within(column()).findByText("Remember the skip link.");
    fireEvent.click(within(column()).getByRole("button", { name: "Show older comments" }));

    await within(column()).findByText("Old note.");
    expect(listed()).toEqual([
      "Comment by Ana Tran",
      "Comment by Bao Le",
      "Comment by Former member",
    ]);
    expect(within(column()).queryByRole("button", { name: "Show older comments" })).toBeNull();
    const reads = calls.filter((c) => c.path === `${C}/comments`);
    expect(reads.map((c) => c.query.get("before"))).toEqual([null, "60"]);
  });

  it("comments that cannot be read say so, and try again", async () => {
    let fail = true;
    board({
      [`GET ${C}/comments`]: () =>
        fail
          ? { status: 500, body: apiError("INTERNAL") }
          : { status: 200, body: { items: [BAOS], next: null } },
    });
    show();

    await open();
    expect(await within(column()).findByText("The comments could not load.")).toBeVisible();
    fail = false;
    fireEvent.click(within(column()).getByRole("button", { name: "Try again" }));
    expect(await within(column()).findByText("Remember the skip link.")).toBeVisible();
  });

  it("an observer reads the comments, even their own, with nothing to change", async () => {
    board({}, "observer");
    show();

    await open();
    await within(column()).findByText("Remember the skip link.");
    expect(within(column()).queryByRole("textbox", { name: "Comment" })).toBeNull();
    expect(within(commentBy("Ana Tran")).queryByRole("button", { name: "Edit" })).toBeNull();
    expect(within(commentBy("Ana Tran")).queryByRole("button", { name: "Delete" })).toBeNull();
  });
});
