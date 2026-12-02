const DAY = 24 * 60 * 60 * 1000;
const NOON = "12:00";
const two = (n: number) => String(n).padStart(2, "0");

/** How a due date stands: past and open, within a day, done, or further off. */
export type DueState = "overdue" | "soon" | "complete" | "later";

/** The years the server keeps a due date in; the date input is held to them too. */
export const DUE_MIN = "1970-01-01";
export const DUE_MAX = "9998-12-31";

/**
 * The moment a date and time typed in the Dates popup name, in the browser's
 * time zone, as UTC; noon when no time is typed. Null when no date is typed,
 * or one that is not a real day or outside the years the server keeps.
 */
export function dueFromInputs(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < DUE_MIN || date > DUE_MAX) return null;
  const at = new Date(`${date}T${time || NOON}:00`);
  // A day that does not exist (Feb 30) rolls into the next month, or is no date at all.
  if (Number.isNaN(at.getTime()) || dueInputs(at.toISOString()).date !== date) return null;
  return at.toISOString();
}

/** The values the date and time inputs start with for a saved due date. */
export function dueInputs(due: string | null): { date: string; time: string } {
  if (!due) return { date: "", time: NOON };
  const d = new Date(due);
  return {
    date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`,
    time: `${two(d.getHours())}:${two(d.getMinutes())}`,
  };
}

/** A due date as the prototype writes it: "Dec 5, 3:30 PM". */
export function dueLabel(due: string): string {
  const d = new Date(due);
  const day = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${day}, ${time}`;
}

/** A due date on a card tile, without the time: "Dec 5". */
export function dueDay(due: string): string {
  return new Date(due).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function dueState(due: string, done: boolean, now = new Date()): DueState {
  if (done) return "complete";
  const left = new Date(due).getTime() - now.getTime();
  if (left < 0) return "overdue";
  return left < DAY ? "soon" : "later";
}
