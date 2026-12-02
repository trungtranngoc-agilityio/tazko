import type { DragEvent } from "react";
import { inPalette } from "@/shared/lib/palette";
import type { Card } from "../api";

/** A card on its list (prototype .cd): its cover colour and title; labels,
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
      {inPalette(card.cover_color) && (
        <div
          data-cover={card.cover_color}
          className={`swatch-${card.cover_color} h-[34px] rounded-t-[8px]`}
        />
      )}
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
