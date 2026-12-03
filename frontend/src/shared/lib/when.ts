import { t } from "@/shared/i18n";

const DAY = 24 * 60 * 60 * 1000;

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * A past moment as the prototype writes it: "Today 09:12" ("Today" with
 * `dateOnly`), "Yesterday", "3 days ago", then "12 Oct". `now` is a parameter
 * so tests can fix it.
 */
export function when(
  iso: string,
  { dateOnly = false, now = new Date() }: { dateOnly?: boolean; now?: Date } = {},
): string {
  const at = new Date(iso);
  const days = Math.round((startOfDay(now) - startOfDay(at)) / DAY);
  if (days <= 0) {
    if (dateOnly) return t("when.todayOnly");
    const time = at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    return t("when.today", { time });
  }
  if (days === 1) return t("when.yesterday");
  if (days < 7) return t("when.daysAgo", { days });
  return at.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** How long ago, as the prototype writes it under a comment: "Just now",
 * "12 min ago", "3 h ago", then "2 d ago". */
export function ago(iso: string, now = new Date()): string {
  const minutes = Math.round((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return t("when.justNow");
  if (minutes < 60) return t("when.minutesAgo", { minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t("when.hoursAgo", { hours });
  return t("when.daysShort", { days: Math.round(hours / 24) });
}
