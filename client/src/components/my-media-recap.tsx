import { useEffect, useState, type ReactNode } from "react";
import { BookOpen, Check, ChevronLeft, ChevronRight, Film, Forward, Gamepad2, Mic, Music, Play, Star, Trophy, Tv, Youtube } from "lucide-react";
import { BookArtworkImage, isBookArtworkType } from "@/components/book-artwork-image";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { MediaDateChoice } from "@/lib/media-date-range";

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
  onStepMonth?: (delta: number) => void;
}

export function MyMediaRecapCard({ heading, items, noun, showStatus, averageRating, shareLabel, onShare, onOpenList, onOpenItem, onStepMonth }: RecapCardProps) {
  const [showAll, setShowAll] = useState(false);
  useEffect(() => setShowAll(false), [heading, noun]);
  const counts = items.reduce((all: Record<string, number>, item) => {
    all[item.media_type] = (all[item.media_type] || 0) + 1;
    return all;
  }, {});
  const inProgress = items.filter((item) => item.in_progress).length;
  const total = `${items.length} ${items.length === 1 ? "title" : "titles"}${noun}`;
  const summary = showStatus ? `${items.length - inProgress} finished · ${inProgress} in progress` : total;
  const arrow = "rounded-full p-2 text-[#55217f] hover:bg-[#f4eef9]";

  return (
    <div className="rounded-3xl border border-[#e9e0f0] bg-white p-4 shadow-sm" data-testid="my-media-recap">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-xl font-bold tracking-tight text-[#171129]">{heading}</h3>
          <p className="text-xs text-[#756b7d]">
            {summary}
            {averageRating !== null && ` · ${averageRating.toFixed(1)} average rating`}
          </p>
        </div>
        {onStepMonth && (
          <div className="flex shrink-0">
            <button type="button" aria-label="Previous month" className={arrow} onClick={() => onStepMonth(-1)}><ChevronLeft size={18} /></button>
            <button type="button" aria-label="Next month" className={arrow} onClick={() => onStepMonth(1)}><ChevronRight size={18} /></button>
          </div>
        )}
      </div>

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
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            {Object.entries(counts).map(([type, count]) => {
              const { icon: Icon, one, many } = typeInfo(type);
              return (
                <span key={type} className="inline-flex items-center gap-1.5 text-xs text-[#51475b]">
                  <Icon size={15} className="text-[#68418f]" /><b>{count as number}</b> {count === 1 ? one : many}
                </span>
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

export function MediaDateSheet({ open, onOpenChange, value, from, to, onApply }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: MediaDateChoice;
  from: string;
  to: string;
  onApply: (choice: MediaDateChoice, from: string, to: string) => void;
}) {
  const [choice, setChoice] = useState(value);
  const [start, setStart] = useState(from);
  const [end, setEnd] = useState(to);
  useEffect(() => {
    if (open) { setChoice(value); setStart(from); setEnd(to); }
  }, [open, value, from, to]);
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
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm ${choice === key ? "bg-[#f1e9fb] font-bold text-[#5b21b6]" : "text-[#34283d]"}`}>
              {label}{choice === key && <Check size={18} />}
            </button>
          ))}
        </div>
        {choice === "custom" && <div className="mt-3 flex gap-3">{field("From", start, setStart)}{field("To", end, setEnd)}</div>}
        <button type="button" disabled={choice === "custom" && !start && !end}
          onClick={() => { onApply(choice, start, end); onOpenChange(false); }}
          className="mt-4 w-full rounded-full bg-[#5b21b6] py-3 text-sm font-bold text-white disabled:opacity-40">
          Show my recap
        </button>
      </SheetContent>
    </Sheet>
  );
}
