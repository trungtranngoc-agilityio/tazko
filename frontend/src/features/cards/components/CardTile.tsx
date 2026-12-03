import type { DragEvent } from "react";
import { t, type MessageKey } from "@/shared/i18n";
import { dueDay, dueState, type DueState } from "@/shared/lib/due";
import { inPalette } from "@/shared/lib/palette";
import { Icon } from "@/shared/ui/Icon";
import type { Card, Label, Person } from "../api";
import { DoneBox } from "./CardFacts";
import { LabelChips } from "./Labels";
import { MemberFaces } from "./Members";

/** A card on its list (prototype .cd): its cover colour, labels, done box,
 * title, due date, comment and checklist counts, and people. The tile opens the card dialog; `onDone` is
 * left out where nobody may change cards. `draggable` is left out where
 * nobody may move cards, and false while another move is saved. */
export function CardTile({
  card,
  labels,
  people,
  draggable,
  lifted,
  onDragStart,
  onDragEnd,
  onOpen,
  onDone,
}: {
  card: Card;
  labels: Label[];
  people: Person[];
  draggable: boolean | undefined;
  lifted: boolean;
  onDragStart: (e: DragEvent) => void;
  onDragEnd: () => void;
  onOpen: () => void;
  onDone: ((done: boolean) => void) | undefined;
}) {
  const done = card.done_at !== null;
  const hasPeople = people.some((p) => card.member_ids.includes(p.user_id));
  return (
    <article
      aria-label={card.title}
      data-card={card.id}
      draggable={draggable}
      onDragStart={draggable ? onDragStart : undefined}
      onDragEnd={draggable !== undefined ? onDragEnd : undefined}
      className={`group shrink-0 rounded-[9px] border border-transparent bg-surface text-[0.9rem] leading-snug [overflow-wrap:anywhere] shadow-[var(--tz-list-shadow)] hover:border-line ${lifted ? "opacity-40" : ""}`}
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
      <div className="flex items-start pl-2.5">
        {/* Shown while the tile is pointed at or holds focus, and on a done card. */}
        <DoneBox
          done={done}
          disabled={onDone === undefined}
          onToggle={() => onDone?.(!done)}
          label={t("card.markTileComplete", { title: card.title })}
          className={`mt-[9px] h-[18px] transition-[width,opacity,margin] ${done ? "mr-[7px] w-[18px]" : "w-0 opacity-0 group-focus-within:mr-[7px] group-focus-within:w-[18px] group-focus-within:opacity-100 group-hover:mr-[7px] group-hover:w-[18px] group-hover:opacity-100"}`}
        />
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
          className={`min-w-0 flex-1 rounded-[9px] py-2 pr-2.5 ${done ? "text-muted" : ""} ${draggable ? "cursor-grab" : "cursor-pointer"}`}
        >
          {card.title}
        </div>
      </div>
      {(card.due_at !== null || card.comments > 0 || card.checklist_items > 0 || hasPeople) && (
        <div
          onClick={onOpen}
          className="-mt-px flex cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-1.5 px-2.5 pb-2 text-[0.76rem] text-muted"
        >
          {card.due_at !== null && <DueBadge due={card.due_at} done={done} />}
          {card.comments > 0 && (
            <span
              title={t("card.commentsBadge")}
              className="inline-flex items-center gap-1 px-[3px]"
            >
              <Icon name="msg" className="size-3.5" />
              <span aria-hidden="true">{card.comments}</span>
              <span className="sr-only">
                {card.comments === 1
                  ? t("card.commentOne")
                  : t("card.commentCount", { count: card.comments })}
              </span>
            </span>
          )}
          {card.checklist_items > 0 && (
            <ChecklistBadge done={card.checklist_done} total={card.checklist_items} />
          )}
          {hasPeople && (
            <div className="ml-auto">
              <MemberFaces
                people={people}
                on={card.member_ids}
                size="sm"
                ariaLabel={t("card.members")}
              />
            </div>
          )}
        </div>
      )}
    </article>
  );
}

const BADGES: Record<DueState, [MessageKey | null, string]> = {
  complete: ["card.complete", "bg-ok-bg px-1.5 py-px text-ok"],
  overdue: ["card.overdue", "bg-bad-bg px-1.5 py-px text-bad"],
  soon: ["card.dueSoon", "bg-warn-bg px-1.5 py-px text-warn"],
  later: [null, "px-[3px]"],
};

/** The due date on a tile (prototype .bdg), coloured by how it stands. */
function DueBadge({ due, done }: { due: string; done: boolean }) {
  const [state, tone] = BADGES[dueState(due, done)];
  const day = dueDay(due);
  return (
    <span
      title={t("card.dates")}
      className={`inline-flex items-center gap-1 rounded-[5px] ${tone}`}
    >
      <Icon name="clock" className="size-3.5" />
      <span aria-hidden="true">{day}</span>
      <span className="sr-only">
        {state
          ? t("card.dueOnState", { date: day, state: t(state) })
          : t("card.dueOn", { date: day })}
      </span>
    </span>
  );
}

/** The ticked and all checklist items on a tile (prototype .bdg), green once all are ticked. */
function ChecklistBadge({ done, total }: { done: number; total: number }) {
  const complete = done === total;
  return (
    <span
      title={t("card.checklistItems")}
      data-complete={complete ? true : undefined}
      className={`inline-flex items-center gap-1 rounded-[5px] ${complete ? "bg-ok-bg px-1.5 py-px text-ok" : "px-[3px]"}`}
    >
      <Icon name="checksq" className="size-3.5" />
      <span aria-hidden="true">{t("card.checklistRatio", { done, total })}</span>
      <span className="sr-only">{t("card.checklistCount", { done, total })}</span>
    </span>
  );
}
