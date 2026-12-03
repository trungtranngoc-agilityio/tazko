import { useState } from "react";
import { useAsync, type Async } from "@/shared/lib/useAsync";
import {
  addItem,
  cardChecklists,
  createChecklist,
  deleteChecklist,
  deleteItem,
  moveChecklist,
  renameChecklist,
  updateItem,
  type BoardRef,
  type CardDetail,
  type Checklist,
  type ChecklistItem,
} from "./api";

/** What the checklists of an open card show and change. */
export interface ChecklistActions {
  loaded: Async<Checklist[]>;
  reload: () => void;
  /** The checklist whose new item box is open. */
  adding: number | null;
  setAdding: (checklistId: number | null) => void;
  add: (title: string) => Promise<boolean>;
  rename: (checklistId: number, title: string) => void;
  move: (checklistId: number, by: -1 | 1) => void;
  remove: (checklistId: number) => void;
  addItem: (checklistId: number, text: string) => Promise<boolean>;
  editItem: (item: ChecklistItem, text: string) => void;
  tick: (item: ChecklistItem) => void;
  deleteItem: (item: ChecklistItem) => void;
}

/** The tile's counts of a card with these checklists. */
function counted(lists: Checklist[]) {
  const items = lists.flatMap((k) => k.items);
  return {
    checklist_items: items.length,
    checklist_done: items.filter((i) => i.done_at !== null).length,
  };
}

const withItems = (
  lists: Checklist[],
  checklistId: number,
  change: (items: ChecklistItem[]) => ChecklistItem[],
) => lists.map((k) => (k.id === checklistId ? { ...k, items: change(k.items) } : k));

/**
 * The checklists of the card open in the dialog: read once with the card, and
 * each change saved first and shown after the server takes it, as labels are.
 * `attempt` runs one change at a time and says why one is refused; `show`
 * gives the card its new counts, which its tile shows.
 */
export function useChecklists({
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
}): ChecklistActions {
  const [read, reload] = useAsync(
    () => cardChecklists(slug, board, card.id),
    `${board.id}:${card.id}`,
  );
  // Changes made in the dialog, over what was read.
  const [edited, setEdited] = useState<Checklist[] | null>(null);
  const [adding, setAdding] = useState<number | null>(null);
  const loaded: Async<Checklist[]> = edited !== null ? { kind: "ready", value: edited } : read;
  const lists = loaded.kind === "ready" ? loaded.value : [];

  const change = (next: Checklist[]) => {
    setEdited(next);
    const counts = counted(next);
    if (
      counts.checklist_items !== card.checklist_items ||
      counts.checklist_done !== card.checklist_done
    ) {
      show({ ...card, ...counts });
    }
  };
  const run = (action: () => Promise<void>) => void attempt(action);

  return {
    loaded,
    reload,
    adding,
    setAdding,
    // Only once the checklists are read, so the new one joins them.
    add: (title) =>
      loaded.kind !== "ready"
        ? Promise.resolve(false)
        : attempt(async () => {
            const made = await createChecklist(slug, board, card.id, title);
            change([...lists, made]);
            setAdding(made.id);
          }),
    rename: (checklistId, title) =>
      run(async () => {
        const renamed = await renameChecklist(slug, board, checklistId, title);
        change(lists.map((k) => (k.id === checklistId ? { ...k, title: renamed.title } : k)));
      }),
    // Up goes after the one two places above, or first; down after the next one.
    move: (checklistId, by) => {
      const at = lists.findIndex((k) => k.id === checklistId);
      const moving = lists[at];
      const passed = lists[at + by];
      if (!moving || !passed) return;
      const after = by < 0 ? (lists[at - 2]?.id ?? null) : passed.id;
      run(async () => {
        await moveChecklist(slug, board, checklistId, after);
        const next = lists.filter((k) => k.id !== checklistId);
        next.splice(at + by, 0, moving);
        change(next);
      });
    },
    remove: (checklistId) =>
      run(async () => {
        await deleteChecklist(slug, board, checklistId);
        change(lists.filter((k) => k.id !== checklistId));
      }),
    addItem: (checklistId, text) =>
      attempt(async () => {
        const made = await addItem(slug, board, checklistId, text);
        change(withItems(lists, checklistId, (items) => [...items, made]));
      }),
    editItem: (item, text) =>
      run(async () => {
        const changed = await updateItem(slug, board, item.id, { text });
        change(withItems(lists, item.checklist_id, (all) => swap(all, changed)));
      }),
    tick: (item) =>
      run(async () => {
        const changed = await updateItem(slug, board, item.id, { done: item.done_at === null });
        change(withItems(lists, item.checklist_id, (all) => swap(all, changed)));
      }),
    deleteItem: (item) =>
      run(async () => {
        await deleteItem(slug, board, item.id);
        change(withItems(lists, item.checklist_id, (all) => all.filter((i) => i.id !== item.id)));
      }),
  };
}

const swap = (items: ChecklistItem[], changed: ChecklistItem) =>
  items.map((i) => (i.id === changed.id ? changed : i));
