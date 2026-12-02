import type { DragEvent } from "react";
import { inPalette } from "@/shared/lib/palette";
import { t } from "@/shared/i18n";
import type { Card, Label } from "../api";
import { LabelChips } from "./Labels";

/** A card on its list (prototype .cd): its cover colour, labels and title;
 * people and dates join it later. The tile opens the card dialog.
 * `draggable` is left out where nobody may move cards, and false while
 * another move is saved. */
export function CardTile({
  card,
  labels,
  draggable,
  lifted,
  onDragStart,
  onDragEnd,
  onOpen,
}: {
  card: Card;
  labels: Label[];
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
      {/* Outside the button, so a screen reader hears them; a press opens the card too. */}
      {card.label_ids.length > 0 && (
        <div onClick={onOpen} className="cursor-pointer px-2.5 pt-2 [&:empty]:hidden">
          <LabelChips
            labels={labels}
            worn={card.label_ids}
            size="tile"
            ariaLabel={t("card.labels")}
          />
        </div>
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
