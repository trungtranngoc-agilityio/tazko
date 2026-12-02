import type { DragEvent } from "react";
import type { Card } from "../api";

/** A card on its list (prototype .cd): the title for now; cover, labels,
 * people and dates join it with the card dialog, which the title opens.
 * `draggable` is left out where nobody may move cards, and false while
 * another move is saved. */
export function CardTile({
  card,
  draggable,
  lifted,
  onDragStart,
  onDragEnd,
  onOpen,
}: {
  card: Card;
  draggable: boolean | undefined;
  lifted: boolean;
  onDragStart: (e: DragEvent) => void;
  onDragEnd: () => void;
  onOpen: () => void;
}) {
  return (
    <article
      aria-label={card.title}
      data-card={card.id}
      draggable={draggable}
      onDragStart={draggable ? onDragStart : undefined}
      onDragEnd={draggable !== undefined ? onDragEnd : undefined}
      className={`shrink-0 rounded-[9px] border border-transparent bg-surface text-[0.9rem] leading-snug [overflow-wrap:anywhere] shadow-[var(--tz-list-shadow)] hover:border-line ${lifted ? "opacity-40" : ""}`}
    >
      <button
        type="button"
        onClick={onOpen}
        className={`block w-full rounded-[9px] px-2.5 py-2 text-left ${draggable ? "cursor-grab" : ""}`}
      >
        {card.title}
      </button>
    </article>
  );
}
