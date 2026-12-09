import { BookArtworkImage } from "@/components/book-artwork-image";
import { formatSeasonLabel } from "@/lib/tv-season-label";
import { useState, useEffect, useRef } from "react";
import { X, Film, Plus, MessageSquarePlus, Star } from "lucide-react";
import { SearchPlusIcon } from "@/components/ui/search-plus-icon";
import { Link } from "wouter";
import { QuickAddListSheet } from "@/components/quick-add-list-sheet";
import { QuickAddModal } from "@/components/quick-add-modal";
import { MEDIA_SEARCH_FILTERS, requestMediaSearch } from "@/components/media-search-panel";

type MediaTypeFilter = Exclude<(typeof MEDIA_SEARCH_FILTERS)[number]["value"], undefined>;

const normalizeMediaType = (type: string | undefined | null): string => {
  const t = (type || "").toLowerCase().trim();
  if (t === "tv" || t === "tv show" || t === "tv_show" || t === "tvshow" || t === "series" || t === "television") return "tv";
  if (t === "book" || t === "book_series") return "book";
  if (t === "podcast") return "podcast";
  if (t === "music" || t === "album" || t === "song") return "music";
  if (t === "youtube") return "youtube";
  if (t === "game" || t === "gaming") return "game";
  return "movie";
};

const formatTypeLabel = (type: string, seriesCount?: number, subtype?: string): string => {
  if (type === 'youtube' && subtype === 'channel') return 'YouTube channel';
  if (type === 'book_series') return seriesCount ? `${seriesCount}-book series` : 'book series';
  if (type === 'tv' || type === 'tv_show') return 'TV show';
  if (type === 'youtube') return 'YouTube';
  if (type === 'game' || type === 'gaming') return 'Game';
  return type;
};

// Detect series name from title patterns like "X and the Y" → series "X"
const inferSeries = (title: string): string | null => {
  const andThe = /^(.+?)\s+and\s+the\s+/i.exec(title);
  if (andThe) {
    const candidate = andThe[1].trim();
    if (candidate.split(/\s+/).length <= 4) return candidate;
  }
  return null;
};

// Limit same-type results so mixed media shows up (max 2 per type in first 6)
const diversifyResults = (results: any[]): any[] => {
  const MAX_PER_TYPE = 2;
  const typeCounts: Record<string, number> = {};
  const primary: any[] = [];
  const overflow: any[] = [];
  for (const r of results) {
    const t = r.type === 'book_series' ? 'book' : (r.type || 'other');
    typeCounts[t] = (typeCounts[t] || 0) + 1;
    if (typeCounts[t] <= MAX_PER_TYPE) primary.push(r);
    else overflow.push(r);
  }
  return [...primary, ...overflow].slice(0, 6);
};

interface MediaSearchBarProps {
  session: any;
  placeholder?: string;
}

