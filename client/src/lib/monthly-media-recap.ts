export type MonthlyRecapFormat = "posters" | "list";

export interface MonthlyRecapItem {
  id: string;
  title: string;
  creator?: string | null;
  mediaType: string;
  imageUrl?: string | null;
  rating?: number | null;
  inProgress?: boolean;
}

export interface MonthlyRecapMeta {
  periodHeading: string;
  displayName: string;
  mediaTypeFilter: string;
  listFilter: string;
  ratingFilter: string;
  items: MonthlyRecapItem[];
}

export interface MonthlyRecapSummary {
  heading: string;
  subtitle: string;
  totalCount: number;
  ratedCount: number;
  averageRating: string | null;
  posterLimit: number;
  listLimit: number;
  posterItems: MonthlyRecapItem[];
  posterOverflow: number;
  listItems: MonthlyRecapItem[];
  listOverflow: number;
}

const MEDIA_TYPE_LABELS: Record<string, string> = {
  movie: "Movies",
  tv: "TV",
  book: "Books",
  book_series: "Book Series",
  music: "Music",
  podcast: "Podcasts",
  game: "Games",
  sports: "Sports",
  youtube: "YouTube",
};

const SINGULAR_TYPE_LABELS: Record<string, string> = {
  movie: "Movie",
  tv: "TV",
  book: "Book",
  book_series: "Book Series",
  music: "Music",
  podcast: "Podcast",
  game: "Game",
  sports: "Sports",
  youtube: "YouTube",
};

export function formatRecapMediaType(type: string): string {
  const key = String(type || "").toLowerCase();
  return SINGULAR_TYPE_LABELS[key] || "Media";
}

export function formatRecapRating(rating: number | null | undefined): string | null {
  if (rating === null || rating === undefined || !Number.isFinite(Number(rating))) return null;
  const val = Number(rating);
  if (val <= 0) return null;
  return Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, "");
}

export function buildMonthlyRecapSummary(meta: MonthlyRecapMeta): MonthlyRecapSummary {
  const items = meta.items || [];
  const rated = items.filter((item) => item.rating !== null && item.rating !== undefined && Number.isFinite(Number(item.rating)) && Number(item.rating) > 0);
  const averageRating = rated.length
    ? (rated.reduce((sum, item) => sum + Number(item.rating), 0) / rated.length).toFixed(1)
    : null;

  const parts: string[] = [];
  if (meta.displayName.trim()) parts.push(meta.displayName.trim());
  if (meta.mediaTypeFilter && meta.mediaTypeFilter !== "all") {
    parts.push(MEDIA_TYPE_LABELS[meta.mediaTypeFilter.toLowerCase()] || meta.mediaTypeFilter);
  }
  if (meta.listFilter && meta.listFilter !== "all") {
    parts.push(meta.listFilter);
  }
  if (meta.ratingFilter && meta.ratingFilter !== "all") {
    parts.push(`${meta.ratingFilter}+ stars`);
  }

  const posterLimit = 6; // the same 3 × 2 grid as the on-screen recap
  const listLimit = 10;

  return {
    heading: meta.periodHeading || "My Media",
    subtitle: parts.join(" · "),
    totalCount: items.length,
    ratedCount: rated.length,
    averageRating,
    posterLimit,
    listLimit,
    posterItems: items.slice(0, posterLimit),
    posterOverflow: Math.max(0, items.length - posterLimit),
    listItems: items.slice(0, listLimit),
    listOverflow: Math.max(0, items.length - listLimit),
  };
}

export function buildRecapFileName(periodHeading: string, format: MonthlyRecapFormat): string {
  const slug = (periodHeading || "my-media")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "my-media";
  return `consumed-${slug}-${format}.png`;
}
