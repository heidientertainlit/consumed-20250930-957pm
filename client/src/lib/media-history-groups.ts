export const NO_FINISH_DATE_GROUP = "No finish date";

type HistoryItem = { created_at?: string | null; completed_at?: string | null };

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
 * Month headings for My Media. Finish dates are never inferred from the date
 * added: items without one go under NO_FINISH_DATE_GROUP, listed last.
 */
export function groupMediaHistory<T extends HistoryItem>(items: T[], listFilter: string): Record<string, T[]> {
  const byFinish = groupsByFinishDate(listFilter);
  const dated: { item: T; time: number }[] = [];
  const undated: T[] = [];
  items.forEach((item) => {
    const time = timeOf(byFinish ? item.completed_at : item.created_at);
    if (time === null) undated.push(item);
    else dated.push({ item, time });
  });

  const groups: Record<string, T[]> = {};
  dated
    .sort((a, b) => b.time - a.time)
    .forEach(({ item, time }) => (groups[monthLabel(time)] ||= []).push(item));
  if (undated.length) groups[NO_FINISH_DATE_GROUP] = undated;
  return groups;
}
