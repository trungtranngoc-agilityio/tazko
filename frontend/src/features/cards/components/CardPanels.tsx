import { useId, useState, type SubmitEvent } from "react";
import { t } from "@/shared/i18n";
import { dueFromInputs, dueInputs } from "@/shared/lib/due";
import { inPalette, PALETTE, type PaletteKey } from "@/shared/lib/palette";
import { Icon, type IconName } from "@/shared/ui/Icon";
import { Popover } from "@/shared/ui/Popover";
import type { CardChange, CardDetail } from "../api";

/** Which popup of the card dialog is open. */
export type Panel = "menu" | "dates" | "cover";

const TITLES = { menu: "card.menu", dates: "card.dates", cover: "card.cover" } as const;

/**
 * One popup of the card dialog under the button that opened it. Dates closes
 * once its change is saved; a refused change leaves it open, and the dialog
 * says why.
 */
export function CardPopup({
  kind,
  side,
  card,
  saving,
  save,
  onPick,
  onClose,
}: {
  kind: Panel;
  side: "left" | "right";
  card: CardDetail;
  saving: boolean;
  save: (change: CardChange) => Promise<boolean>;
  onPick: (kind: Panel) => void;
  onClose: () => void;
}) {
  return (
    <Popover
      key={kind}
      title={t(TITLES[kind])}
      closeLabel={t("card.closePanel")}
      onClose={onClose}
      className={`${side === "left" ? "left-0" : "right-0"} ${kind === "menu" ? "w-[270px]" : ""}`}
    >
      {kind === "menu" ? (
        <CardMenu onPick={onPick} />
      ) : kind === "dates" ? (
        <DatesPanel
          due={card.due_at}
          saving={saving}
          onSave={(due) => void save({ due_at: due }).then((saved) => saved && onClose())}
        />
      ) : (
        <CoverPanel
          cover={inPalette(card.cover_color) ? card.cover_color : null}
          saving={saving}
          onPick={(color) => void save({ cover_color: color })}
        />
      )}
    </Popover>
  );
}

const button =
  "h-[30px] rounded-[8px] border px-2.5 text-[0.82rem] font-semibold disabled:opacity-50";
const primary = `${button} border-accent bg-accent text-white hover:opacity-90`;
const plain = `${button} border-line bg-surface hover:bg-accent-soft`;
const caps = "text-[0.72rem] font-semibold tracking-[0.06em] text-muted uppercase";

/** The Card menu (prototype pCmenu): only what the app can do so far. */
export function CardMenu({ onPick }: { onPick: (panel: Panel) => void }) {
  const item = (panel: Panel, icon: IconName, label: string) => (
    <button
      type="button"
      data-first={panel === "dates" ? true : undefined}
      onClick={() => onPick(panel)}
      className="flex w-full items-center gap-2.5 rounded-[8px] px-2 py-[7px] text-left hover:bg-sunken"
    >
      <Icon name={icon} className="size-[18px] text-muted" />
      {label}
    </button>
  );
  return (
    <>
      <p className={`${caps} px-2.5 pt-0.5 pb-1`}>{t("card.addToCard")}</p>
      {item("dates", "clock", t("card.dates"))}
      {item("cover", "image", t("card.cover"))}
    </>
  );
}

/**
 * The Dates popup (prototype pDates): a due date and time in the browser's
 * time zone, noon when no time is given. There is no "Remind me": the
 * prototype shows one it never saves.
 */
export function DatesPanel({
  due,
  saving,
  onSave,
}: {
  due: string | null;
  saving: boolean;
  onSave: (due: string | null) => void;
}) {
  const [start] = useState(() => dueInputs(due));
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const dateId = useId();
  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (date && !saving) onSave(dueFromInputs(date, time));
  };
  const field = "h-9 rounded-md border border-line bg-surface px-2.5";
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={dateId} className="font-semibold">
          {t("card.dueDate")}
        </label>
        <div className="flex gap-2">
          <input
            id={dateId}
            data-first
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={`${field} min-w-0 flex-1`}
          />
          <input
            type="time"
            aria-label={t("card.dueTime")}
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={`${field} w-[110px]`}
          />
        </div>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={!date || saving} className={primary}>
          {t("card.save")}
        </button>
        <button
          type="button"
          disabled={due === null || saving}
          onClick={() => onSave(null)}
          className={plain}
        >
          {t("card.removeDates")}
        </button>
      </div>
    </form>
  );
}

/** The Cover popup (prototype pCover): a colour, or none. Image covers come
 * with attachments. It stays open, so colours can be tried one after another. */
export function CoverPanel({
  cover,
  saving,
  onPick,
}: {
  cover: PaletteKey | null;
  saving: boolean;
  onPick: (cover: PaletteKey | null) => void;
}) {
  return (
    <>
      <p className={caps}>{t("card.colors")}</p>
      <div className="my-2 flex flex-wrap gap-2">
        {PALETTE.map((key) => (
          <button
            key={key}
            type="button"
            data-first={key === (cover ?? PALETTE[0]) ? true : undefined}
            aria-label={t(`color.${key}`)}
            aria-pressed={cover === key}
            disabled={saving}
            onClick={() => onPick(key)}
            className={`swatch-${key} h-8 w-11 rounded-[7px] border-2 ${cover === key ? "border-accent outline-2 outline-accent-soft" : "border-transparent"}`}
          />
        ))}
      </div>
      <button
        type="button"
        disabled={cover === null || saving}
        onClick={() => onPick(null)}
        className={`${plain} mt-2.5`}
      >
        {t("card.removeCover")}
      </button>
    </>
  );
}