export function MediaSearchBar({
  session,
  placeholder = "Search something to track, rate, or talk about",
}: MediaSearchBarProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [mediaTypeFilter, setMediaTypeFilter] = useState<MediaTypeFilter | undefined>();

  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddMedia, setQuickAddMedia] = useState<any>(null);

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [composerMedia, setComposerMedia] = useState<any>(null);

  const searchIdRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);

  const clear = () => { searchAbortRef.current?.abort(); setQuery(""); setResults([]); };

  useEffect(() => {
    searchAbortRef.current?.abort();
    const currentId = ++searchIdRef.current;
    const timer = setTimeout(async () => {
      if (!query.trim() || !session?.access_token) {
        setResults([]);
        setIsSearching(false);
        return;
      }
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setIsSearching(true);
      try {
        const searched = await requestMediaSearch({
          query,
          type: mediaTypeFilter,
          bearer: session.access_token,
          signal: controller.signal,
        });
        if (currentId !== searchIdRef.current) return;
        setResults(searched);
      } catch (error) {
        if (controller.signal.aborted) return;
        if (currentId !== searchIdRef.current) return;
        setResults([]);
      } finally {
        if (currentId === searchIdRef.current) setIsSearching(false);
      }
    }, 200);
    return () => { clearTimeout(timer); searchAbortRef.current?.abort(); };
  }, [query, session?.access_token, mediaTypeFilter]);

  const displayResults = diversifyResults(results);

  return (
    <>
      <div className="relative">
        <div className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-white/[0.12] border border-white/20 focus-within:border-purple-400/60 transition-colors">
          {isSearching
            ? <div className="w-[18px] h-[18px] border-2 border-purple-300/60 border-t-transparent rounded-full animate-spin shrink-0" />
            : <SearchPlusIcon size={18} className="text-purple-300/80 shrink-0" />
          }
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            className="flex-1 bg-transparent text-white placeholder-white/50 text-sm outline-none"
          />
          {query && (
            <button onClick={clear} className="shrink-0">
              <X size={16} className="text-white/40" />
            </button>
          )}
        </div>
        <div className="flex gap-1.5 overflow-x-auto scrollbar-hide py-2" aria-label="Filter media type" data-testid="media-search-type-filters">
          {MEDIA_SEARCH_FILTERS.map(({ label, value }) => (
            <button
              type="button"
              key={label}
              aria-pressed={mediaTypeFilter === value}
              onClick={() => setMediaTypeFilter(value)}
              className={`shrink-0 rounded-xl border px-2.5 py-1 text-xs font-medium ${mediaTypeFilter === value ? "border-purple-400 bg-purple-600 text-white" : "border-white/20 bg-white/10 text-white/80"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {displayResults.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-2 rounded-2xl bg-[#1a1a2e] border border-white/10 shadow-2xl z-50 overflow-hidden max-h-96 overflow-y-auto">
            <p className="text-xs font-semibold text-white/40 uppercase tracking-wider px-4 pt-3 pb-1">Results</p>
            {displayResults.map((result, index) => {
              const poster = result.poster_url || result.image_url || result.image || result.poster_path || result.poster || '';
              const seriesLabel = result.series || inferSeries(result.title);
              const isChannel = result.media_subtype === 'channel';
              const mediaObj = {
                title: result.title,
                mediaType: result.type || "movie",
                mediaSubtype: result.media_subtype || undefined,
                externalId: result.external_id || result.id,
                externalSource: result.external_source || "tmdb",
                imageUrl: poster || "",
                matchedSeasonNumber: typeof result.matched_season_number === "number" ? result.matched_season_number : undefined,
              };
              return (
                <div
                  key={`${result.external_id || result.id}-${index}`}
                  className="flex items-start gap-2 px-3 py-2.5 hover:bg-white/[0.05] transition-colors border-b border-white/[0.04] last:border-0"
                >
                  <Link
                    href={`/media/${normalizeMediaType(result.type)}/${result.external_source || "tmdb"}/${result.external_id || result.id}`}
                    className="flex items-start gap-3 flex-1 min-w-0"
                    onClick={clear}
                  >
                    {poster || result.type === "book"
                      ? <BookArtworkImage src={poster} alt={result.title} coverAuthor={result.creator} fallbackWhenMissing={result.type === "book"} className={isChannel ? "w-10 h-10 object-cover rounded-full shrink-0 mt-1" : "w-10 h-14 object-cover rounded shrink-0"} onError={(e) => { e.currentTarget.style.display = "none"; }} />
                      : <div className={isChannel ? "w-10 h-10 bg-white/10 rounded-full shrink-0 mt-1 flex items-center justify-center" : "w-10 h-14 bg-white/10 rounded shrink-0 flex items-center justify-center"}><Film size={14} className="text-white/30" /></div>
                    }
                    <div className="flex-1 min-w-0 pt-0.5">
                      <p className="font-semibold text-white text-sm line-clamp-2 leading-snug">{result.title}</p>
                      <p className="text-xs text-white/50 mt-0.5 capitalize">
                        {formatTypeLabel(result.type, result.series_count, result.media_subtype)}{result.year ? ` • ${result.year}` : ""}
                      </p>
                      {result.creator && result.creator !== 'Unknown Author' && (
                        <p className="text-xs text-white/40 truncate">{result.creator}</p>
                      )}
                      {result.type === 'tv' && typeof result.matched_season_number === 'number' && (
                        <span className="inline-block text-[10px] font-medium bg-purple-500/25 text-purple-200 border border-purple-400/40 px-2 py-0.5 rounded-full mt-1 max-w-[180px] truncate">
                          {formatSeasonLabel(result.matched_season_number, result.matched_season_name)}
                        </span>
                      )}
                      {result.type === 'book_series' && result.series_count > 0 && (
                        <span className="inline-block text-[10px] font-medium bg-purple-500/30 text-purple-200 border border-purple-400/40 px-1.5 py-0.5 rounded-full mt-1">📚 {result.series_count} books</span>
                      )}
                      {result.type === 'book' && seriesLabel && (
                        <span className="inline-block text-[10px] font-medium bg-purple-500/20 text-purple-300 border border-purple-500/30 px-1.5 py-0.5 rounded-full mt-1 max-w-[140px] truncate">📚 {seriesLabel}</span>
                      )}
                    </div>
                  </Link>

                  <div className="flex items-center gap-1.5 shrink-0 mt-1">
                    <button
                      onClick={() => { clear(); setQuickAddMedia(mediaObj); setIsQuickAddOpen(true); }}
                      className="w-9 h-9 rounded-full bg-purple-600 hover:bg-purple-700 flex items-center justify-center transition-colors"
                    >
                      <Plus size={18} className="text-white" />
                    </button>
                    <button
                      onClick={() => { clear(); setComposerMedia(mediaObj); setIsComposerOpen(true); }}
                      className="w-9 h-9 rounded-full bg-gradient-to-r from-orange-500 to-pink-500 hover:from-orange-600 hover:to-pink-600 flex items-center justify-center transition-colors relative"
                    >
                      <MessageSquarePlus size={15} className="text-white" />
                      <Star size={9} className="absolute -top-0.5 -right-0.5 fill-yellow-300 text-yellow-300" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <QuickAddListSheet
        isOpen={isQuickAddOpen}
        onClose={() => { setIsQuickAddOpen(false); setQuickAddMedia(null); }}
        media={quickAddMedia}
      />

      <QuickAddModal
        isOpen={isComposerOpen}
        onClose={() => { setIsComposerOpen(false); setComposerMedia(null); }}
        initialPostType="review"
        preSelectedMedia={composerMedia}
        skipToComposer={!!composerMedia}
        searchToCompose={!composerMedia}
      />
    </>
  );
}
