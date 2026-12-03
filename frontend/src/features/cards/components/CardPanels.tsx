import { useId, useState, type SubmitEvent } from "react";
import { t } from "@/shared/i18n";
import { DUE_MAX, DUE_MIN, dueFromInputs, dueInputs } from "@/shared/lib/due";
import { PALETTE, type PaletteKey } from "@/shared/lib/palette";
import { Icon, type IconName } from "@/shared/ui/Icon";
import type { Panel } from "./useCardPanels";

const button =
  "h-[30px] rounded-[8px] border px-2.5 text-[0.82rem] font-semibold disabled:opacity-50";
const primary = `${button} border-accent bg-accent text-white hover:opacity-90`;
const plain = `${button} border-line bg-surface hover:bg-accent-soft`;
const caps = "text-[0.72rem] font-semibold tracking-[0.06em] text-muted uppercase";

/** The Card menu (prototype pCmenu): only what the app can do so far. Checklist
 * waits until the card's checklists are read, so a new one is added to them. */
export function CardMenu({
  checklists,
  onPick,
}: {
  checklists: boolean;
  onPick: (panel: Panel) => void;
}) {
  const item = (panel: Panel, icon: IconName, label: string) => (
    <button
      type="button"
      data-first={panel === "members" ? true : undefined}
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
      {item("members", "user", t("card.members"))}
      {item("labels", "tag", t("card.labels"))}
      {checklists && item("checklist", "checksq", t("card.checklist"))}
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
  const picked = dueFromInputs(date, time);
  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (picked && !saving) onSave(picked);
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
            min={DUE_MIN}
            max={DUE_MAX}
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
        <button type="submit" disabled={!picked || saving} className={primary}>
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
