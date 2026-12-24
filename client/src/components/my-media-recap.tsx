import { useEffect, useState, type ReactNode } from "react";
import { BookOpen, Check, ChevronRight, Film, Forward, Gamepad2, Mic, Music, Play, Star, Trophy, Tv, Youtube } from "lucide-react";
import { BookArtworkImage, isBookArtworkType } from "@/components/book-artwork-image";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { monthKey, type MediaDateChoice } from "@/lib/media-date-range";

const TYPES: Record<string, { icon: typeof Film; one: string; many: string }> = {
  movie: { icon: Film, one: "Movie", many: "Movies" },
  tv: { icon: Tv, one: "TV show", many: "TV shows" },
  book: { icon: BookOpen, one: "Book", many: "Books" },
  book_series: { icon: BookOpen, one: "Book series", many: "Book series" },
  music: { icon: Music, one: "Music", many: "Music" },
  podcast: { icon: Mic, one: "Podcast", many: "Podcasts" },
  game: { icon: Gamepad2, one: "Game", many: "Games" },
  sports: { icon: Trophy, one: "Sport", many: "Sports" },
  youtube: { icon: Youtube, one: "YouTube", many: "YouTube" },
};
const typeInfo = (type: string) => TYPES[type] || { icon: Play, one: "Other", many: "Other" };
const PREVIEW = 6;
export const mediaTypeLabel = (type: string) => typeInfo(type).many;

interface RecapCardProps {
  heading: string;
  items: any[];
  noun: string;
  showStatus?: boolean;
  averageRating: number | null;
  shareLabel: string;
  onShare: () => void;
  onOpenList: () => void;
  onOpenItem: (item: any) => void;
}

