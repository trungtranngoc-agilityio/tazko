import { useState } from "react";
import { useAsync, type Async } from "@/shared/lib/useAsync";
import {
  cardComments,
  deleteComment,
  editComment,
  writeComment,
  type BoardRef,
  type CardDetail,
  type Comment,
  type CommentPage,
} from "./api";

/** What the comments of an open card show and change. */
export interface CommentActions {
  loaded: Async<CommentPage>;
  reload: () => void;
  write: (body: string) => Promise<boolean>;
  edit: (comment: Comment, body: string) => Promise<boolean>;
  remove: (comment: Comment) => Promise<boolean>;
  older: () => void;
}

/**
 * The comments of the card open in the dialog, newest first: the first page
 * read with the card, older pages on request. Each change is saved first and
 * shown once the server takes it; `attempt` runs one change at a time and
 * says why one is refused, and `show` gives the card its new count for its tile.
 */
export function useComments({
  slug,
  board,
  card,
  attempt,
  show,
}: {
  slug: string;
  board: BoardRef;
  card: CardDetail;
  attempt: (action: () => Promise<void>) => Promise<boolean>;
  show: (card: CardDetail) => void;
}): CommentActions {
  const [read, reload] = useAsync(
    () => cardComments(slug, board, card.id, null),
    `${board.id}:${card.id}`,
  );
  // Changes and older pages, over the first page read.
  const [edited, setEdited] = useState<CommentPage | null>(null);
  const loaded: Async<CommentPage> = edited !== null ? { kind: "ready", value: edited } : read;
  const page = loaded.kind === "ready" ? loaded.value : null;

  // Writing and deleting wait for the read, so the list never loses what it holds.
  const change = (action: (now: CommentPage) => Promise<CommentPage>, by: number) =>
    page === null
      ? Promise.resolve(false)
      : attempt(async () => {
          setEdited(await action(page));
          if (by !== 0) show({ ...card, comments: Math.max(0, card.comments + by) });
        });

  return {
    loaded,
    reload,
    write: (body) =>
      change(async (now) => {
        const made = await writeComment(slug, board, card.id, body);
        return { ...now, items: [made, ...now.items] };
      }, 1),
    edit: (comment, body) =>
      change(async (now) => {
        const changed = await editComment(slug, board, comment.id, body);
        return { ...now, items: now.items.map((c) => (c.id === changed.id ? changed : c)) };
      }, 0),
    remove: (comment) =>
      change(async (now) => {
        await deleteComment(slug, board, comment.id);
        return { ...now, items: now.items.filter((c) => c.id !== comment.id) };
      }, -1),
    older: () =>
      void change(async (now) => {
        if (now.next === null) return now;
        const more = await cardComments(slug, board, card.id, now.next);
        const known = new Set(now.items.map((c) => c.id));
        return {
          items: [...now.items, ...more.items.filter((c) => !known.has(c.id))],
          next: more.next,
        };
      }, 0),
  };
}
