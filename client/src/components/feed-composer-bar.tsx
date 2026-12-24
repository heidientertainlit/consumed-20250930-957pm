import FollowCreatorsCard from "@/components/follow-creators-card";
import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { Plus, Star, X, Search, Loader2, ArrowLeft, ArrowRight, MessageSquarePlus, ChevronRight, Upload, ListOrdered } from "lucide-react";
import CreateRankDialog from "@/components/create-rank-dialog";
import MediaSearchPanel from "@/components/media-search-panel";
import { BookArtworkImage, isBookArtworkType } from "@/components/book-artwork-image";
import { formatSeasonLabel } from "@/lib/tv-season-label";
import { supabase } from "@/lib/supabase";
import { StarRater } from "@/components/star-rater";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { QuickAddListSheet } from "@/components/quick-add-list-sheet";
import { showMediaAdded, deferReturnUntilFinishedReview } from "@/lib/media-added-confirmation";
import { QuickTrackSheet, type QuickTrackMedia } from "@/components/quick-track-sheet";
import Navigation from "@/components/navigation";
import { useLocation } from "wouter";
import RoomComposer, { DISCUSSION_TAGS } from "@/components/room-composer";
import { useTrendingContent } from "@/components/use-trending-content";
import { selectTrendingItems } from "@/components/trending-selection";
import { CurrentlyConsumingSection } from "@/components/currently-consuming-section";

type MediaFilter = "all" | "tv" | "movie" | "book" | "podcast" | "music" | "game" | "youtube";

// Composer tags — identical to the media-detail page composer: "Rate" (default
// when media is attached) plus the shared conversation tags.
const MEDIA_TAGS = [
  { label: "Rate", db: "rate", icon: Star, bg: "#fef9c3", fg: "#ca8a04" },
  ...DISCUSSION_TAGS,
];

const MEDIA_FILTERS: { id: MediaFilter; label: string }[] = [
  { id: "all",     label: "All" },
  { id: "tv",      label: "TV Shows" },
  { id: "movie",   label: "Movies" },
  { id: "book",    label: "Books" },
  { id: "podcast", label: "Podcasts" },
  { id: "music",   label: "Music" },
  { id: "youtube", label: "YouTube" },
  { id: "game",    label: "Games" },
];

function typeLabel(type: string) {
  if (type === "tv") return "TV Show";
  if (type === "movie") return "Movie";
  if (type === "book") return "Book";
  if (type === "book_series") return "Book Series";
  if (type === "podcast") return "Podcast";
  if (type === "music") return "Music";
  if (type === "game") return "Game";
  return type || "Media";
}

function mediaDetailPath(item: any): string | null {
  const type = item.type || item.media_type;
  const source = item.external_source || item.externalSource;
  const id = item.external_id || item.externalId;
  if (!type || !source || !id) return null;
  return `/media/${encodeURIComponent(type === "book_series" ? "book" : type)}/${encodeURIComponent(source === "openai" ? "openlibrary" : source)}/${encodeURIComponent(String(id))}`;
}

function inferSeries(title: string): string | null {
  const m = /^(.+?)\s+and\s+the\s+/i.exec(title);
  if (m) { const c = m[1].trim(); if (c.split(/\s+/).length <= 4) return c; }
  return null;
}

const SOURCE_COLORS: Record<string, string> = {
  'consumed':        'bg-purple-100 text-purple-700',
  'netflix':         'bg-violet-100 text-violet-700',
  'disney-plus':     'bg-indigo-100 text-indigo-700',
  'max':             'bg-blue-100 text-blue-700',
  'trending-tv':     'bg-violet-100 text-violet-700',
  'trending-movies': 'bg-indigo-100 text-indigo-700',
  'nyt':             'bg-fuchsia-100 text-fuchsia-700',
  'open-library':    'bg-purple-100 text-purple-700',
  'apple-music':     'bg-fuchsia-100 text-fuchsia-700',
  'apple-podcasts':  'bg-blue-100 text-blue-700',
};

function MediaCard({ item, onTrack, onViewDetails, light }: { item: any; onTrack: () => void; onRate?: () => void; onViewDetails?: () => void; light?: boolean }) {
  return (
    <div className="flex-shrink-0 w-[104px]">
      <div className="relative w-full rounded-xl overflow-hidden" style={{ height: '148px' }}>
        {onViewDetails ? (
          <button type="button" onClick={onViewDetails} aria-label={`View ${item.title} details`} className="block w-full h-full cursor-pointer">
            {item.image_url || isBookArtworkType(item.type || item.media_type)
              ? <BookArtworkImage src={item.image_url} alt="" coverTitle={item.title} coverAuthor={item.creator} fallbackWhenMissing={isBookArtworkType(item.type || item.media_type)} className="w-full h-full object-cover" />
              : <span className="w-full h-full flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.08)' }}>
                  <Search size={24} className="text-white/20" />
                </span>}
          </button>
        ) : item.image_url || isBookArtworkType(item.type || item.media_type)
          ? <BookArtworkImage src={item.image_url} alt={item.title} coverAuthor={item.creator} fallbackWhenMissing={isBookArtworkType(item.type || item.media_type)} className="w-full h-full object-cover" />
          : <div className="w-full h-full flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.08)' }}>
              <Search size={24} className="text-white/20" />
            </div>}
        {/* Gradient scrim so the add button is readable */}
        <div className="absolute inset-x-0 bottom-0 h-16 pointer-events-none" style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, transparent 100%)' }} />
        {/* Add button overlaid at poster bottom-right */}
        <button
          onClick={onTrack}
          aria-label={`Add ${item.title}`}
          className="absolute bottom-2 right-2 w-8 h-8 rounded-full flex items-center justify-center transition-all active:scale-90 border border-white/20"
          style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
        >
          <Plus size={16} className="text-white" />
        </button>
      </div>
      <p className={`text-xs font-semibold mt-2 leading-snug line-clamp-2 ${light ? 'text-gray-900' : 'text-white'}`}>{item.title}</p>
      <div className="flex items-center gap-1.5 mt-0.5">
        {item.source_label && (
          <span className={`text-[8px] font-semibold px-1.5 py-0.5 rounded-full ${SOURCE_COLORS[item.source_key] || 'bg-purple-100 text-purple-700'}`}>
            {item.source_label}
          </span>
        )}
        <span className={`text-[10px] ${light ? 'text-gray-500' : 'text-white/40'}`}>{typeLabel(item.type)}</span>
      </div>
      {item.friend_label && (
        <p className={`text-[10px] font-medium mt-0.5 truncate ${light ? 'text-purple-600' : 'text-purple-300'}`}>{item.friend_label}</p>
      )}
    </div>
  );
}