export function MyMediaRecapCard({ heading, items, noun, showStatus, averageRating, shareLabel, onShare, onOpenList, onOpenItem }: RecapCardProps) {
  const [showAll, setShowAll] = useState(false);
  useEffect(() => setShowAll(false), [heading, noun]);
  const counts = items.reduce((all: Record<string, number>, item) => {
    all[item.media_type] = (all[item.media_type] || 0) + 1;
    return all;
  }, {});
  const inProgress = items.filter((item) => item.in_progress).length;
  const total = `${items.length} ${items.length === 1 ? "title" : "titles"}${noun}`;
  const summary = showStatus ? `${items.length - inProgress} finished · ${inProgress} in progress` : total;

  return (
    <div className="pt-1" data-testid="my-media-recap">
      <p className="text-xs text-[#756b7d]">
        {summary}
        {averageRating !== null && ` · ${averageRating.toFixed(1)} average rating`}
      </p>

      {items.length === 0 ? (
        <p className="py-10 text-center text-sm text-[#756b7d]">Nothing here for these choices.</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(showAll ? items : items.slice(0, PREVIEW)).map((item, index) => {
              const Icon = typeInfo(item.media_type).icon;
              const rating = item.user_rating === null || item.user_rating === undefined || String(item.user_rating).trim() === "" ? NaN : Number(item.user_rating);
              return (
                <button
                  key={`${item.id}-${index}`}
                  type="button"
                  aria-label={item.title}
                  onClick={() => onOpenItem(item)}
                  className="relative aspect-[2/3] overflow-hidden rounded-xl bg-[#3b1d63] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
                >
                  {item.image_url || isBookArtworkType(item.media_type) ? (
                    <BookArtworkImage src={item.image_url} alt={item.title} coverAuthor={item.creator} fallbackWhenMissing={isBookArtworkType(item.media_type)} className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full items-center justify-center p-2 text-center font-serif text-xs text-white">{item.title}</span>
                  )}
                  <span className="absolute left-1.5 top-1.5 rounded-md bg-black/60 p-1 text-white"><Icon size={12} /></span>
                  {item.in_progress && (
                    <span className="absolute bottom-1.5 left-1.5 rounded-full bg-[#5b21b6] px-1.5 py-0.5 text-[10px] font-bold text-white">Now</span>
                  )}
                  {Number.isFinite(rating) && (
                    <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-full bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      <Star size={9} fill="currentColor" />{rating}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {items.length > PREVIEW && (
            <button type="button" className="mt-2 w-full text-center text-xs font-semibold text-[#68418f]" onClick={() => setShowAll((value) => !value)}>
              {showAll ? "Show fewer" : `See all ${items.length}`}
            </button>
          )}
          {/* Same stats row as the share card. */}
          <div className="mt-3 flex flex-wrap justify-center gap-y-3 border-t border-[#ece9ef] pt-3" data-testid="recap-type-counts">
            {Object.entries(counts).map(([type, count], index) => {
              const { icon: Icon, one, many } = typeInfo(type);
              return (
                <div key={type} className={`flex w-1/4 flex-col items-center px-1 ${index % 4 ? "border-l border-[#ece9ef]" : ""}`}>
                  <span className="flex items-center gap-1.5">
                    <Icon size={15} strokeWidth={1.75} className="text-[#5b21b6]" />
                    <span className="font-serif text-[20px] font-medium leading-none tracking-[-.04em] text-[#171129]">{count as number}</span>
                  </span>
                  <span className="mt-1.5 whitespace-nowrap text-[8px] font-bold uppercase tracking-[.08em] text-[#756b7d]">{count === 1 ? one : many}</span>
                </div>
              );
            })}
          </div>
          <button type="button" onClick={onShare} className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[#5b21b6] py-3 text-sm font-bold text-white hover:bg-[#4c1d95]" data-testid="button-share-filtered-media">
            <Forward size={17} />{shareLabel}
          </button>
          <button type="button" onClick={onOpenList} className="mt-3 flex w-full items-center justify-center gap-1 text-sm font-semibold text-[#5b21b6]" data-testid="button-my-media-view-list">
            View ratings &amp; thoughts<ChevronRight size={15} />
          </button>
        </>
      )}
    </div>
  );
}

const DATE_CHOICES: Array<[MediaDateChoice, string]> = [
  ["this-week", "This week"], ["this-month", "This month"], ["last-month", "Last month"],
  ["this-year", "This year"], ["last-year", "Last year"], ["anytime", "All time"], ["custom", "Custom date range"],
];

// This month back two years, newest first.
const recentMonths = () => Array.from({ length: 24 }, (_, back) => {
  const date = new Date(new Date().getFullYear(), new Date().getMonth() - back, 1);
  return { key: monthKey(date), label: date.toLocaleDateString(undefined, { month: "long", year: "numeric" }) };
});

export function MediaDateSheet({ open, onOpenChange, value, month, from, to, onApply }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: MediaDateChoice;
  month: string;
  from: string;
  to: string;
  onApply: (choice: MediaDateChoice, from: string, to: string, month: string) => void;
}) {
  const [choice, setChoice] = useState(value);
  const [picked, setPicked] = useState(month);
  const [start, setStart] = useState(from);
  const [end, setEnd] = useState(to);
  useEffect(() => {
    if (open) { setChoice(value); setPicked(month); setStart(from); setEnd(to); }
  }, [open, value, month, from, to]);
  const field = (label: string, current: string, set: (next: string) => void): ReactNode => (
    <label className="min-w-0 flex-1 rounded-xl border border-[#c9b3df] px-3 py-1.5 text-[11px] text-[#756b7d]">
      {label}
      <input type="date" value={current} onChange={(e) => set(e.target.value)} className="block w-full bg-transparent text-sm font-semibold text-[#171129] outline-none" />
    </label>
  );

  return (
    <Sheet layered open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto rounded-t-3xl bg-white p-5" aria-describedby={undefined}>
        <SheetTitle className="text-left text-xl font-bold text-[#171129]">Choose dates</SheetTitle>
        <div className="mt-3">
          {DATE_CHOICES.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={choice === key} onClick={() => setChoice(key)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm ${choice === key ? "bg-[#f7f5f9] font-bold text-[#5b21b6]" : "text-[#34283d]"}`}>
              {label}{choice === key && <Check size={18} />}
            </button>
          ))}
        </div>
        <label className={`mt-1 flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm ${choice === "select-month" ? "bg-[#f7f5f9] font-bold text-[#5b21b6]" : "text-[#34283d]"}`}>
          A specific month
          <select value={choice === "select-month" ? picked : ""} data-testid="select-month"
            onChange={(e) => { setPicked(e.target.value); setChoice("select-month"); }}
            className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm font-semibold text-[#171129]">
            <option value="" disabled>Choose</option>
            {recentMonths().map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {choice === "custom" && <div className="mt-3 flex gap-3">{field("From", start, setStart)}{field("To", end, setEnd)}</div>}
        <button type="button" disabled={choice === "custom" && !start && !end}
          onClick={() => { onApply(choice, start, end, picked); onOpenChange(false); }}
          className="mt-4 w-full rounded-full bg-[#5b21b6] py-3 text-sm font-bold text-white disabled:opacity-40">
          Show my recap
        </button>
      </SheetContent>
    </Sheet>
  );
}

export function MediaFilterSheet({ open, onOpenChange, search, type, rating, onSearch, onType, onRating }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  search: string;
  type: string;
  rating: string;
  onSearch: (value: string) => void;
  onType: (value: string) => void;
  onRating: (value: string) => void;
}) {
  const option = (key: string, label: ReactNode, active: boolean, select: () => void) => (
    <button key={key} type="button" aria-pressed={active} onClick={select}
      className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm ${active ? "bg-[#f7f5f9] font-bold text-[#5b21b6]" : "text-[#34283d]"}`}>
      <span className="flex items-center gap-2">{label}</span>{active && <Check size={16} />}
    </button>
  );
  const title = "mt-4 text-[11px] font-bold uppercase tracking-[.12em] text-[#756b7d]";

  return (
    <Sheet layered open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto rounded-t-3xl bg-white p-5" aria-describedby={undefined}
        onOpenAutoFocus={(event) => event.preventDefault()}>
        <SheetTitle className="text-left text-xl font-bold text-[#171129]">Filter</SheetTitle>
        <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Search your media..."
          className="mt-3 w-full rounded-xl border border-gray-200 px-4 py-2.5 text-base text-[#171129] outline-none focus:border-[#5b21b6]"
          data-testid="input-history-search" />
        <p className={title}>Media type</p>
        <div className="mt-1 grid grid-cols-2 gap-x-2">
          {option("all", "All media", type === "all", () => onType("all"))}
          {Object.entries(TYPES).map(([key, { icon: Icon, many }]) =>
            option(key, <><Icon size={15} />{many}</>, type === key, () => onType(key)))}
        </div>
        <p className={title}>Rating</p>
        <div className="mt-1 grid grid-cols-3 gap-x-2">
          {option("all", "Any", rating === "all", () => onRating("all"))}
          {["5", "4", "3", "2", "1"].map((value) =>
            option(value, <>{value}<Star size={13} fill="currentColor" /></>, rating === value, () => onRating(value)))}
        </div>
        <button type="button" onClick={() => onOpenChange(false)} className="mt-4 w-full rounded-full bg-[#5b21b6] py-3 text-sm font-bold text-white">
          Done
        </button>
      </SheetContent>
    </Sheet>
  );
}
