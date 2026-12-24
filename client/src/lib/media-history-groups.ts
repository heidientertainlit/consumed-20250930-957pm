export const NO_FINISH_DATE_GROUP = "No finish date";
export const IN_PROGRESS_GROUP = "In progress";
/** Default view: what was finished in the period plus what is being consumed now. */
export const RECAP_FILTER = "recap";

type HistoryItem = { created_at?: string | null; completed_at?: string | null; in_progress?: boolean };

const timeOf = (value?: string | null): number | null => {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
};

const monthLabel = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { month: "long", year: "numeric" });

/** Lists whose titles are not finished keep their date-added grouping. */
export const groupsByFinishDate = (listFilter: string) =>
  !["Currently", "Want To", "Did Not Finish"].includes(listFilter);

/**
 * Recap membership. Current titles belong only to periods that include today:
 * we do not know what was in progress during an earlier one.
 */
export function recapStatus(
  item: { listNames?: string[] },
  finishedInPeriod: boolean,
  periodIncludesToday: boolean,
): "finished" | "in-progress" | null {
  if (item.listNames?.includes("Finished") && finishedInPeriod) return "finished";
  if (item.listNames?.includes("Currently") && periodIncludesToday) return "in-progress";
  return null;
}

/**
 * Month headings for My Media. Finish dates are never inferred from the date
 * added: items without one go under NO_FINISH_DATE_GROUP, listed last.
 */
export function groupMediaHistory<T extends HistoryItem>(items: T[], listFilter: string): Record<string, T[]> {
  const byFinish = groupsByFinishDate(listFilter);
  const dated: { item: T; time: number }[] = [];
  const undated: T[] = [];
  const current: T[] = [];
  items.forEach((item) => {
    if (item.in_progress) {
      current.push(item);
      return;
    }
    const time = timeOf(byFinish ? item.completed_at : item.created_at);
    if (time === null) undated.push(item);
    else dated.push({ item, time });
  });

  const groups: Record<string, T[]> = {};
  dated
    .sort((a, b) => b.time - a.time)
    .forEach(({ item, time }) => (groups[monthLabel(time)] ||= []).push(item));
  if (current.length) groups[IN_PROGRESS_GROUP] = current;
  if (undated.length) groups[NO_FINISH_DATE_GROUP] = undated;
  return groups;
}
