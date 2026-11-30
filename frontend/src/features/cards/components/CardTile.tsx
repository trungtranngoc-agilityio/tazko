import type { DragEvent } from "react";
import type { Card } from "../api";

/** A card on its list (prototype .cd): the title for now; cover, labels,
 * people and dates join it with the card dialog. `draggable` is left out
 * where nobody may move cards, and false while another move is saved. */
export function CardTile({
  card,
  draggable,
  lifted,
  onDragStart,
  onDragEnd,
}: {
  card: Card;
  draggable: boolean | undefined;
  lifted: boolean;
  onDragStart: (e: DragEvent) => void;
  onDragEnd: () => void;
}) {
  return (
    <article
      aria-label={card.title}
      data-card={card.id}
      draggable={draggable}
      onDragStart={draggable ? onDragStart : undefined}
      onDragEnd={draggable !== undefined ? onDragEnd : undefined}
      className={`shrink-0 rounded-[9px] border border-transparent bg-surface px-2.5 py-2 text-[0.9rem] leading-snug [overflow-wrap:anywhere] shadow-[var(--tz-list-shadow)] ${draggable ? "cursor-grab" : ""} ${lifted ? "opacity-40" : ""}`}
    >
      {card.title}
    </article>
  );
}
