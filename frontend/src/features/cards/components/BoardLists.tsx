import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { ApiError } from "@/shared/api";
import { errorText, t } from "@/shared/i18n";
import { Icon } from "@/shared/ui/Icon";
import { Toast } from "@/shared/ui/Toast";
import {
  archiveList,
  boardLists,
  createCard,
  createList,
  moveCard,
  moveList,
  renameList,
  type BoardRef,
  type List,
} from "../api";
import { firstPast, placeCard, placeList, spotOfCard, type Drag, type Spot } from "../drag";
import { Composer } from "./Composer";
import { ListColumn } from "./ListColumn";

// One box open at a time, as in the prototype: a list's card box or the new list box.
type Open = { kind: "card"; listId: number } | { kind: "list" } | null;

/** The lists of a board side by side (prototype .lists), with Add another
 * list at the end. New lists and cards go last, where the server puts them;
 * an archived list can be taken back from the note that says so. Cards and
 * lists are dragged into place; a dashed slot shows where they would land. */
export function BoardLists({
  slug,
  board,
  lists: loaded,
  editable,
}: {
  slug: string;
  board: BoardRef;
  lists: List[];
  editable: boolean;
}) {
  const [lists, setLists] = useState(loaded);
  const [open, setOpen] = useState<Open>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [archived, setArchived] = useState<{ note: number; listId: number } | null>(null);
  const notes = useRef(0);
  // The drag is read by every dragover, before React has drawn anything.
  const drag = useRef<Drag | null>(null);
  const [lifted, setLifted] = useState<Drag | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  // A drop may follow its dragover before React draws, so it reads this one.
  const landing = useRef<Spot | null>(null);
  // One move at a time, so a refused one can be put back without undoing another.
  const [saving, setSaving] = useState(false);

  const say = (error: unknown) =>
    setProblem(errorText(error instanceof ApiError ? error.code : "UNKNOWN"));
  async function attempt(action: () => Promise<void>): Promise<boolean> {
    setProblem(null);
    try {
      await action();
      return true;
    } catch (error) {
      say(error);
      return false;
    }
  }
  const change = (listId: number, edit: (list: List) => List) =>
    setLists((all) => all.map((l) => (l.id === listId ? edit(l) : l)));

  const addList = (name: string) =>
    attempt(async () => {
      const made = await createList(slug, board, name);
      setLists((all) => [...all, made]);
    });
  const addCard = (listId: number, title: string) =>
    attempt(async () => {
      const made = await createCard(slug, board, listId, title);
      change(listId, (l) => ({ ...l, cards: [...l.cards, made] }));
    });
  const rename = (listId: number, name: string) =>
    void attempt(async () => {
      const renamed = await renameList(slug, board, listId, name);
      change(listId, (l) => ({ ...l, name: renamed.name }));
    });

  const archive = (listId: number) =>
    void attempt(async () => {
      await archiveList(slug, board, listId, true);
      setLists((all) => all.filter((l) => l.id !== listId));
      setOpen((now) => (now?.kind === "card" && now.listId === listId ? null : now));
      notes.current += 1;
      setArchived({ note: notes.current, listId });
    });
  // The note stays until the list is back, so a refused restore can be tried again.
  const undo = (listId: number) =>
    void attempt(async () => {
      const back = await archiveList(slug, board, listId, false);
      setLists((all) => inRankOrder([...all.filter((l) => l.id !== listId), back]));
      setArchived(null);
    });

  async function dropCard(cardId: number, to: Extract<Spot, { kind: "card" }>) {
    const card = lists.flatMap((l) => l.cards).find((c) => c.id === cardId);
    const placed = placeCard(lists, cardId, to.listId, to.before);
    if (!card || !placed) return;
    const back = spotOfCard(lists, card);
    setLists(placed.lists);
    setProblem(null);
    setSaving(true);
    try {
      const moved = await moveCard(slug, board, cardId, to.listId, placed.after);
      change(to.listId, (l) => ({
        ...l,
        cards: l.cards.map((c) => (c.id === cardId ? moved : c)),
      }));
    } catch (error) {
      say(error);
      setLists((all) => placeCard(all, cardId, back.listId, back.before)?.lists ?? all);
    } finally {
      setSaving(false);
    }
  }

  async function dropList(listId: number, before: number | null) {
    const placed = placeList(lists, listId, before);
    if (!placed) return;
    const backBefore = lists[lists.findIndex((l) => l.id === listId) + 1]?.id ?? null;
    setLists(placed.lists);
    setProblem(null);
    setSaving(true);
    try {
      const moved = await moveList(slug, board, listId, placed.after);
      if (fits(placed.lists, listId, moved.rank)) {
        change(listId, (l) => ({ ...l, rank: moved.rank }));
      } else {
        // The server spread every rank again; Undo on an archived list sorts by them.
        void attempt(async () => setLists(await boardLists(slug, board)));
      }
    } catch (error) {
      say(error);
      setLists((all) => placeList(all, listId, backBefore)?.lists ?? all);
    } finally {
      setSaving(false);
    }
  }

  function start(what: Drag, e: DragEvent) {
    drag.current = what;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(what.id));
    // Dimmed a moment later, so the picture under the pointer is not dimmed too.
    setTimeout(() => setLifted(drag.current), 0);
  }
  function end() {
    drag.current = null;
    landing.current = null;
    setLifted(null);
    setSpot(null);
  }
  // Entering a new element (the slot itself, say) must be accepted too, or the
  // browser stops offering the drop until the pointer moves on.
  function enter(e: DragEvent<HTMLDivElement>) {
    if (drag.current) e.preventDefault();
  }
  function over(e: DragEvent<HTMLDivElement>) {
    const what = drag.current;
    if (!what) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const next = what.kind === "card" ? cardSpot(e, what.id) : listSpot(e, what.id);
    landing.current = next;
    setSpot((now) => (sameSpot(now, next) ? now : next));
  }
  function drop(e: DragEvent<HTMLDivElement>) {
    const what = drag.current;
    if (!what) return;
    e.preventDefault();
    const to = landing.current;
    if (what.kind === "card" && to?.kind === "card") void dropCard(what.id, to);
    if (what.kind === "list" && to?.kind === "list") void dropList(what.id, to.before);
    end();
  }

  const canDrag = editable && !saving;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {problem && (
        <p role="alert" className="mx-4 mt-3 rounded-md bg-surface px-3 py-2 text-sm text-danger">
          {problem}
        </p>
      )}
      <div
        onDragEnter={editable ? enter : undefined}
        onDragOver={editable ? over : undefined}
        onDrop={editable ? drop : undefined}
        className="flex min-h-0 flex-1 items-start gap-3 overflow-x-auto overflow-y-hidden px-4 pt-3 pb-[18px]"
      >
        {lists.map((list) => (
          <ListSlot key={list.id} show={spot?.kind === "list" && spot.before === list.id}>
            <ListColumn
              list={list}
              editable={editable}
              draggable={canDrag}
              lifted={lifted}
              cardSpot={spot?.kind === "card" && spot.listId === list.id ? spot.before : undefined}
              onDragStart={(what, e) => start(what, e)}
              onDragEnd={end}
              composing={open?.kind === "card" && open.listId === list.id}
              onCompose={(on) => setOpen(on ? { kind: "card", listId: list.id } : null)}
              onRename={(name) => rename(list.id, name)}
              onAddCard={(title) => addCard(list.id, title)}
              onArchive={() => archive(list.id)}
            />
          </ListSlot>
        ))}
        {spot?.kind === "list" && spot.before === null && <ListPlaceholder />}
        {editable &&
          (open?.kind === "list" ? (
            <div className="w-[288px] shrink-0 rounded-xl bg-[var(--tz-list-bg)] p-3">
              <Composer
                label={t("lists.listTitle")}
                placeholder={t("lists.listPlaceholder")}
                submit={t("lists.addListSubmit")}
                multiline={false}
                maxLength={100}
                onAdd={addList}
                onClose={() => setOpen(null)}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setOpen({ kind: "list" })}
              className="flex w-[288px] shrink-0 items-center gap-2 rounded-xl bg-white/30 p-3 text-left font-semibold text-white hover:bg-white/40"
            >
              <Icon name="plus" />
              {t("lists.addList")}
            </button>
          ))}
      </div>
      {archived && (
        <Toast
          key={archived.note}
          message={t("lists.archived")}
          undoLabel={t("toast.undo")}
          onUndo={() => undo(archived.listId)}
          onDone={() => setArchived(null)}
        />
      )}
    </div>
  );
}

