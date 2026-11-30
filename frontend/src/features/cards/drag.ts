import type { Card, List } from "./api";

/** What is being dragged. */
export type Drag = { kind: "card"; id: number } | { kind: "list"; id: number };

/** Where it would land: before the card or list `before`, or last when null. */
export type Spot =
  { kind: "card"; listId: number; before: number | null } | { kind: "list"; before: number | null };

/** A new order and the row the moved one now follows, as the API asks for it. */
export type Placed = { lists: List[]; after: number | null };

/** The card moved before `before` in the list `listId` (last when null), or
 * null when it would land where it already is. */
export function placeCard(
  lists: List[],
  cardId: number,
  listId: number,
  before: number | null,
): Placed | null {
  const from = lists.find((l) => l.cards.some((c) => c.id === cardId));
  const card = from?.cards.find((c) => c.id === cardId);
  const to = lists.find((l) => l.id === listId);
  if (!from || !card || !to) return null;
  const rest = to.cards.filter((c) => c.id !== cardId);
  const at = before === null ? rest.length : rest.findIndex((c) => c.id === before);
  if (at < 0) return null;
  if (from === to && from.cards.indexOf(card) === at) return null;
  const cards = [...rest.slice(0, at), { ...card, list_id: listId }, ...rest.slice(at)];
  return {
    lists: lists.map((l) =>
      l === to
        ? { ...l, cards }
        : l === from
          ? { ...l, cards: l.cards.filter((c) => c !== card) }
          : l,
    ),
    after: rest[at - 1]?.id ?? null,
  };
}

/** The list moved before `before` (last when null), or null when it would land
 * where it already is. */
export function placeList(lists: List[], listId: number, before: number | null): Placed | null {
  const list = lists.find((l) => l.id === listId);
  if (!list) return null;
  const rest = lists.filter((l) => l !== list);
  const at = before === null ? rest.length : rest.findIndex((l) => l.id === before);
  if (at < 0 || lists.indexOf(list) === at) return null;
  return {
    lists: [...rest.slice(0, at), list, ...rest.slice(at)],
    after: rest[at - 1]?.id ?? null,
  };
}

/** Where a card that was at `card` in `lists` sits, so a refused move can put it back. */
export function spotOfCard(lists: List[], card: Card): Extract<Spot, { kind: "card" }> {
  const list = lists.find((l) => l.id === card.list_id);
  const cards = list?.cards ?? [];
  const next = cards[cards.findIndex((c) => c.id === card.id) + 1];
  return { kind: "card", listId: card.list_id, before: next?.id ?? null };
}

/** The first element whose middle lies past the pointer on that axis: the
 * dragged row goes before it. Null means past the last one. */
export function firstPast(elements: Element[], pointer: number, axis: "x" | "y"): Element | null {
  return (
    elements.find((el) => {
      const r = el.getBoundingClientRect();
      return axis === "y" ? pointer < r.top + r.height / 2 : pointer < r.left + r.width / 2;
    }) ?? null
  );
}
