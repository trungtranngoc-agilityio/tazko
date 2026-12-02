import { useId, useState, type SubmitEvent } from "react";
import { t } from "@/shared/i18n";
import { PALETTE, inPalette } from "@/shared/lib/palette";
import { Icon } from "@/shared/ui/Icon";
import type { Label } from "../api";

const button =
  "h-[30px] rounded-[8px] border px-2.5 text-[0.82rem] font-semibold disabled:opacity-50";

// A label's name, or for a colour-only label its colour ("Teal label"), for
// screen readers and the search; a colour the web app does not know is "Label".
function named(label: Label): string {
  if (label.name) return label.name;
  if (!inPalette(label.color)) return t("card.label");
  return t("card.colorLabel", { color: t(`color.${label.color}`) });
}

// The label's colour and readable text on it; a colour this web app does not
// know shows plain.
const paint = (color: string) =>
  inPalette(color) ? `swatch-${color} swatch-ink` : "bg-sunken text-ink";

const SIZES = {
  tile: "rounded-[5px] px-2 text-[0.72rem] leading-[1.5] min-w-10 min-h-[18px]",
  card: "rounded-[5px] px-3 py-1 text-[0.8rem] min-w-12 min-h-[28px]",
};

/** The labels a card wears (prototype .lbs .lb), in the board's order; ids of
 * labels the board no longer has are left out. */
export function LabelChips({
  labels,
  worn,
  size,
  ariaLabel,
}: {
  labels: Label[];
  worn: number[];
  size: keyof typeof SIZES;
  ariaLabel?: string;
}) {
  // Most tiles wear none, so the board's labels are not even looked at.
  const shown = worn.length === 0 ? [] : labels.filter((l) => worn.includes(l.id));
  if (shown.length === 0) return null;
  return (
    <ul aria-label={ariaLabel} className="flex min-w-0 flex-wrap gap-1">
      {shown.map((label) => (
        <li
          key={label.id}
          title={label.name || undefined}
          className={`max-w-full truncate font-bold ${paint(label.color)} ${SIZES[size]}`}
        >
          {label.name || <span className="sr-only">{named(label)}</span>}
        </li>
      ))}
    </ul>
  );
}

/** The Labels popup (prototype pLabels): find a label, put it on the card or
 * take it off, edit it, or make a new one. */
export function LabelsPanel({
  labels,
  worn,
  saving,
  onToggle,
  onEdit,
}: {
  labels: Label[];
  worn: number[];
  saving: boolean;
  onToggle: (labelId: number) => void;
  onEdit: (labelId: number | null) => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const found = labels.filter((l) => named(l).toLowerCase().includes(q));
  return (
    <>
      <input
        type="search"
        data-first
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("card.searchLabels")}
        aria-label={t("card.searchLabels")}
        className="h-9 w-full rounded-md border border-line bg-surface px-2.5"
      />
      <div className="mt-2">
        {found.map((label) => {
          const on = worn.includes(label.id);
          return (
            <div key={label.id} className="my-1 flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={on}
                disabled={saving}
                onClick={() => onToggle(label.id)}
                className={`flex min-h-8 min-w-0 flex-1 items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-[0.82rem] font-bold ${paint(label.color)}`}
              >
                <span className="truncate">
                  {label.name || <span className="sr-only">{named(label)}</span>}
                </span>
                {on && <Icon name="check" className="ml-auto size-4 shrink-0" />}
              </button>
              <button
                type="button"
                aria-label={t("card.editLabelNamed", { name: named(label) })}
                onClick={() => onEdit(label.id)}
                className="grid size-8 shrink-0 place-items-center rounded-[8px] hover:bg-sunken"
              >
                <Icon name="pencil" className="size-4" />
              </button>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => onEdit(null)}
        className="mt-1.5 flex w-full items-center gap-2.5 rounded-[8px] px-2 py-[7px] text-left hover:bg-sunken"
      >
        <Icon name="plus" className="size-[18px] text-muted" />
        {t("card.newLabel")}
      </button>
    </>
  );
}

/** Making or editing a label (prototype pLabels, its label view): a name,
 * which may stay empty for a colour-only label, and a colour. */
export function LabelEditor({
  label,
  saving,
  onSave,
  onDelete,
}: {
  label: Label | null;
  saving: boolean;
  onSave: (name: string, color: string) => void;
  onDelete: (() => void) | null;
}) {
  const [name, setName] = useState(label?.name ?? "");
  const [color, setColor] = useState<string>(label?.color ?? PALETTE[0]);
  const nameId = useId();
  const colorId = useId();
  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!saving) onSave(name.trim(), color);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div
        aria-hidden="true"
        className={`flex min-h-8 items-center rounded-[6px] px-2.5 py-1.5 text-[0.82rem] font-bold ${paint(color)}`}
      >
        <span className="truncate">{name.trim()}</span>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={nameId} className="font-semibold">
          {t("card.labelName")}
        </label>
        <input
          id={nameId}
          data-first
          value={name}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
          className="h-9 rounded-md border border-line bg-surface px-2.5"
        />
      </div>
      <div role="group" aria-labelledby={colorId} className="flex flex-col gap-1.5">
        <p id={colorId} className="font-semibold">
          {t("card.labelColor")}
        </p>
        <div className="flex flex-wrap gap-2">
          {PALETTE.map((key) => (
            <button
              key={key}
              type="button"
              aria-label={t(`color.${key}`)}
              aria-pressed={color === key}
              onClick={() => setColor(key)}
              className={`swatch-${key} h-8 w-11 rounded-[7px] border-2 ${color === key ? "border-accent outline-2 outline-accent-soft" : "border-transparent"}`}
            />
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className={`${button} border-accent bg-accent text-white hover:opacity-90`}
        >
          {t("card.save")}
        </button>
        {onDelete && (
          <button
            type="button"
            disabled={saving}
            onClick={onDelete}
            className={`${button} border-danger bg-surface text-danger hover:bg-danger hover:text-white`}
          >
            {t("card.deleteLabel")}
          </button>
        )}
      </div>
    </form>
  );
}
