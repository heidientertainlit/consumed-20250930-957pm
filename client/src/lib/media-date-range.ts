export type MediaDateChoice =
  | "anytime" | "this-week" | "this-month" | "last-month"
  | "select-month" | "this-year" | "last-year" | "custom";

export interface MediaDateRange {
  /** Inclusive start and exclusive end in local time; null means unbounded. */
  start: Date | null;
  end: Date | null;
  heading: string;
}

export const monthKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

const localDay = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return year && month && day ? new Date(year, month - 1, day) : null;
};
const short = (date: Date) =>
  date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

export function resolveDateRange(
  choice: MediaDateChoice,
  options: { month: string; from: string; to: string; now?: Date },
): MediaDateRange {
  const now = options.now ?? new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const month = (year: number, index: number): MediaDateRange => {
    const start = new Date(year, index, 1);
    return {
      start,
      end: new Date(year, index + 1, 1),
      heading: start.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
    };
  };
  const year = (value: number) => ({ start: new Date(value, 0, 1), end: new Date(value + 1, 0, 1), heading: String(value) });

  switch (choice) {
    case "this-week": {
      const start = new Date(y, m, now.getDate() - now.getDay());
      return { start, end: new Date(y, m, now.getDate() - now.getDay() + 7), heading: "This week" };
    }
    case "this-month": return month(y, m);
    case "last-month": return month(y, m - 1);
    case "select-month": {
      const [sy, sm] = options.month.split("-").map(Number);
      return month(sy, sm - 1);
    }
    case "this-year": return year(y);
    case "last-year": return year(y - 1);
    case "custom": {
      let start = localDay(options.from);
      let last = localDay(options.to);
      if (start && last && start > last) [start, last] = [last, start];
      const end = last ? new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1) : null;
      const heading = start && last ? `${short(start)} – ${short(last)}`
        : start ? `Since ${short(start)}` : last ? `Until ${short(last)}` : "All time";
      return { start, end, heading };
    }
    default: return { start: null, end: null, heading: "All time" };
  }
}

export function isInRange(value: string | null | undefined, range: MediaDateRange): boolean {
  if (!range.start && !range.end) return true;
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  return (!range.start || date >= range.start) && (!range.end || date < range.end);
}

/** Month to open with: this month, else the latest month with a finish, else all time. */
export function defaultDateChoice(
  finishDates: Array<string | null | undefined>,
  now = new Date(),
): { choice: MediaDateChoice; month: string } {
  const times = finishDates
    .map((value) => (value ? new Date(value).getTime() : NaN))
    .filter((time) => Number.isFinite(time) && time <= now.getTime() + 86_400_000);
  const current = monthKey(now);
  if (!times.length) return { choice: "anytime", month: current };
  if (times.some((time) => monthKey(new Date(time)) === current)) return { choice: "this-month", month: current };
  return { choice: "select-month", month: monthKey(new Date(Math.max(...times))) };
}
