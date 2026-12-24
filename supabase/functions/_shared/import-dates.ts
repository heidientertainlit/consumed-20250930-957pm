// Finish dates supplied by import files. Anything missing, ambiguous or invalid
// returns undefined so the finish date stays blank. Dates are stored at noon UTC
// so they stay on the same calendar day across time zones.

function toNoonUtc(year: number, month: number, day: number): string | undefined {
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  if (!real || year < 1900 || date.getTime() > Date.now() + 86_400_000) return undefined;
  return date.toISOString();
}

/** Year-first dates: Goodreads "Date Read" and Letterboxd "Watched Date". */
export function parseImportDate(value: string | undefined): string | undefined {
  const match = String(value || "").trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  return match ? toNoonUtc(Number(match[1]), Number(match[2]), Number(match[3])) : undefined;
}

/**
 * Netflix dates follow the account's locale (M/D/Y or D/M/Y). The order is only
 * accepted when some date in the same file proves it.
 */
export function netflixDateParser(values: string[]): (value: string | undefined) => string | undefined {
  const split = (value: string | undefined) => String(value || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  const parts = values.map(split).filter(Boolean) as RegExpMatchArray[];
  const dayFirst = parts.some((p) => Number(p[1]) > 12);
  const monthFirst = parts.some((p) => Number(p[2]) > 12);
  return (value) => {
    const match = split(value);
    if (!match || dayFirst === monthFirst) return undefined;
    const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
    const month = Number(dayFirst ? match[2] : match[1]);
    const day = Number(dayFirst ? match[1] : match[2]);
    return toNoonUtc(year, month, day);
  };
}

/** A re-watch keeps the most recent finish date. */
export function latestDate(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}
