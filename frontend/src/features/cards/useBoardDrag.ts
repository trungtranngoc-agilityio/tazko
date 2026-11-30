import { useRef, useState, type DragEvent, type Dispatch, type SetStateAction } from "react";
import { boardLists, moveCard, moveList, type BoardRef, type List } from "./api";
import { firstPast, placeCard, placeList, spotOfCard, type Drag, type Spot } from "./drag";

/** Dragging cards and lists on a board. The screen moves at once and the
 * server is told; a refused move is put back. One move at a time, so putting
 * one back never undoes another. */
export function useBoardDrag({
  slug,
  board,
  lists,
  setLists,
  onProblem,
}: {
  slug: string;
  board: BoardRef;
  lists: List[];
  setLists: Dispatch<SetStateAction<List[]>>;
  /** Called with null when a move starts and with the error when it fails. */
  onProblem: (error: unknown) => void;
}) {
  // The drag is read by every dragover, before React has drawn anything.
  const drag = useRef<Drag | null>(null);
  // A drop may follow its dragover before React draws, so it reads this one.
  const landing = useRef<Spot | null>(null);
  const [lifted, setLifted] = useState<Drag | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(move: () => Promise<void>, putBack: () => void) {
    onProblem(null);
    setSaving(true);
    try {
      await move();
    } catch (error) {
      onProblem(error);
      putBack();
    } finally {
      setSaving(false);
    }
  }

  function dropCard(cardId: number, to: Extract<Spot, { kind: "card" }>) {
    const card = lists.flatMap((l) => l.cards).find((c) => c.id === cardId);
    const placed = placeCard(lists, cardId, to.listId, to.before);
    if (!card || !placed) return;
    const back = spotOfCard(lists, card);
    setLists(placed.lists);
    void save(
      async () => {
        const moved = await moveCard(slug, board, cardId, to.listId, placed.after);
        setLists((all) =>
          all.map((l) => ({ ...l, cards: l.cards.map((c) => (c.id === cardId ? moved : c)) })),
        );
      },
      () => setLists((all) => placeCard(all, cardId, back.listId, back.before)?.lists ?? all),
    );
  }

  function dropList(listId: number, before: number | null) {
    const placed = placeList(lists, listId, before);
    if (!placed) return;
    const backBefore = lists[lists.findIndex((l) => l.id === listId) + 1]?.id ?? null;
    setLists(placed.lists);
    let moved = false;
    void save(
      async () => {
        await moveList(slug, board, listId, placed.after);
        moved = true;
        // A move may spread every rank again, and Undo on an archived list
        // places it by rank, so the board is read back before the next drag.
        setLists(await boardLists(slug, board));
      },
      // Only a refused move is put back; a failed reload leaves the new order.
      () => {
        if (!moved) setLists((all) => placeList(all, listId, backBefore)?.lists ?? all);
      },
    );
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
  function enter(e: DragEvent<HTMLElement>) {
    if (drag.current) e.preventDefault();
  }
  function over(e: DragEvent<HTMLElement>) {
    const what = drag.current;
    if (!what) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const next = what.kind === "card" ? cardSpot(e, what.id) : listSpot(e, what.id);
    landing.current = next;
    setSpot((now) => (sameSpot(now, next) ? now : next));
  }
  function drop(e: DragEvent<HTMLElement>) {
    const what = drag.current;
    if (!what) return;
    e.preventDefault();
    const to = landing.current;
    if (what.kind === "card" && to?.kind === "card") dropCard(what.id, to);
    if (what.kind === "list" && to?.kind === "list") dropList(what.id, to.before);
    end();
  }

  return {
    spot,
    lifted,
    saving,
    start,
    end,
    /** Handlers for the element that holds every list. */
    row: { onDragEnter: enter, onDragOver: over, onDrop: drop },
  };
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

function sameSpot(a: Spot | null, b: Spot | null): boolean {
  if (a === null || b === null) return a === b;
  if (a.kind === "card" && b.kind === "card") return a.listId === b.listId && a.before === b.before;
  return a.kind === b.kind && a.before === b.before;
}