function ListSlot({ show, children }: { show: boolean; children: ReactNode }) {
  return (
    <>
      {show && <ListPlaceholder />}
      {children}
    </>
  );
}

// Where a dragged list would land (prototype .lph).
function ListPlaceholder() {
  return (
    <div
      aria-hidden="true"
      className="h-[90px] w-[288px] shrink-0 rounded-xl border-2 border-dashed border-white bg-white/18"
    />
  );
}

// A card goes before the first card whose middle is below the pointer; a
// collapsed list takes none.
function cardSpot(e: DragEvent, cardId: number): Spot | null {
  const section = (e.target as Element).closest<HTMLElement>("[data-list]");
  if (!section || section.dataset.collapsed !== undefined) return null;
  const tiles = [...section.querySelectorAll("[data-card]")].filter(
    (el) => el.getAttribute("data-card") !== String(cardId),
  );
  const past = firstPast(tiles, e.clientY, "y");
  return {
    kind: "card",
    listId: Number(section.dataset.list),
    before: past ? Number(past.getAttribute("data-card")) : null,
  };
}

// A list goes before the first list whose middle is right of the pointer.
function listSpot(e: DragEvent<HTMLElement>, listId: number): Spot {
  const sections = [...e.currentTarget.querySelectorAll("[data-list]")].filter(
    (el) => el.getAttribute("data-list") !== String(listId),
  );
  const past = firstPast(sections, e.clientX, "x");
  return { kind: "list", before: past ? Number(past.getAttribute("data-list")) : null };
}

// A rank fits when it sorts between the ranks of its new neighbours.
function fits(lists: List[], listId: number, rank: string): boolean {
  const i = lists.findIndex((l) => l.id === listId);
  const prev = lists[i - 1];
  const next = lists[i + 1];
  return (!prev || prev.rank < rank) && (!next || rank < next.rank);
}

function sameSpot(a: Spot | null, b: Spot | null): boolean {
  if (a === null || b === null) return a === b;
  if (a.kind === "card" && b.kind === "card") return a.listId === b.listId && a.before === b.before;
  return a.kind === b.kind && a.before === b.before;
}

// Ranks sort as plain text, the way the server orders the lists.
function inRankOrder(lists: List[]): List[] {
  return lists.sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0));
}
