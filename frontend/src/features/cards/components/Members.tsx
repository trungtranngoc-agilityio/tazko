import { useState } from "react";
import { Initials } from "@/features/orgs";
import { t } from "@/shared/i18n";
import { Icon } from "@/shared/ui/Icon";
import type { Person } from "../api";

/** The people on a card (prototype .mm and the card's Members row), in the
 * board's order; ids of people who no longer open the board are left out. */
export function MemberFaces({
  people,
  on,
  size,
  ariaLabel,
}: {
  people: Person[];
  on: number[];
  size: "sm" | "card";
  ariaLabel?: string;
}) {
  const shown = on.length === 0 ? [] : people.filter((p) => on.includes(p.user_id));
  if (shown.length === 0) return null;
  // On a tile the faces overlap a little, as in the prototype.
  const overlap = size === "sm" ? "[&>li+li]:-ml-1.5" : "gap-1.5";
  return (
    <ul aria-label={ariaLabel} className={`flex flex-wrap items-center ${overlap}`}>
      {shown.map((person) => (
        <li key={person.user_id} title={person.name}>
          <Initials name={person.name} size={size} />
          <span className="sr-only">{person.name}</span>
        </li>
      ))}
    </ul>
  );
}

/** The Members popup (prototype pMembers2): find someone who opens the board
 * and put them on the card or take them off. Observers are listed but never
 * offered. */
export function MembersPanel({
  people,
  on,
  saving,
  onToggle,
}: {
  people: Person[];
  on: number[];
  saving: boolean;
  onToggle: (personId: number) => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const found = people.filter((p) => p.name.toLowerCase().includes(q));
  return (
    <>
      <input
        type="search"
        data-first
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("card.searchMembers")}
        aria-label={t("card.searchMembers")}
        className="h-9 w-full rounded-md border border-line bg-surface px-2.5"
      />
      <div className="mt-2">
        {found.map((person) => {
          const observer = person.role === "observer";
          const chosen = on.includes(person.user_id);
          return (
            <button
              key={person.user_id}
              type="button"
              aria-pressed={observer ? undefined : chosen}
              disabled={observer || saving}
              title={observer ? t("card.observerNotAssigned") : undefined}
              onClick={() => onToggle(person.user_id)}
              className="flex w-full items-center gap-2 rounded-[8px] px-1 py-1.5 text-left hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Initials name={person.name} size="card" />
              <span className="min-w-0 truncate">
                {person.name}
                {observer && <small className="ml-1 text-muted">{t("card.observer")}</small>}
              </span>
              {chosen && <Icon name="check" className="ml-auto size-4 shrink-0 text-accent" />}
            </button>
          );
        })}
      </div>
    </>
  );
}
