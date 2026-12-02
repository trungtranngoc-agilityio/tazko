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
      {/* Not a <button>: some browsers start no drag from a button. */}
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpen();
          }
        }}
        className={`rounded-[9px] px-2.5 py-2 ${draggable ? "cursor-grab" : "cursor-pointer"}`}
      >
        {card.title}
      </div>
    </article>
  );
}
