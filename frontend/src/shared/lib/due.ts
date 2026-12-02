const DAY = 24 * 60 * 60 * 1000;
const NOON = "12:00";
const two = (n: number) => String(n).padStart(2, "0");

/** How a due date stands: past and open, within a day, done, or further off. */
export type DueState = "overdue" | "soon" | "complete" | "later";

/**
 * The moment a date and time typed in the Dates popup name, in the browser's
 * time zone, as UTC; noon when no time is typed, null when no date is.
 */
export function dueFromInputs(date: string, time: string): string | null {
  if (!date) return null;
  return new Date(`${date}T${time || NOON}:00`).toISOString();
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

export function dueState(due: string, done: boolean, now = new Date()): DueState {
  if (done) return "complete";
  const left = new Date(due).getTime() - now.getTime();
  if (left < 0) return "overdue";
  return left < DAY ? "soon" : "later";
}
