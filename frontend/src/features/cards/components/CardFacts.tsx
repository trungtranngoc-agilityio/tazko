import { useId, type ReactNode } from "react";
import { t, type MessageKey } from "@/shared/i18n";
import { dueLabel, dueState, type DueState } from "@/shared/lib/due";
import { Icon } from "@/shared/ui/Icon";

/** A card fact under the title (prototype .mrow): a small heading over its values. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <h4
        id={id}
        className="mb-1.5 text-[0.72rem] font-semibold tracking-[0.06em] text-muted uppercase"
      >
        {label}
      </h4>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}

/** The round done box (prototype .chk), beside the title and the due date, and on a tile. */
export function DoneBox({
  done,
  disabled,
  onToggle,
  className,
  label = t("card.markComplete"),
}: {
  done: boolean;
  disabled: boolean;
  onToggle: () => void;
  className: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={`grid shrink-0 place-items-center rounded-full border-2 text-white disabled:cursor-default ${done ? "border-ok bg-ok" : "border-muted"} ${className}`}
    >
      {done && <Icon name="check" className="size-3.5" />}
    </button>
  );
}

/** The due date (prototype .datebtn) with how it stands; it opens the Dates popup. */
export function DueButton({
  due,
  done,
  disabled,
  onClick,
}: {
  due: string;
  done: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-[7px] bg-sunken px-2.5 py-1 text-[0.86rem] disabled:cursor-default"
    >
      {dueLabel(due)}
      <DuePill state={dueState(due, done)} />
    </button>
  );
}

const PILLS: Record<Exclude<DueState, "later">, [MessageKey, string]> = {
  complete: ["card.complete", "bg-ok-bg text-ok"],
  overdue: ["card.overdue", "bg-bad-bg text-bad"],
  soon: ["card.dueSoon", "bg-warn-bg text-warn"],
};

function DuePill({ state }: { state: DueState }) {
  if (state === "later") return null;
  const [key, tone] = PILLS[state];
  return (
    <span
      className={`inline-flex h-[22px] items-center rounded-full px-[9px] text-[0.75rem] font-semibold ${tone}`}
    >
      {t(key)}
    </span>
  );
}