function MediaRow({
  item, onTrack, onRate, onViewDetails, light,
  seriesExpanded, seriesBooks, seriesLoading, onToggleSeries,
  onTrackBook, onRateBook, onViewBookDetails,
}: {
  item: any;
  onTrack: () => void;
  onRate: () => void;
  onViewDetails?: () => void;
  light?: boolean;
  seriesExpanded?: boolean;
  seriesBooks?: any[];
  seriesLoading?: boolean;
  onToggleSeries?: () => void;
  onTrackBook?: (book: any) => void;
  onRateBook?: (book: any) => void;
  onViewBookDetails?: (book: any) => void;
}) {
  const isSeries = item.type === "book_series";
  const seriesLabel = item.type === "book" ? (item.series || inferSeries(item.title)) : null;
  const seriesCount = item.series_count;

  return (
    <div>
      <div className="flex items-center gap-3.5 px-4 py-3.5">
        {onViewDetails ? (
          <button type="button" onClick={onViewDetails} aria-label={`View ${item.title} details`} className="rounded-lg flex-shrink-0 overflow-hidden cursor-pointer" style={{ height: '72px', width: '52px' }}>
            {item.type === "book"
              ? <BookArtworkImage src={item.image_url} alt={item.title} coverAuthor={item.creator} fallbackWhenMissing className="w-full h-full object-cover" />
              : item.image_url
              ? <img src={item.image_url} alt="" className="w-full h-full object-cover" />
              : <span className="w-full h-full flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.1)' }} />}
          </button>
        ) : item.type === "book"
          ? <BookArtworkImage src={item.image_url} alt={item.title} coverAuthor={item.creator} fallbackWhenMissing className="object-cover rounded-lg flex-shrink-0" style={{ height: '72px', width: '52px' }} />
          : item.image_url
          ? <img src={item.image_url} alt="" className="object-cover rounded-lg flex-shrink-0" style={{ height: '72px', width: '52px' }} />
          : <div className="rounded-lg flex-shrink-0" style={{ width: 52, height: 72, background: 'rgba(255,255,255,0.1)' }} />}
        <div className="flex-1 min-w-0" onClick={isSeries ? onToggleSeries : undefined} style={isSeries ? { cursor: 'pointer' } : {}}>
          <p className={`text-sm font-semibold leading-snug line-clamp-2 ${light ? 'text-gray-900' : 'text-white'}`}>{item.title}</p>
          <p className={`text-xs mt-1 ${light ? 'text-gray-500' : 'text-white/40'}`}>
            {typeLabel(item.type)}{item.year ? ` • ${item.year}` : ""}
            {item.creator && item.creator !== "Unknown Author" ? ` • ${item.creator}` : ""}
          </p>
          {isSeries && seriesCount > 0 && (
            <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-full mt-1.5 ${light ? 'bg-purple-100 text-purple-700 border border-purple-200' : 'bg-purple-500/30 text-purple-200 border border-purple-400/40'}`}>
              📚 {seriesCount} books {seriesExpanded ? "▲" : "▼"}
            </span>
          )}
          {seriesLabel && (
            <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-full mt-1.5 max-w-[140px] truncate ${light ? 'bg-purple-100 text-purple-700 border border-purple-200' : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'}`}>
              📚 {seriesLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button onClick={onTrack} aria-label={`Add ${item.title}`} className="w-10 h-10 rounded-full bg-purple-600 flex items-center justify-center transition-all active:scale-90">
            <Plus size={16} className="text-white" />
          </button>
          <button onClick={onRate} aria-label={`Rate ${item.title}`} className="w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-90 relative" style={{ background: 'linear-gradient(135deg, #f97316, #ec4899)' }}>
            <MessageSquarePlus size={15} className="text-white" />
            <Star size={7} className="absolute -top-0.5 -right-0.5 fill-yellow-300 text-yellow-300" />
          </button>
        </div>
      </div>

      {/* Expanded series books panel */}
      {isSeries && seriesExpanded && (
        <div className="mx-4 mb-3 rounded-xl overflow-hidden border border-purple-500/20" style={{ background: 'rgba(109,40,217,0.08)' }}>
          <div className="px-3 py-1.5 border-b border-purple-500/15">
            <span className={`text-[10px] font-semibold uppercase tracking-wider ${light ? 'text-purple-700' : 'text-purple-300'}`}>Books in this series</span>
          </div>
          {seriesLoading ? (
            <div className="px-4 py-3 flex items-center gap-2">
              <Loader2 size={12} className="text-purple-400 animate-spin" />
              <span className={`text-xs ${light ? 'text-gray-400' : 'text-white/40'}`}>Loading books…</span>
            </div>
          ) : !seriesBooks || seriesBooks.length === 0 ? (
            <p className={`px-4 py-3 text-xs ${light ? 'text-gray-400' : 'text-white/30'}`}>No individual books found.</p>
          ) : (
            seriesBooks.map((book: any, bIdx: number) => {
              const bPoster = book.poster_url || book.image_url || "";
              return (
                <div key={`${book.external_id}-b${bIdx}`} className="flex items-center gap-2.5 px-3 py-2 border-b border-purple-500/10 last:border-0">
                  {onViewBookDetails && mediaDetailPath({ ...book, type: "book", external_source: book.external_source || "openlibrary" }) ? (
                    <button type="button" onClick={() => onViewBookDetails(book)} aria-label={`View ${book.title} details`} className="w-8 h-11 rounded flex-shrink-0 overflow-hidden">
                      <BookArtworkImage src={bPoster} alt={book.title} coverAuthor={book.creator} fallbackWhenMissing className="w-full h-full object-cover" />
                    </button>
                  ) : <BookArtworkImage src={bPoster} alt={book.title} coverAuthor={book.creator} fallbackWhenMissing className="w-8 h-11 object-cover rounded flex-shrink-0" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
                  <div className="flex-1 min-w-0">
                    <p className={`text-xs font-medium line-clamp-2 leading-snug ${light ? 'text-gray-900' : 'text-white/90'}`}>{book.title}</p>
                    {book.year && <p className={`text-[10px] mt-0.5 ${light ? 'text-gray-400' : 'text-white/30'}`}>{book.year}</p>}
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button onClick={() => onTrackBook?.(book)} className="w-7 h-7 rounded-full bg-purple-600 flex items-center justify-center active:scale-90 transition-all">
                      <Plus size={12} className="text-white" />
                    </button>
                    <button onClick={() => onRateBook?.(book)} className="w-7 h-7 rounded-full flex items-center justify-center active:scale-90 transition-all relative" style={{ background: 'linear-gradient(135deg, #f97316, #ec4899)' }}>
                      <MessageSquarePlus size={11} className="text-white" />
                      <Star size={5} className="absolute -top-0.5 -right-0.5 fill-yellow-300 text-yellow-300" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export default function FeedComposerBar({
  pageMode = false,
  startExpanded = false,
  requireMedia = false,
  initialAttachedMedia,
  postAddFollowUp = false,
  onExternalClose,
  onReturnToNow,
}: {
  pageMode?: boolean;
  startExpanded?: boolean;
  /** Say Something requires a title attachment, but never a tracking action. */
  requireMedia?: boolean;
  /** Media already saved to the library, attached for a conversation-only follow-up. */
  initialAttachedMedia?: any;
  /** Locks the saved attachment and adds the lightweight spoiler/dismiss controls. */
  postAddFollowUp?: boolean;
  onExternalClose?: () => void;
  onReturnToNow?: () => void;
}) {
  const { session } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const [isOpen, setIsOpen] = useState(pageMode || startExpanded);
  const PLACEHOLDERS = ["Your take...", "Thoughts?", "What's your next move?"];
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setPlaceholderIdx(i => (i + 1) % PLACEHOLDERS.length), 9000);
    return () => clearInterval(t);
  }, []);
  const [showMediaSearch, setShowMediaSearch] = useState(pageMode);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [searchSlideIn, setSearchSlideIn] = useState(pageMode);
  const [inlineSearchOpen, setInlineSearchOpen] = useState(false);
  const [createRankOpen, setCreateRankOpen] = useState(false);
  const [ratingValue, setRatingValue] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [selectedMedia, setSelectedMedia] = useState<any>(() => initialAttachedMedia ? {
    ...initialAttachedMedia,
    image_url: initialAttachedMedia.image_url || initialAttachedMedia.image || "",
  } : null);
  const [trackSheetMedia, setTrackSheetMedia] = useState<QuickTrackMedia | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const postingRef = useRef(false);
  const [containsSpoilers, setContainsSpoilers] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("all");
  const [correctedQuery, setCorrectedQuery] = useState<string | null>(null);
  // Season/episode picker (TV only, optional)
  const [seasons, setSeasons] = useState<any[]>([]);
  const [episodes, setEpisodes] = useState<any[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<number | null>(null);
  const [selectedEpisode, setSelectedEpisode] = useState<number | null>(null);
  const [isLoadingSeasons, setIsLoadingSeasons] = useState(false);
  const [isLoadingEpisodes, setIsLoadingEpisodes] = useState(false);
  const seasonsReqId = useRef(0);
  const episodesReqId = useRef(0);
  const [recommendedItems, setRecommendedItems] = useState<any[]>([]);
  const [friendsConsumingItems, setFriendsConsumingItems] = useState<any[]>([]);
  const [friendRecItems, setFriendRecItems] = useState<any[]>([]);
  const [wantToItems, setWantToItems] = useState<any[]>([]);
  const [quickAddMedia, setQuickAddMedia] = useState<any>(null);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);

  const [expandedSeriesId, setExpandedSeriesId] = useState<string | null>(null);
  const [seriesBooksMap, setSeriesBooksMap] = useState<Record<string, any[]>>({});
  const [loadingSeriesId, setLoadingSeriesId] = useState<string | null>(null);
  const [seriesBulkTarget, setSeriesBulkTarget] = useState<any | null>(null);
  const [seriesBulkStep, setSeriesBulkStep] = useState<'choice' | 'pick-list'>('choice');
  const [seriesBulkAdding, setSeriesBulkAdding] = useState(false);
  const [seriesUserLists, setSeriesUserLists] = useState<any[]>([]);
  const [seriesUserListsLoading, setSeriesUserListsLoading] = useState(false);
  const { data: trendingContent = [], isLoading: trendingLoading, isError: trendingError, refetch: refetchTrending } = useTrendingContent(showMediaSearch);
  // Preserve browse size and media variety even with a larger streaming pool.
  const trendingItems = selectTrendingItems(trendingContent, "all").map(item => ({
    ...item,
    type: item.media_type,
    external_id: item.external_id,
  }));

  const fetchSeriesBooks = async (seriesTitle: string, seriesId: string, author?: string): Promise<any[]> => {
    if (seriesBooksMap[seriesId]) return seriesBooksMap[seriesId];
    setLoadingSeriesId(seriesId);
    try {
      const params = new URLSearchParams({ q: seriesTitle, limit: '12', fields: 'title,author_name,first_publish_year,cover_i,key' });
      if (author && author !== 'Unknown Author') params.set('author', author);
      const resp = await fetch(`https://openlibrary.org/search.json?${params.toString()}`);
      if (resp.ok) {
        const data = await resp.json();
        const seen = new Set<string>();
        const books = (data.docs || [])
          .filter((d: any) => d.key && d.title)
          .filter((d: any) => { if (seen.has(d.key)) return false; seen.add(d.key); return true; })
          .slice(0, 8)
          .map((d: any) => ({
            title: d.title, type: 'book',
            creator: d.author_name?.[0] || author || '',
            poster_url: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '',
            external_id: d.key.replace('/works/', ''),
            external_source: 'openlibrary',
            year: d.first_publish_year ? String(d.first_publish_year) : '',
          }));
        setSeriesBooksMap(prev => ({ ...prev, [seriesId]: books }));
        return books;
      }
    } catch (_) {}
    finally { setLoadingSeriesId(null); }
    return [];
  };

  const toggleSeries = (r: any) => {
    const sid = r.external_id;
    if (expandedSeriesId === sid) { setExpandedSeriesId(null); return; }
    setExpandedSeriesId(sid);
    fetchSeriesBooks(r.title, sid, r.creator);
  };

  const openSeriesBulkAdd = (r: any) => {
    setSeriesBulkTarget(r);
    setSeriesBulkStep('choice');
  };

  const fetchUserListsForSeries = async () => {
    if (!session?.access_token) return;
    setSeriesUserListsLoading(true);
    try {
      const url = import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co";
      const res = await fetch(`${url}/functions/v1/get-user-lists-with-media`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const systemNames = ['Want To', 'Currently', 'Finished', 'Did Not Finish', 'Favorites'];
        const lists = (data.lists || []).filter((l: any) =>
          systemNames.some(n => l.title?.startsWith(n))
        );
        setSeriesUserLists(lists.length ? lists : (data.lists || []).slice(0, 5));
      }
    } catch (_) {}
    finally { setSeriesUserListsLoading(false); }
  };

  const bulkAddSeries = async (listId: string, listTitle: string) => {
    if (!seriesBulkTarget || !session?.access_token) return;
    setSeriesBulkAdding(true);
    try {
      const sid = seriesBulkTarget.external_id;
      const books = await fetchSeriesBooks(seriesBulkTarget.title, sid, seriesBulkTarget.creator);
      if (!books.length) {
        toast({ title: "Couldn't load books for this series", variant: "destructive" });
        return;
      }
      const url = import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co";
      for (const book of books) {
        const response = await fetch(`${url}/functions/v1/add-media-to-list`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            list_id: listId,
            media_title: book.title,
            media_type: 'book',
            media_creator: book.creator || seriesBulkTarget.creator || '',
            media_image_url: book.poster_url || '',
            media_external_id: book.external_id,
            media_external_source: book.external_source || 'openlibrary',
            series_name: seriesBulkTarget.title,
            skip_social_post: true,
          }),
        });
        if (!response.ok) throw new Error("Couldn't add every book in the series");
      }
      showMediaAdded({ count: books.length, title: seriesBulkTarget.title, listName: listTitle });
      setSeriesBulkTarget(null);
      onReturnToNow?.();
    } catch (_) {
      toast({ title: "Something went wrong", variant: "destructive" });
    } finally {
      setSeriesBulkAdding(false);
    }
  };

  const searchReqId = useRef(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recommendedScrollRef = useRef<HTMLDivElement>(null);


  useEffect(() => {
    if (showMediaSearch && searchInputRef.current) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [isOpen, showMediaSearch]);

  useEffect(() => {
    if (!searchQuery.trim()) { setSearchResults([]); return; }
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(async () => {
      if (!session?.access_token) return;
      const reqId = ++searchReqId.current;
      setIsSearching(true);
      setCorrectedQuery(null);
      const url = import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co";
      const runSearch = async (q: string): Promise<any[]> => {
        const res = await fetch(`${url}/functions/v1/media-search`, {
          method: "POST",
          headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ query: q, type: mediaFilter === "all" ? undefined : mediaFilter, include_book_series: true }),
        });
        if (!res.ok) return [];
        const data = await res.json();
        return (data.results || []).slice(0, 10).map((r: any) => ({
          ...r,
          image_url: r.image_url || r.poster_url || r.image || "",
        }));
      };
      const matchesFilter = (r: any) =>
        mediaFilter === "all" || r.type === mediaFilter || (mediaFilter === "book" && r.type === "book_series");
      try {
        let results = await runSearch(searchQuery);
        // No visible results? Try a one-shot spelling correction and retry.
        if (results.filter(matchesFilter).length === 0 && searchQuery.trim().length >= 4) {
          try {
            const fixRes = await fetch(`${url}/functions/v1/spell-fix`, {
              method: "POST",
              headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
              body: JSON.stringify({ query: searchQuery, ...(mediaFilter !== "all" ? { type: mediaFilter } : {}) }),
            });
            const { corrected } = fixRes.ok ? await fixRes.json() : { corrected: null };
            if (corrected) {
              const retried = await runSearch(corrected);
              if (retried.filter(matchesFilter).length > 0 && reqId === searchReqId.current) {
                results = retried;
                setCorrectedQuery(corrected);
              }
            }
          } catch { /* best-effort */ }
        }
        if (reqId === searchReqId.current) setSearchResults(results);
      } catch {}
      finally { if (reqId === searchReqId.current) setIsSearching(false); }
    }, 350);
  }, [searchQuery, mediaFilter, session]);

  useEffect(() => {
    // Any media change invalidates prior season/episode state entirely.
    seasonsReqId.current++; episodesReqId.current++;
    setSeasons([]); setEpisodes([]);
    const matchedSeason =
      selectedMedia?.type === "tv" && typeof (selectedMedia as any).matched_season_number === "number"
        ? (selectedMedia as any).matched_season_number
        : null;
    setSelectedSeason(matchedSeason); setSelectedEpisode(null);
    setIsLoadingSeasons(false); setIsLoadingEpisodes(false);
    if (selectedMedia?.type === "tv" && selectedMedia.external_id) {
      fetchSeasons(selectedMedia.external_id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMedia]);

  useEffect(() => {
    // Drop any prior episode selection the moment the season changes.
    setEpisodes([]);
    setSelectedEpisode(null);
    if (selectedMedia?.type === "tv" && selectedMedia.external_id && selectedSeason !== null) {
      fetchEpisodes(selectedMedia.external_id, selectedSeason);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSeason]);

  const fetchSeasons = async (externalId: string) => {
    const reqId = ++seasonsReqId.current;
    setIsLoadingSeasons(true);
    const url = import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co";
    try {
      const res = await fetch(
        `${url}/functions/v1/get-media-details?source=tmdb&external_id=${externalId}&media_type=tv`,
        { headers: { Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` } },
      );
      if (reqId !== seasonsReqId.current) return;
      if (res.ok) {
        const data = await res.json();
        if (reqId !== seasonsReqId.current) return;
        setSeasons(data.seasons || []);
      }
    } catch (e) {
      console.error("Error fetching seasons:", e);
    } finally {
      if (reqId === seasonsReqId.current) setIsLoadingSeasons(false);
    }
  };

  const fetchEpisodes = async (externalId: string, seasonNum: number) => {
    const reqId = ++episodesReqId.current;
    setIsLoadingEpisodes(true);
    const url = import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co";
    try {
      const res = await fetch(
        `${url}/functions/v1/get-season-episodes?external_id=${externalId}&season=${seasonNum}`,
        { headers: { Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` } },
      );
      if (reqId !== episodesReqId.current) return;
      if (res.ok) {
        const data = await res.json();
        if (reqId !== episodesReqId.current) return;
        setEpisodes(data.episodes || []);
      }
    } catch (e) {
      console.error("Error fetching episodes:", e);
    } finally {
      if (reqId === episodesReqId.current) setIsLoadingEpisodes(false);
    }
  };

  const resetForm = (force = false) => {
    if (postAddFollowUp && postingRef.current && !force) return;
    setRatingValue(0);
    setHoverRating(0);
    if (!postAddFollowUp) setSelectedMedia(null);
    setContainsSpoilers(false);
    setPostError(null);
    setSearchQuery("");
    setSearchResults([]);
    setMediaFilter("all");
    setCorrectedQuery(null);
    setInlineSearchOpen(false);
    if (pageMode) {
      // In pageMode the composer IS the page; Cancel/backdrop returns to the
      // media browse instead of unmounting the portal to a blank /add page.
      setShowMediaSearch(true);
      setSearchSlideIn(true);
      return;
    }
    setShowMediaSearch(false);
    setIsOpen(false);
    if (startExpanded) onExternalClose?.();
  };

  useEffect(() => {
    if (!showMediaSearch) return;
    requestAnimationFrame(() => setSearchSlideIn(true));

    const userId = session?.user?.id;
    if (!userId) return;

    supabase
      .from("list_items")
      .select("title, media_type, image_url, external_id, external_source, creator")
      .eq("user_id", userId)
      .not("image_url", "is", null)
      .order("created_at", { ascending: false })
      .limit(10)
      .then(({ data }) => {
        if (data) setRecommendedItems(
          data.filter(r => r.image_url).map(r => ({
            title: r.title, type: r.media_type, image_url: r.image_url,
            external_id: r.external_id, external_source: r.external_source, creator: r.creator,
          }))
        );
      });

    // Friends are consuming — recent items from friends' "Currently" lists
    (async () => {
      try {
        const { data: friendships } = await supabase
          .from('friendships')
          .select('user_id, friend_id')
          .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
          .eq('status', 'accepted');
        if (!friendships?.length) return;
        const friendIds = [...new Set(friendships.map((f: any) =>
          f.user_id === userId ? f.friend_id : f.user_id
        ).filter((id: string) => id !== userId))];
        if (!friendIds.length) return;

        const [{ data: usersData }, { data: listsData }] = await Promise.all([
          supabase.from('public_user_profiles').select('id, user_name').in('id', friendIds),
          supabase.from('lists').select('id, user_id').in('user_id', friendIds).ilike('title', 'Currently%'),
        ]);
        if (!listsData?.length) return;
        const nameMap: Record<string, string> = {};
        usersData?.forEach((u: any) => { nameMap[u.id] = u.user_name || 'A friend'; });
        const listToUser: Record<string, string> = {};
        listsData.forEach((l: any) => { listToUser[l.id] = l.user_id; });

        const { data: items } = await supabase
          .from('list_items')
          .select('title, media_type, image_url, external_id, external_source, creator, list_id, created_at')
          .in('list_id', listsData.map((l: any) => l.id))
          .not('image_url', 'is', null)
          .order('created_at', { ascending: false })
          .limit(25);
        if (!items?.length) return;

        const seen = new Set<string>();
        setFriendsConsumingItems(
          items
            .filter((r: any) => r.image_url)
            .filter((r: any) => {
              const key = `${r.external_source}:${r.external_id}:${r.title}`;
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            })
            .slice(0, 15)
            .map((r: any) => ({
              title: r.title, type: r.media_type, image_url: r.image_url,
              external_id: r.external_id, external_source: r.external_source, creator: r.creator,
              friend_label: `@${nameMap[listToUser[r.list_id]] || 'friend'}`,
            }))
        );
      } catch (_) {}
    })();

    // From your Want To list(s) — a reminder of what you said you wanted
    (async () => {
      try {
        const { data: wantLists } = await supabase
          .from('lists')
          .select('id')
          .eq('user_id', userId)
          .ilike('title', 'Want%');
        if (!wantLists?.length) return;

        const { data: items } = await supabase
          .from('list_items')
          .select('title, media_type, image_url, external_id, external_source, creator')
          .in('list_id', wantLists.map((l: any) => l.id))
          .not('image_url', 'is', null)
          .order('created_at', { ascending: false })
          .limit(15);
        if (!items?.length) return;

        setWantToItems(
          items.filter((r: any) => r.image_url).map((r: any) => ({
            title: r.title, type: r.media_type, image_url: r.image_url,
            external_id: r.external_id, external_source: r.external_source, creator: r.creator,
          }))
        );
      } catch (_) {}
    })();

    // Recommended by Friends — recommendation notifications with media metadata
    (async () => {
      try {
        const { data: recs } = await supabase
          .from('notifications')
          .select('metadata, triggered_by_user_id, created_at')
          .eq('user_id', userId)
          .eq('type', 'recommendation')
          .not('metadata', 'is', null)
          .order('created_at', { ascending: false })
          .limit(25);
        if (!recs?.length) return;

        const senderIds = [...new Set(recs.map((r: any) => r.triggered_by_user_id).filter(Boolean))];
        const nameMap: Record<string, string> = {};
        if (senderIds.length) {
          const { data: senders } = await supabase.from('public_user_profiles').select('id, user_name').in('id', senderIds);
          senders?.forEach((u: any) => { nameMap[u.id] = u.user_name || 'A friend'; });
        }

        const seen = new Set<string>();
        setFriendRecItems(
          recs
            .filter((r: any) => r.metadata?.image_url && r.metadata?.title)
            .filter((r: any) => {
              const m = r.metadata;
              const key = `${m.external_source}:${m.external_id}:${m.title}`;
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            })
            .slice(0, 15)
            .map((r: any) => ({
              title: r.metadata.title, type: r.metadata.type, image_url: r.metadata.image_url,
              external_id: r.metadata.external_id, external_source: r.metadata.external_source,
              creator: r.metadata.creator,
              friend_label: `@${nameMap[r.triggered_by_user_id] || 'friend'}`,
            }))
        );
      } catch (_) {}
    })();
  }, [showMediaSearch, session]);

  const closeMediaSearch = () => {
    if (pageMode) {
      window.history.back();
      return;
    }
    setSearchSlideIn(false);
    setTimeout(() => {
      setShowMediaSearch(false);
      setSearchQuery("");
      setSearchResults([]);
      setMediaFilter("all");
    }, 260);
  };

  const selectMedia = (media: any) => {
    // A new title cannot inherit the previous title's season or episode.
    // Clear synchronously as well as in the selectedMedia effect below so a
    // quick submit cannot race the state reset.
    setSeasons([]);
    setEpisodes([]);
    setSelectedSeason(null);
    setSelectedEpisode(null);
    setSelectedMedia(media);
    // In pageMode the search layer covers the composer card. Slide it away to
    // reveal the composer instead of navigating back off the /add page.
    setSearchSlideIn(false);
    setTimeout(() => {
      setShowMediaSearch(false);
      setSearchQuery("");
      setSearchResults([]);
      setMediaFilter("all");
    }, 260);
  };

  const rateMedia = (media: any) => {
    // Share-a-take still attaches media to its text composer. On /add the
    // orange action uses the exact same dialog/save path as Now and app search.
    if (!pageMode) {
      selectMedia(media);
      return;
    }
    setTrackSheetMedia({
      ...media,
      type: media.type === "book_series" ? "book" : media.type,
      image: media.image || media.image_url || media.poster_url || "",
      external_source: media.external_source === "openai"
        ? "openlibrary" : (media.external_source || "tmdb"),
    });
  };

  const posterDetailsAction = (media: any) => {
    const path = pageMode ? mediaDetailPath(media) : null;
    return path ? () => setLocation(path) : undefined;
  };

  const buildMediaFields = () => selectedMedia ? {
    media_title: selectedMedia.title,
    media_type: (selectedMedia.type || selectedMedia.mediaType) === 'book_series' ? 'book' : (selectedMedia.type || selectedMedia.mediaType),
    media_creator: selectedMedia.creator || selectedMedia.author || selectedMedia.artist,
    media_image_url: selectedMedia.image_url || selectedMedia.poster_url || selectedMedia.image,
    media_external_id: selectedMedia.external_id || selectedMedia.id,
    media_external_source: selectedMedia.external_source || selectedMedia.source || "tmdb",
    media_season_number: selectedMedia.type === "tv" ? selectedSeason ?? undefined : undefined,
    media_episode_number: selectedMedia.type === "tv" ? selectedEpisode ?? undefined : undefined,
    media_episode_title:
      selectedMedia.type === "tv" && selectedEpisode !== null
        ? episodes.find((ep: any) => (ep.episodeNumber ?? ep.episode_number) === selectedEpisode)?.name || undefined
        : undefined,
    media_volume_number:
      (selectedMedia.type || selectedMedia.mediaType) === "book"
        ? selectedMedia.volume_number ?? undefined
        : undefined,
  } : {};

  const handleComposeSubmit = async ({ title, body, tag }: { title: string; body: string; tag: string }): Promise<boolean> => {
    if (postingRef.current) return false;
    const text = [title, body].map((s) => s.trim()).filter(Boolean).join("\n\n");
    if (requireMedia && (!selectedMedia || (!text && !(ratingValue > 0 && !postAddFollowUp)))) return false;
    postingRef.current = true;
    setIsPosting(true);
    setPostError(null);
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co";
    const postWithFreshToken = async (payload: Record<string, unknown>) => {
      const { data: { session: liveSession } } = await supabase.auth.getSession();
      let token = liveSession?.access_token || session?.access_token;
      if (!token) throw new Error("Please sign in again to post");
      const doPost = (authToken: string) =>
        fetch(`${supabaseUrl}/functions/v1/inline-post`, {
          method: "POST",
          headers: { Authorization: `Bearer ${authToken}`, "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      let res = await doPost(token);
      if (res.status === 401) {
        const { data: { session: refreshed } } = await supabase.auth.refreshSession();
        if (refreshed?.access_token) {
          res = await doPost(refreshed.access_token);
        }
      }
      return res;
    };
    try {
      if (tag === "rate" || (ratingValue > 0 && !postAddFollowUp)) {
        if (!selectedMedia) {
          toast({ title: "Pick something to rate first", variant: "destructive" });
          setIsPosting(false);
          return false;
        }
        const res = await postWithFreshToken({
          content: text || null,
          type: "rate-review",
          rating: ratingValue > 0 ? ratingValue : undefined,
          visibility: "public",
          contains_spoilers: containsSpoilers,
          ...buildMediaFields(),
        });
        if (!res.ok) throw new Error("Failed to post review");
      } else {
        // Conversation tags (discussion / take / theory / question) — a text post.
        // Store the chosen tag as the post_type so it can be shown on the card.
        if (ratingValue > 0 && !selectedMedia) {
          toast({ title: "Add media to attach your rating", description: "Tap Add media to pick what you're rating.", variant: "destructive" });
          setIsPosting(false);
          return false;
        }
        if (!text) { setIsPosting(false); return false; }
        const res = await postWithFreshToken({
          content: text,
          type: tag || "thought",
          visibility: "public",
          contains_spoilers: containsSpoilers,
          ...buildMediaFields(),
        });
        if (!res.ok) throw new Error("Failed to post");
      }
      setTimeout(() => queryClient.refetchQueries({ queryKey: ["social-feed"] }), 800);
      setRatingValue(0);
      setHoverRating(0);
      resetForm(true);
      // The post-add follow-up shows its own card when it closes.
      if (!postAddFollowUp) {
        showMediaAdded({ title: selectedMedia?.title, listName: "Posted", media: selectedMedia, rating: ratingValue });
      }
      return true;
    } catch (err: any) {
      if (postAddFollowUp) setPostError(err.message || "Something went wrong. Please try again.");
      else toast({ title: "Something went wrong", description: err.message || "Please try again.", variant: "destructive" });
      return false;
    } finally {
      postingRef.current = false;
      setIsPosting(false);
    }
  };

  const spoilerCheckbox = (
    <label className={`inline-flex items-center gap-2 text-xs text-gray-600 ${postAddFollowUp ? "mr-auto" : "w-full"}`}>
      <input
        type="checkbox"
        checked={containsSpoilers}
        onChange={(event) => setContainsSpoilers(event.target.checked)}
        disabled={isPosting}
        className="h-4 w-4 rounded border-gray-300 accent-purple-600"
      />
      Contains spoilers
    </label>
  );

  const mediaAndScopeControls = (
    <>
      {/* Selected media chip */}
      {selectedMedia && (
        <div className={`mb-2 flex items-center gap-2 rounded-2xl p-2 ${postAddFollowUp ? "bg-white" : "bg-white border border-gray-200 shadow-sm"}`}>
          {(selectedMedia.image_url || isBookArtworkType(selectedMedia.type)) && (
            <BookArtworkImage src={selectedMedia.image_url} alt="" coverTitle={selectedMedia.title} coverAuthor={selectedMedia.creator} fallbackWhenMissing={isBookArtworkType(selectedMedia.type)} className="w-8 h-11 object-cover rounded flex-shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-gray-800 truncate">{selectedMedia.title}</p>
            <p className="text-[10px] text-gray-400">{typeLabel(selectedMedia.type)}{selectedMedia.year ? ` · ${selectedMedia.year}` : ""}</p>
          </div>
          {!postAddFollowUp && (
            <button onClick={() => { setSelectedMedia(null); setRatingValue(0); }} className="text-gray-300 hover:text-red-400 p-1">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Season / episode pills (TV only, optional) */}
      {selectedMedia?.type === "tv" && (isLoadingSeasons || seasons.length > 0) && (
        <div className={`mb-2 space-y-1.5 ${postAddFollowUp ? "" : "mx-3"}`}>
          {isLoadingSeasons ? (
            <div className="flex items-center gap-2 text-xs text-gray-400 py-1">
              <Loader2 className="animate-spin" size={12} /> Loading seasons…
            </div>
          ) : (
            <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
              <button type="button" onClick={() => setSelectedSeason(null)}
                className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${selectedSeason === null ? (postAddFollowUp ? "bg-purple-600 border-purple-600 text-white" : "bg-purple-100 border-purple-200 text-purple-700") : (postAddFollowUp ? "bg-white border-gray-200 text-gray-600" : "bg-stone-50 border-gray-200 text-gray-500")}`}>
                Whole series
              </button>
              {seasons.map((se: any) => {
                const n = se.seasonNumber ?? se.season_number;
                const label = formatSeasonLabel(n, se.name);
                return (
                  <button key={n} type="button" onClick={() => setSelectedSeason(selectedSeason === n ? null : n)}
                    ref={(el) => {
                      if (el && selectedSeason === n) {
                        el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
                      }
                    }}
                    title={label}
                    className={`shrink-0 max-w-[200px] truncate px-3 py-1 rounded-full text-xs font-medium border transition-colors ${selectedSeason === n ? (postAddFollowUp ? "bg-purple-600 border-purple-600 text-white" : "bg-purple-100 border-purple-200 text-purple-700") : (postAddFollowUp ? "bg-white border-gray-200 text-gray-600" : "bg-stone-50 border-gray-200 text-gray-500")}`}>
                    {label}
                  </button>
                );
              })}
            </div>
          )}
          {selectedSeason !== null && (
            <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
              {isLoadingEpisodes ? (
                <div className="flex items-center gap-2 text-xs text-gray-400 py-1">
                  <Loader2 className="animate-spin" size={12} /> Loading episodes…
                </div>
              ) : (
                <>
                  <button type="button" onClick={() => setSelectedEpisode(null)}
                    className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${selectedEpisode === null ? (postAddFollowUp ? "bg-purple-100 border-purple-300 text-purple-700" : "bg-purple-100 border-purple-200 text-purple-700") : (postAddFollowUp ? "bg-white border-gray-200 text-gray-600" : "bg-stone-50 border-gray-200 text-gray-500")}`}>
                    All episodes
                  </button>
                  {episodes.map((ep: any) => {
                    const n = ep.episodeNumber ?? ep.episode_number;
                    return (
                      <button key={n} type="button" onClick={() => setSelectedEpisode(selectedEpisode === n ? null : n)}
                        title={ep.name || undefined}
                        className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${selectedEpisode === n ? (postAddFollowUp ? "bg-purple-100 border-purple-300 text-purple-700" : "bg-purple-100 border-purple-200 text-purple-700") : (postAddFollowUp ? "bg-white border-gray-200 text-gray-600" : "bg-stone-50 border-gray-200 text-gray-500")}`}>
                        Ep {n}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );

  return (
    <>
      {/* Collapsed trigger — hidden when opened externally via startExpanded, and in
          pageMode where the composer IS the full page (no stray bar behind it) */}
      {!startExpanded && !pageMode && (
        <button
          onClick={() => setIsOpen(true)}
          className="w-full rounded-2xl bg-white border border-gray-200 shadow-sm px-4 py-3 flex items-center gap-3 text-left active:scale-[0.98] transition-transform"
        >
          <div className="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center flex-shrink-0">
            <Plus className="w-4 h-4 text-white" />
          </div>
          <span key={placeholderIdx} className="text-gray-400 text-sm flex-1 animate-in fade-in duration-500">{PLACEHOLDERS[placeholderIdx]}</span>
        </button>
      )}

      {isOpen && !createRankOpen && createPortal(
        <div className={`fixed inset-0 z-[99999] ${pageMode ? "flex flex-col" : ""}`}>
          {pageMode && (
            <div className="relative z-10 shrink-0">
              <Navigation inline roomyTopBar />
            </div>
          )}
          {/* Dimmed backdrop */}
          <div className="absolute inset-0 bg-black/65" onClick={() => resetForm()} />

          {/* ── Composer card (matches the media-detail composer) ── */}
          <div
            className={`absolute left-4 right-4 ${postAddFollowUp ? "max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white shadow-xl" : ""}`}
            style={postAddFollowUp ? { top: "50%", transform: "translateY(-50%)", maxHeight: "calc(100dvh - 2rem)" } : { top: "16%" }}
            data-testid={postAddFollowUp ? "post-add-conversation-panel" : undefined}
          >
            <div className="flex items-center justify-end mb-2 px-1">
              <button
                onClick={() => resetForm()}
                disabled={postAddFollowUp && isPosting}
                aria-label="Close"
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors disabled:opacity-40 ${postAddFollowUp ? "bg-gray-100 hover:bg-gray-200" : "bg-white/10 hover:bg-white/20"}`}
              >
                <X size={18} className={postAddFollowUp ? "text-gray-600" : "text-white"} />
              </button>
            </div>

            {postAddFollowUp && (
              <div className="flex items-center justify-between gap-3 px-4 pb-3">
                <p data-testid="post-add-conversation-heading" className="text-sm font-semibold leading-snug text-gray-800">Want to say anything about it?</p>
                <button
                  type="button"
                  onClick={() => resetForm()}
                  disabled={isPosting}
                  className="shrink-0 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm font-semibold text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-40"
                >
                  Not now
                </button>
              </div>
            )}

            <div
              className={postAddFollowUp ? undefined : "max-h-[calc(84dvh-3rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white"}
              data-testid={postAddFollowUp ? undefined : "say-something-body"}
            >
            {!postAddFollowUp && mediaAndScopeControls}

            <RoomComposer
              key={requireMedia ? 'say-something' : selectedMedia ? (selectedMedia.external_id || selectedMedia.id || 'media') : 'none'}
              tags={MEDIA_TAGS}
              defaultTag={requireMedia ? 'discussion' : selectedMedia ? 'rate' : 'discussion'}
              bodyPlaceholder={postAddFollowUp ? "Say something..." : "What do you think?"}
              compactTags
              hideTitle
              hideTags
              bodyRows={postAddFollowUp ? 7 : 9}
              posting={isPosting}
              onSubmit={handleComposeSubmit}
              canSubmit={({ title, body }) => {
                const hasText = !!(title.trim() || body.trim());
                if (requireMedia) return !!selectedMedia && (hasText || (!postAddFollowUp && ratingValue > 0));
                if (selectedMedia) return hasText || ratingValue > 0;
                if (ratingValue > 0) return false;
                return hasText;
              }}
              footerExtra={requireMedia
                ? postAddFollowUp ? (
                  <>
                    {spoilerCheckbox}
                    {postError && <p role="alert" className="w-full text-xs text-red-600">{postError}</p>}
                  </>
                ) : selectedMedia
                  ? <><StarRater value={ratingValue} onChange={setRatingValue} />{spoilerCheckbox}</>
                  : <p className="text-xs text-gray-500">Attach media to share what’s on your mind.</p>
                : <><StarRater value={ratingValue} onChange={setRatingValue} />{spoilerCheckbox}</>}
              renderExtra={() => {
                return (
                  <>
                    {postAddFollowUp && mediaAndScopeControls}
                    {/* ── Add media + Create a Rank (inside the composer) ── */}
                    {!selectedMedia && !postAddFollowUp && (
                      <div className="mt-3">
                        {!inlineSearchOpen ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setInlineSearchOpen(true)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3.5 py-2 text-[13px] font-medium text-gray-900 hover:bg-gray-50 active:scale-[0.98] transition-all"
                            >
                              <Plus size={15} className="text-purple-600" /> Add Media
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!session?.access_token) {
                                  setLocation("/login");
                                  return;
                                }
                                setCreateRankOpen(true);
                              }}
                              data-testid="button-open-create-rank"
                              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3.5 py-2 text-[13px] font-medium text-gray-900 hover:bg-gray-50 active:scale-[0.98] transition-all"
                            >
                              <ListOrdered size={15} className="text-purple-600" /> Create a Rank
                            </button>
                          </div>
                        ) : (
                          <div className="rounded-xl border border-gray-200 overflow-hidden bg-white">
                            <div className="flex items-center justify-end px-2 pt-1.5">
                              <button
                                type="button"
                                onClick={() => setInlineSearchOpen(false)}
                                aria-label="Close search"
                                className="p-1 rounded-full hover:bg-gray-100"
                              >
                                <X size={15} className="text-gray-400" />
                              </button>
                            </div>
                            <div className="max-h-80 overflow-y-auto flex flex-col">
                              <MediaSearchPanel
                                onSelect={(r: any) => {
                                  const externalSource = r.external_source === 'openai' ? 'openlibrary' : (r.external_source || 'tmdb');
                                  selectMedia({ ...r, type: r.type, external_source: externalSource, image_url: r.image || r.image_url || r.poster_url || "" });
                                  setInlineSearchOpen(false);
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              }}
            />
            </div>
          </div>

          {/* ── Full-screen media search layer (slides up) ── */}
          {showMediaSearch && (
            <div
              className={pageMode ? "relative flex-1 min-h-0 overflow-y-auto" : "absolute inset-0 overflow-y-auto"}
              style={{
                zIndex: 1,
                background: pageMode ? '#fbf8f5' : 'linear-gradient(to right, #0a0a0f 0%, #12121f 50%, #2d1f4e 100%)',
                transform: searchSlideIn ? 'translateY(0)' : 'translateY(100%)',
                transition: 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1)',
              }}
            >
              {/* Header row */}
              {!pageMode && (
              <div className="flex items-center px-4 pt-14 pb-2">
                <button onClick={closeMediaSearch} className="p-2 rounded-full hover:bg-white/10 transition-colors mr-2 flex-shrink-0">
                  <ArrowLeft size={22} className="text-white" />
                </button>
                <p className="text-base font-bold text-white flex-1 text-center pr-8">Add Media</p>
              </div>
              )}

              <div
                className={pageMode ? "pb-0" : "contents"}
                style={pageMode ? { background: '#fbf8f5' } : undefined}
              >

              {/* Big headline */}
              <div
                className={pageMode ? "px-6 pt-4 pb-5" : "px-5 pt-4 pb-5"}
                style={pageMode ? { background: 'linear-gradient(to right, #0a0a0f, #12121f, #2d1f4e)' } : undefined}
              >
                <h2
                  className={pageMode
                    ? "text-2xl sm:text-[28px] leading-[1.12] tracking-[-.02em] text-white"
                    : "whitespace-nowrap text-[clamp(1.25rem,7.5vw,2.5rem)] font-extrabold tracking-[-.04em] leading-tight text-white"}
                  style={pageMode ? { fontFamily: "Poppins, sans-serif", fontWeight: 600 } : undefined}
                >
                  {pageMode ? "Let's add to the list." : "Go ahead. Add another."}
                </h2>
              </div>

              {/* Search bar */}
              <div className={`px-4 ${pageMode ? "bg-[#fbf8f5] pt-5 pb-4" : "pb-4"}`}>
                <div
                  className={`flex items-center gap-2 rounded-2xl px-4 ${pageMode ? "py-4 border border-[#e6e1e4] bg-white" : "py-3.5"}`}
                  style={pageMode ? undefined : { background: 'rgba(255,255,255,0.1)' }}
                >
                  <Search size={16} className={`flex-shrink-0 ${pageMode ? "text-[#716b78]" : "text-white/50"}`} />
                  <input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Search movies, shows, books…"
                    className={`flex-1 text-sm bg-transparent outline-none ${pageMode ? "text-[#302b37] placeholder:text-[#88828b]" : "text-white placeholder:text-white/40"}`}
                  />
                  {searchQuery && (
                    isSearching
                      ? <Loader2 size={14} className={`${pageMode ? "text-[#88828b]" : "text-white/40"} animate-spin flex-shrink-0`} />
                      : <button onClick={() => { setSearchQuery(""); setSearchResults([]); }}><X size={14} className={pageMode ? "text-[#716b78]" : "text-white/40"} /></button>
                  )}
                </div>
              </div>

              {/* Filter pills */}
              <div className={`flex gap-2 ${pageMode ? "px-6 pb-0" : "px-4 pb-5"} overflow-x-auto`} style={{ scrollbarWidth: 'none' }}>
                {MEDIA_FILTERS.map(f => (
                  <button key={f.id} onClick={() => setMediaFilter(f.id)}
                    className={`flex-shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                      mediaFilter === f.id
                        ? (pageMode ? "text-white" : "text-purple-400")
                        : (pageMode ? "text-[#514b5c]" : "text-white/60")
                    }`}
                    style={mediaFilter === f.id
                      ? { background: pageMode ? '#71378f' : 'rgba(40,40,48,0.9)' }
                      : { background: pageMode ? '#eee9f2' : 'rgba(255,255,255,0.08)' }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {pageMode && (
                <p className="px-6 pt-3 pb-5 text-sm leading-5 text-[#817b84]">Narrow by media type for better results</p>
              )}
              </div>

              {/* ── Content area (white sheet in pageMode) ── */}
              <div className={pageMode ? `bg-[#fbf8f5] min-h-screen ${searchQuery ? "pt-5" : "pt-0"} pb-24` : ''}>
              {pageMode && !searchQuery && (
                <button
                  type="button"
                  onClick={() => setIsImportOpen(true)}
                  className="mx-6 mb-6 flex w-[calc(100%-3rem)] items-center gap-4 border-y border-[#e8e2df] py-6 text-left transition-colors hover:bg-[#f7f2f8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-2"
                  data-testid="add-page-import-open"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#eee7f3] text-[#71378f]">
                    <Upload size={19} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold leading-5 text-[#302b37]">Import your media</span>
                    <span className="mt-1 block text-sm leading-5 text-[#817b84]">Bring your entertainment with you.</span>
                  </span>
                  <ChevronRight size={20} className="shrink-0 text-[#817b84]" />
                </button>
              )}

              {/* ── Pre-search: poster grid sections ── */}
              {!searchQuery && (
                <div className="pb-10">
                  {pageMode && <CurrentlyConsumingSection />}
                  {friendsConsumingItems.length > 0 && (
                    <div className="mb-6">
                      <div className="flex items-center justify-between px-5 mb-3">
                        <p className={`text-sm font-bold ${pageMode ? 'text-gray-900' : 'text-white'}`}>Friends Are Consuming</p>
                      </div>
                      <div className="flex gap-3 px-5 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                        {friendsConsumingItems.map((r, i) => (
                          <MediaCard key={i} item={r} light={pageMode}
                            onViewDetails={posterDetailsAction(r)}
                            onTrack={() => { setQuickAddMedia({ title: r.title, mediaType: r.type, imageUrl: r.image_url, externalId: r.external_id, externalSource: r.external_source, creator: r.creator }); setIsQuickAddOpen(true); }}
                            onRate={() => rateMedia(r)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {wantToItems.length > 0 && (
                    <div className="mb-6">
                      <div className="flex items-center justify-between px-5 mb-3">
                        <p className={`text-sm font-bold ${pageMode ? 'text-gray-900' : 'text-white'}`}>Don't Forget — You Wanted to Consume This</p>
                      </div>
                      <div className="flex gap-3 px-5 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                        {wantToItems.map((r, i) => (
                          <MediaCard key={i} item={r} light={pageMode}
                            onViewDetails={posterDetailsAction(r)}
                            onTrack={() => { setQuickAddMedia({ title: r.title, mediaType: r.type, imageUrl: r.image_url, externalId: r.external_id, externalSource: r.external_source, creator: r.creator }); setIsQuickAddOpen(true); }}
                            onRate={() => rateMedia(r)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {(trendingItems.length > 0 || trendingLoading || trendingError) && (
                    <div className="mb-6">
                      <div className="flex items-center justify-between px-5 mb-3">
                        <p className={`text-sm font-bold ${pageMode ? 'text-gray-900' : 'text-white'}`}>Trending Now</p>
                        {trendingError ? (
                          <button type="button" data-guest-allowed onClick={() => void refetchTrending()} className={`text-xs font-semibold ${pageMode ? 'text-purple-700' : 'text-purple-300'}`}>Try again</button>
                        ) : !pageMode ? (
                          <span className={`text-xs font-medium ${pageMode ? 'text-purple-600' : 'text-purple-400'}`}>See all</span>
                        ) : null}
                      </div>
                      {trendingLoading ? (
                        <div className="flex gap-3 px-5" aria-label="Loading trending titles">
                          {[0, 1, 2, 3].map(index => <div key={index} className="h-[148px] w-[104px] shrink-0 animate-pulse rounded-xl bg-purple-100/60" />)}
                        </div>
                      ) : trendingItems.length > 0 ? (
                        <div className="flex gap-3 px-5 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                          {trendingItems.map((r, i) => (
                            <MediaCard key={`${r.external_source}:${r.external_id}:${i}`} item={r} light={pageMode}
                              onViewDetails={posterDetailsAction(r)}
                              onTrack={() => { setQuickAddMedia({ title: r.title, mediaType: r.type, imageUrl: r.image_url, externalId: r.external_id, externalSource: r.external_source }); setIsQuickAddOpen(true); }}
                              onRate={() => rateMedia(r)}
                            />
                          ))}
                        </div>
                      ) : (
                        <p className={`mx-5 rounded-xl px-3 py-2.5 text-xs ${pageMode ? 'bg-purple-50 text-purple-700' : 'bg-white/5 text-white/60'}`}>
                          {trendingError ? "Trending titles couldn’t load." : "No trending titles are available right now."}
                        </p>
                      )}
                    </div>
                  )}

                  {recommendedItems.length > 0 && (
                    <div className="mb-6">
                      <div className="flex items-center justify-between px-5 mb-3">
                        <p className={`text-sm font-bold ${pageMode ? 'text-gray-900' : 'text-white'}`}>Recommended for You</p>
                        {!pageMode && <button
                          type="button"
                          onClick={() => recommendedScrollRef.current?.scrollBy({ left: recommendedScrollRef.current.clientWidth * 0.8, behavior: 'smooth' })}
                          className={`flex items-center gap-0.5 text-xs font-medium ${pageMode ? 'text-purple-600' : 'text-purple-400'}`}
                        >
                          See More
                          <ChevronRight size={13} />
                        </button>}
                      </div>
                      <div ref={recommendedScrollRef} className="flex gap-3 px-5 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                        {recommendedItems.map((r, i) => (
                          <MediaCard key={i} item={r} light={pageMode}
                            onViewDetails={posterDetailsAction(r)}
                            onTrack={() => { setQuickAddMedia({ title: r.title, mediaType: r.type, imageUrl: r.image_url, externalId: r.external_id, externalSource: r.external_source, creator: r.creator }); setIsQuickAddOpen(true); }}
                            onRate={() => rateMedia(r)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {pageMode && (
                    <div className="px-5 mb-6">
                      <FollowCreatorsCard dismissible={false} />
                    </div>
                  )}

                  {friendRecItems.length > 0 && (
                    <div className="mb-6">
                      <div className="flex items-center justify-between px-5 mb-3">
                        <p className={`text-sm font-bold ${pageMode ? 'text-gray-900' : 'text-white'}`}>Recommended by Friends</p>
                      </div>
                      <div className="flex gap-3 px-5 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                        {friendRecItems.map((r, i) => (
                          <MediaCard key={i} item={r} light={pageMode}
                            onViewDetails={posterDetailsAction(r)}
                            onTrack={() => { setQuickAddMedia({ title: r.title, mediaType: r.type, imageUrl: r.image_url, externalId: r.external_id, externalSource: r.external_source, creator: r.creator }); setIsQuickAddOpen(true); }}
                            onRate={() => rateMedia(r)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {recommendedItems.length === 0 && trendingItems.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-40 gap-3 text-center px-8">
                      <Loader2 size={24} className={`animate-spin ${pageMode ? 'text-gray-300' : 'text-white/20'}`} />
                      <p className={`text-sm ${pageMode ? 'text-gray-400' : 'text-white/40'}`}>Loading suggestions…</p>
                    </div>
                  )}
                </div>
              )}

              {/* Loading */}
              {searchQuery && isSearching && (
                <div className="flex justify-center py-10">
                  <Loader2 size={24} className="text-purple-400 animate-spin" />
                </div>
              )}

              {/* No results */}
              {searchQuery && !isSearching && searchResults.filter((r) => mediaFilter === "all" || r.type === mediaFilter || (mediaFilter === "book" && r.type === "book_series")).length === 0 && (
                <div className="flex flex-col items-center justify-center h-40 text-center px-8">
                  <p className={`text-sm ${pageMode ? 'text-gray-400' : 'text-white/40'}`}>No results for "<span className={pageMode ? 'text-gray-700' : 'text-white/60'}>{searchQuery}</span>"</p>
                </div>
              )}

              {/* Search results */}
              {correctedQuery && searchQuery && !isSearching && searchResults.length > 0 && (
                <p className={`px-5 pb-2 text-xs ${pageMode ? 'text-purple-600' : 'text-purple-300'}`}>Showing results for "{correctedQuery}"</p>
              )}
              {searchResults.length > 0 && (
                <div className="pt-2 pb-10">
                  <p className={`px-5 text-xs font-bold uppercase tracking-widest mb-2 ${pageMode ? 'text-gray-500' : 'text-white/40'}`}>Results</p>
                  {searchResults.filter((r) => mediaFilter === "all" || r.type === mediaFilter || (mediaFilter === "book" && r.type === "book_series")).map((r, i) => {
                    const mediaType = r.type === 'book_series' ? 'book' : r.type;
                    const externalSource = r.external_source === 'openai' ? 'openlibrary' : (r.external_source || 'tmdb');
                    return (
                      <MediaRow key={i} item={r} light={pageMode}
                        onViewDetails={posterDetailsAction({ ...r, external_source: externalSource })}
                        onTrack={() => {
                          if (r.type === 'book_series') { openSeriesBulkAdd(r); }
                          else { setQuickAddMedia({ title: r.title, mediaType, imageUrl: r.image_url, externalId: r.external_id, externalSource: externalSource, creator: r.creator, year: r.year ? Number(r.year) : undefined }); setIsQuickAddOpen(true); }
                        }}
                        onRate={() => rateMedia({ ...r, external_source: externalSource })}
                        seriesExpanded={expandedSeriesId === r.external_id}
                        seriesBooks={seriesBooksMap[r.external_id]}
                        seriesLoading={loadingSeriesId === r.external_id}
                        onToggleSeries={() => toggleSeries(r)}
                        onTrackBook={(book) => { setQuickAddMedia({ title: book.title, mediaType: 'book', imageUrl: book.poster_url, externalId: book.external_id, externalSource: book.external_source || 'openlibrary', creator: book.creator, seriesName: r.type === 'book_series' ? r.title : undefined }); setIsQuickAddOpen(true); }}
                        onRateBook={(book) => rateMedia({ ...book, type: "book", image_url: book.poster_url })}
                        onViewBookDetails={pageMode ? (book) => {
                          const path = mediaDetailPath({ ...book, type: "book", external_source: book.external_source || "openlibrary" });
                          if (path) setLocation(path);
                        } : undefined}
                      />
                    );
                  })}
                  <p className={`text-center text-xs mt-6 px-8 ${pageMode ? 'text-gray-400' : 'text-white/25'}`}>
                    Can't find what you're looking for?{" "}
                    <span className={`font-medium ${pageMode ? 'text-purple-600' : 'text-purple-400'}`}>Search more specifically →</span>
                  </p>
                </div>
              )}
              </div>
            </div>
          )}
        {/* ── Series bulk-add sheet ── */}
        {seriesBulkTarget && (
          <div
            className="absolute inset-0 flex flex-col justify-end"
            style={{ zIndex: 20, background: 'rgba(0,0,0,0.7)' }}
            onClick={(e) => { if (e.target === e.currentTarget) setSeriesBulkTarget(null); }}
          >
            <div className="rounded-t-3xl px-5 pt-5 pb-10" style={{ background: 'linear-gradient(160deg, #12121f 0%, #1a1030 100%)' }}>
              {/* Handle */}
              <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-5" />

              {seriesBulkStep === 'choice' && (
                <>
                  {/* Series info */}
                  <div className="flex items-center gap-3 mb-6">
                    {seriesBulkTarget.image_url && (
                      <img src={seriesBulkTarget.image_url} className="w-12 h-16 rounded-lg object-cover flex-shrink-0" />
                    )}
                    <div>
                      <p className="text-white font-bold text-base leading-tight">{seriesBulkTarget.title}</p>
                      <p className="text-white/50 text-sm mt-0.5">Book Series · {seriesBulkTarget.series_count || seriesBooksMap[seriesBulkTarget.external_id]?.length || '?'} books · {seriesBulkTarget.creator}</p>
                    </div>
                  </div>

                  {/* Add all button */}
                  <button
                    onClick={() => { setSeriesBulkStep('pick-list'); fetchUserListsForSeries(); }}
                    className="w-full py-4 rounded-2xl font-bold text-white text-base mb-3"
                    style={{ background: 'linear-gradient(135deg, #7c3aed, #a855f7)' }}
                  >
                    📚 Add all {seriesBulkTarget.series_count || seriesBooksMap[seriesBulkTarget.external_id]?.length || ''} books
                  </button>

                  {/* Choose individually */}
                  <button
                    onClick={() => { toggleSeries(seriesBulkTarget); setSeriesBulkTarget(null); }}
                    className="w-full py-3.5 rounded-2xl font-semibold text-white/70 text-sm border border-white/15"
                  >
                    Browse individually
                  </button>
                </>
              )}

              {seriesBulkStep === 'pick-list' && (
                <>
                  <p className="text-white font-bold text-lg mb-1">Add all books to…</p>
                  <p className="text-white/40 text-sm mb-5">{seriesBulkTarget.title}</p>

                  {seriesUserListsLoading ? (
                    <div className="flex justify-center py-8">
                      <Loader2 size={24} className="text-purple-400 animate-spin" />
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {seriesUserLists.map((list: any) => (
                        <button
                          key={list.id}
                          disabled={seriesBulkAdding}
                          onClick={() => bulkAddSeries(list.id, list.title)}
                          className="w-full py-4 px-5 rounded-2xl text-left font-semibold text-white text-sm flex items-center justify-between disabled:opacity-50"
                          style={{ background: 'rgba(255,255,255,0.07)' }}
                        >
                          <span>{list.title}</span>
                          {seriesBulkAdding ? <Loader2 size={16} className="text-purple-400 animate-spin" /> : <span className="text-white/30 text-xs">{list.item_count ?? ''}</span>}
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    onClick={() => setSeriesBulkStep('choice')}
                    className="w-full mt-4 py-3 text-white/40 text-sm font-medium"
                  >
                    ← Back
                  </button>
                </>
              )}
            </div>
          </div>
        )}
        </div>,
        document.body
      )}

      <QuickAddListSheet
        isOpen={isQuickAddOpen}
        onClose={() => {
          setIsQuickAddOpen(false);
          setQuickAddMedia(null);
          if (onReturnToNow && !deferReturnUntilFinishedReview(onReturnToNow)) onReturnToNow();
        }}
        media={quickAddMedia}
        elevated={pageMode}
      />
      {trackSheetMedia && (
        <QuickTrackSheet
          isOpen
          initialMedia={trackSheetMedia}
          onClose={() => { setTrackSheetMedia(null); onReturnToNow?.(); }}
        />
      )}
      {isImportOpen && (
        <QuickTrackSheet
          isOpen
          initialStep="import"
          onClose={() => { setIsImportOpen(false); onReturnToNow?.(); }}
        />
      )}
      <CreateRankDialog
        open={createRankOpen}
        onOpenChange={(open) => {
          setCreateRankOpen(open);
          if (!open) {
            resetForm();
          }
        }}
      />
    </>
  );
}

// ─── Two-chip replacement for the collapsed bar ───────────────────────────────
export function FeedActionChips({ dark = false, variant }: { dark?: boolean; variant?: 'cards' }) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [, setLocation] = useLocation();

  if (variant === 'cards') {
    return (
      <>
        <div className="grid grid-cols-2 gap-3">
          {/* Add Media */}
          <button
            onClick={() => setLocation('/add')}
            className="flex items-center gap-2.5 p-3 bg-gray-50 rounded-2xl text-left active:bg-gray-100 transition-colors"
          >
            <span className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: '#7c3aed' }}>
              <Plus size={15} className="text-white" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-[13px] text-gray-900 leading-tight">Save It</p>
              <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">Track movies, shows &amp; books</p>
            </div>
          </button>
          {/* Share a Take */}
          <button
            onClick={() => setComposerOpen(true)}
            className="flex items-center gap-2.5 p-3 bg-gray-50 rounded-2xl text-left active:bg-gray-100 transition-colors"
          >
            <span className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'linear-gradient(135deg,#f97316,#ef4444)' }}>
              <MessageSquarePlus size={15} className="text-white" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-[13px] text-gray-900 leading-tight">Share a Take</p>
              <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">Reviews, theories &amp; reactions</p>
            </div>
          </button>
        </div>
        {composerOpen && (
          <QuickTrackSheet isOpen onClose={() => setComposerOpen(false)} />
        )}
      </>
    );
  }

  if (dark) {
    return (
      <>
        <div className="flex items-center">
          <button
            onClick={() => setLocation('/add')}
            className="flex-1 flex items-center justify-center gap-2.5 py-3 px-4 transition-opacity active:opacity-70"
          >
            <span className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: '#7c3aed' }}>
              <Plus size={16} className="text-white" />
            </span>
            <span className="font-medium text-[12px]" style={{ color: '#c4a0ff' }}>Add Media</span>
            <ChevronRight size={12} style={{ color: '#c4a0ff', opacity: 0.7 }} />
          </button>
          <div className="w-px self-stretch" style={{ background: 'rgba(255,255,255,0.1)' }} />
          <button
            onClick={() => setComposerOpen(true)}
            className="flex-1 flex items-center justify-center gap-2.5 py-3 px-4 transition-opacity active:opacity-70"
          >
            <span className="relative w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: 'linear-gradient(135deg,#f97316,#ef4444)' }}>
              <MessageSquarePlus size={16} className="text-white" />
            </span>
            <span className="font-medium text-[12px]" style={{ color: '#c4a0ff' }}>Share a Take</span>
            <ChevronRight size={13} style={{ color: '#c4a0ff', opacity: 0.7 }} />
          </button>
        </div>
        {composerOpen && (
          <QuickTrackSheet isOpen onClose={() => setComposerOpen(false)} />
        )}
      </>
    );
  }

  return (
    <>
      <div className="flex items-center bg-white rounded-2xl overflow-hidden" style={{ border: '1px solid #e5e7eb' }}>
        {/* Add Media */}
        <button
          onClick={() => setLocation('/add')}
          className="flex-1 flex items-center justify-center gap-2 py-3.5 px-4 active:bg-gray-50 transition-colors"
        >
          <Plus size={15} className="text-gray-600 shrink-0" />
          <span className="font-medium text-[14px] text-gray-700">Add Media</span>
        </button>

        {/* Divider */}
        <div className="w-px self-stretch bg-gray-200" />

        {/* Share a Take */}
        <button
          onClick={() => setComposerOpen(true)}
          className="flex-1 flex items-center justify-center gap-2 py-3.5 px-4 active:bg-gray-50 transition-colors"
        >
          <MessageSquarePlus size={15} className="text-gray-600 shrink-0" />
          <span className="font-medium text-[14px] text-gray-700">Share a Take</span>
        </button>
      </div>

      {composerOpen && (
        <QuickTrackSheet isOpen onClose={() => setComposerOpen(false)} />
      )}
    </>
  );
}
