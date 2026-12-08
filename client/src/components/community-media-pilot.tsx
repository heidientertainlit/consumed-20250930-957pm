import { BookArtworkImage } from "@/components/book-artwork-image";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IdentityFace } from "@/components/identity-face";
import { BookOpen, Check, Film, LoaderCircle, Mic, Music, Plus, Search, Tv, X, Youtube } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import MoreLikeThis, { type SimilarMediaItem } from "@/components/more-like-this";
import { requestMediaSearch } from "@/components/media-search-panel";
import { useAuth } from "@/lib/auth";
import {
  pairingTarget,
  requestPairingCommunity,
  requestPairingSuggestions,
  requestPairingUpdate,
  type PairingCommunityItem,
  type PairingIdentity,
  type PairingSubmission,
} from "@/lib/media-pairing-suggestions";

const FILTERS = [
  { value: "movie", label: "Movies", icon: Film },
  { value: "tv", label: "TV", icon: Tv },
  { value: "book", label: "Books", icon: BookOpen },
  { value: "music", label: "Music", icon: Music },
  { value: "podcast", label: "Podcasts", icon: Mic },
  { value: "youtube", label: "YouTube", icon: Youtube },
] as const;
type FilterType = (typeof FILTERS)[number]["value"];
type SearchResult = {
  title?: string;
  type?: string;
  media_type?: string;
  creator?: string;
  media_subtype?: string;
  image?: string;
  image_url?: string;
  poster_url?: string;
  external_source?: string;
  external_id?: string;
  source?: string;
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function resultIdentity(result: SearchResult): PairingIdentity {
  return pairingTarget({
    source: result.external_source || result.source,
    externalId: result.external_id,
    type: result.type || result.media_type,
  });
}

function targetOfSubmission(item: PairingSubmission): PairingIdentity {
  return pairingTarget({
    source: item.suggested_external_source,
    externalId: item.suggested_external_id,
    type: item.suggested_media_type,
  });
}

function identityKey(value: PairingIdentity): string {
  const target = pairingTarget(value);
  return `${target.source}:${target.type}:${target.externalId}`;
}

function identityKeyFromMedia(item: SimilarMediaItem): string | null {
  try {
    return identityKey({ source: item.external_source, externalId: item.external_id, type: item.type });
  } catch {
    return null;
  }
}

function communityIdentityKeys(item: PairingCommunityItem): string[] {
  const keys: string[] = [];
  try {
    keys.push(identityKey({
      source: item.external_source,
      externalId: item.external_id,
      type: item.type,
    }));
  } catch { /* Items without a supported catalog identity remain displayable. */ }
  for (const alias of item.aliases || []) {
    try {
      keys.push(identityKey(alias));
    } catch { /* Ignore malformed aliases; never fall back to title matching. */ }
  }
  if (item.canonical_media_id) keys.push(`canonical:${item.canonical_media_id}`);
  return [...new Set(keys)];
}

function mergeCommunityCards(
  automaticSlots: Array<{ key: string; status: "pending" | "ready" | "unavailable"; item?: SimilarMediaItem }>,
  community: PairingCommunityItem[],
): SimilarMediaItem[] {
  const seen = new Set<string>();
  for (const slot of automaticSlots) {
    if (slot.status !== "ready" || !slot.item) continue;
    const key = identityKeyFromMedia(slot.item);
    if (key) seen.add(key);
  }
  const cards: SimilarMediaItem[] = [];
  for (const item of community) {
    const keys = communityIdentityKeys(item);
    if (keys.some((key) => seen.has(key))) continue;
    keys.forEach((key) => seen.add(key));
    cards.push({
      title: item.title,
      type: item.type,
      poster_url: item.poster_url || "",
      external_source: item.external_source,
      external_id: item.external_id,
    });
  }
  return cards;
}

function PosterGlyph({ type }: { type: string }) {
  const normalized = type.toLowerCase();
  const Icon = normalized.includes("book") ? BookOpen
    : normalized.includes("tv") || normalized.includes("series") ? Tv
    : normalized.includes("music") || normalized.includes("album") ? Music
    : normalized.includes("podcast") ? Mic
    : normalized.includes("youtube") ? Youtube : Film;
  return <Icon className="h-4 w-4" aria-hidden="true" />;
}

function SuggestionCard({ onClick, inverse = false }: { onClick: () => void; inverse?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="community-suggest-title"
      aria-label="Suggest a similar title"
      className={`group w-[5.75rem] shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
        inverse
          ? "focus-visible:ring-violet-200 focus-visible:ring-offset-[#21183a]"
          : "focus-visible:ring-purple-500 focus-visible:ring-offset-white"
      }`}
    >
      <span
        className={`mb-2 flex aspect-[2/3] flex-col items-center justify-center gap-2 rounded-xl border border-dashed transition-colors ${
          inverse
            ? "border-violet-300/55 bg-violet-300/[0.08] text-violet-200 group-hover:bg-violet-300/[0.15]"
            : "border-[#d8c8eb] bg-[#faf7fd] text-[#6d489c] group-hover:bg-[#f3ecfa]"
        }`}
      >
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-full border ${
            inverse ? "border-violet-200/50" : "border-[#cbb6e6] bg-white/80"
          }`}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="px-1 text-center text-[9px] font-semibold uppercase tracking-[0.12em]">Your pick</span>
      </span>
      <span className={`block truncate text-xs font-semibold leading-snug ${inverse ? "text-white" : "text-[#1d1528]"}`}>
        Suggest a title
      </span>
      <span className={`mt-0.5 block truncate text-[11px] font-medium leading-4 ${inverse ? "text-violet-300" : "text-[#7b5ea7]"}`}>
        Add yours
      </span>
    </button>
  );
}

export function CommunityMediaPilot({
  source,
  slots,
  isGenerating,
  hasError,
  onAdd,
  onInteraction,
  appearance = "default",
}: {
  source: PairingIdentity;
  slots: Array<{ key: string; status: "pending" | "ready" | "unavailable"; item?: SimilarMediaItem }>;
  isGenerating: boolean;
  hasError?: boolean;
  onAdd?: (item: SimilarMediaItem) => void;
  onInteraction?: () => void;
  appearance?: "default" | "inverse";
}) {
  const { session } = useAuth();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<FilterType>("movie");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<PairingSubmission[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [community, setCommunity] = useState<PairingCommunityItem[]>([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState<string | null>(null);
  const [communityRetry, setCommunityRetry] = useState(0);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [listRetry, setListRetry] = useState(0);
  const epoch = useRef(0);
  const communityEpoch = useRef(0);
  const alive = useRef(true);
  const accountKey = session?.user?.id || "";
  const sourceKey = `${accountKey}:${source.source}:${source.type}:${source.externalId}`;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      epoch.current += 1;
    };
  }, []);

  useEffect(() => {
    epoch.current += 1;
    communityEpoch.current += 1;
    setOpen(false);
    setQuery("");
    setResults([]);
    setSearching(false);
    setSubmissions([]);
    setListLoading(false);
    setCommunity([]);
    setCommunityLoading(false);
    setCommunityError(null);
    setListError(null);
    setFeedback(null);
    setJustAdded(false);
    setActionError(null);
    setPendingId(null);
  }, [sourceKey]);

  useEffect(() => {
    if (!justAdded) return;
    const timer = window.setTimeout(() => setJustAdded(false), 1400);
    return () => window.clearTimeout(timer);
  }, [justAdded]);

  useEffect(() => {
    const requestEpoch = ++communityEpoch.current;
    let active = true;
    setCommunityLoading(true);
    setCommunityError(null);
    void requestPairingCommunity(source).then((items) => {
      if (active && alive.current && communityEpoch.current === requestEpoch) setCommunity(items);
    }).catch((error: unknown) => {
      if (active && alive.current && communityEpoch.current === requestEpoch) {
        setCommunityError(errorMessage(error));
      }
    }).finally(() => {
      if (active && alive.current && communityEpoch.current === requestEpoch) setCommunityLoading(false);
    });
    return () => { active = false; };
  }, [sourceKey, communityRetry]);

  useEffect(() => {
    if (!open) return;
    const requestEpoch = epoch.current;
    let active = true;
    setListLoading(true);
    setListError(null);
    setFeedback(null);
    void requestPairingSuggestions({ action: "list", source }).then((items) => {
      if (active && alive.current && epoch.current === requestEpoch) setSubmissions(items);
    }).catch((error: unknown) => {
      if (active && alive.current && epoch.current === requestEpoch) {
        setSubmissions([]);
        setListError(errorMessage(error));
      }
    }).finally(() => {
      if (active && alive.current && epoch.current === requestEpoch) setListLoading(false);
    });
    return () => { active = false; };
  }, [open, listRetry, accountKey]);

  useEffect(() => {
    if (!open) return;
    const term = query.trim();
    setResults([]);
    setSearchError(null);
    if (term.length < 2) {
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    const requestEpoch = epoch.current;
    setSearching(true);
    const timer = window.setTimeout(() => {
      const bearer = session?.access_token;
      if (!bearer) {
        if (alive.current && epoch.current === requestEpoch) {
          setSearching(false);
          setSearchError("Your session is unavailable. Sign in again to search titles.");
        }
        return;
      }
      void requestMediaSearch({
        query: term,
        type: filter,
        bearer,
        signal: controller.signal,
        includeBookSeries: false,
      }).then((items) => {
        if (!controller.signal.aborted && alive.current && epoch.current === requestEpoch) {
          setResults(items as SearchResult[]);
        }
      }).catch((error: unknown) => {
        if (!controller.signal.aborted && alive.current && epoch.current === requestEpoch) {
          setSearchError(errorMessage(error));
        }
      }).finally(() => {
        if (!controller.signal.aborted && alive.current && epoch.current === requestEpoch) setSearching(false);
      });
    }, 280);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, filter, session?.access_token]);

  const changeOpen = (nextOpen: boolean) => {
    if (!nextOpen && pendingId) return;
    if (nextOpen) {
      setJustAdded(false);
      epoch.current += 1;
      setListError(null);
      setActionError(null);
      setFeedback(null);
    } else {
      epoch.current += 1;
      setQuery("");
      setResults([]);
      setSearchError(null);
      setListError(null);
      setActionError(null);
      setFeedback(null);
    }
    setOpen(nextOpen);
  };

  const reloadCommunity = () => {
    const requestEpoch = ++communityEpoch.current;
    setCommunityLoading(true);
    setCommunityError(null);
    void requestPairingCommunity(source).then((items) => {
      if (alive.current && communityEpoch.current === requestEpoch) setCommunity(items);
    }).catch((error: unknown) => {
      if (alive.current && communityEpoch.current === requestEpoch) setCommunityError(errorMessage(error));
    }).finally(() => {
      if (alive.current && communityEpoch.current === requestEpoch) setCommunityLoading(false);
    });
  };

  const submitResult = async (result: SearchResult) => {
    setActionError(null);
    setFeedback(null);
    const requestEpoch = epoch.current;
    let target: PairingIdentity;
    try {
      target = resultIdentity(result);
    } catch (error) {
      setActionError(errorMessage(error));
      return;
    }
    const identityKey = `${target.source}:${target.type}:${target.externalId}`;
    setPendingId(identityKey);
    const communityRequest = ++communityEpoch.current;
    setCommunityLoading(false);
    try {
      const snapshot = await requestPairingUpdate({ action: "publish", source, target });
      if (alive.current && epoch.current === requestEpoch) {
        if (communityEpoch.current === communityRequest) {
          setSubmissions(snapshot.suggestions);
          setCommunity(snapshot.community);
          setCommunityError(null);
          setOpen(false);
          setQuery("");
          setResults([]);
          setJustAdded(true);
        }
      }
    } catch (error) {
      if (alive.current && epoch.current === requestEpoch) {
        setActionError(errorMessage(error));
        if (communityEpoch.current === communityRequest) reloadCommunity();
      }
    } finally {
      if (alive.current && epoch.current === requestEpoch) setPendingId(null);
    }
  };

  const removeSubmission = async (item: PairingSubmission) => {
    setActionError(null);
    setFeedback(null);
    const requestEpoch = epoch.current;
    setPendingId(item.id);
    const communityRequest = ++communityEpoch.current;
    setCommunityLoading(false);
    try {
      const target = targetOfSubmission(item);
      const snapshot = await requestPairingUpdate({ action: "remove", source, target });
      if (alive.current && epoch.current === requestEpoch) {
        if (communityEpoch.current === communityRequest) {
          setSubmissions(snapshot.suggestions);
          setCommunity(snapshot.community);
          setCommunityError(null);
          setFeedback("Your suggestion was removed");
        }
      }
    } catch (error) {
      if (alive.current && epoch.current === requestEpoch) {
        setActionError(errorMessage(error));
        if (communityEpoch.current === communityRequest) reloadCommunity();
      }
    } finally {
      if (alive.current && epoch.current === requestEpoch) setPendingId(null);
    }
  };

  const sharedIdentities = new Set(submissions.filter((item) => item.is_public === true).map((item) => {
    try {
      return identityKey(targetOfSubmission(item));
    } catch {
      return "";
    }
  }));
  const automaticSlots = useMemo(
    () => slots.filter((slot) => slot.status !== "unavailable").slice(0, 2),
    [slots],
  );
  const communityCards = useMemo(
    () => mergeCommunityCards(automaticSlots, community),
    [automaticSlots, community],
  );

  return (
    <>
      {justAdded && createPortal(
        <div className="pointer-events-none fixed inset-0 z-[100] grid place-items-center" data-testid="pairing-added-confirmation">
          <div role="status" aria-live="polite" className="flex flex-col items-center rounded-3xl bg-white px-10 py-6 text-slate-900 shadow-xl">
            <span aria-hidden="true"><IdentityFace size={80} variant="frameless" /></span>
            <p className="text-2xl font-semibold">Added!</p>
          </div>
        </div>,
        document.body,
      )}
      <MoreLikeThis
        slots={automaticSlots}
        isGenerating={isGenerating}
        hasError={hasError}
        onAdd={onAdd}
        onInteraction={onInteraction}
        appearance={appearance}
        heading="More from the Consumed Community"
        slotLimit={2}
        appendedItems={communityCards}
        trailingCard={<SuggestionCard onClick={() => changeOpen(true)} inverse={appearance === "inverse"} />}
      />
      {communityError && (
        <div
          role="alert"
          className={`mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-xs ${
            appearance === "inverse"
              ? "border-rose-200/20 bg-rose-200/[0.06] text-violet-100"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          <span>Community posters couldn’t load. Your recommendations are still here.</span>
          <button
            type="button"
            onClick={() => setCommunityRetry((value) => value + 1)}
            className={`min-h-8 font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 ${
              appearance === "inverse"
                ? "text-violet-200 focus-visible:ring-violet-300"
                : "text-purple-700 focus-visible:ring-purple-500"
            }`}
          >
            Retry
          </button>
        </div>
      )}
      {communityLoading && <span className="sr-only" aria-live="polite">Loading community posters</span>}
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent aria-describedby={undefined} className="flex max-h-[min(88dvh,760px)] flex-col gap-0 overflow-hidden rounded-2xl border-violet-100 bg-white p-0 text-slate-900 shadow-2xl [&>button]:text-slate-500 [&>button:hover]:bg-violet-50">
          <DialogHeader className="shrink-0 border-b border-violet-100 px-5 pb-4 pr-12 pt-5 text-left">
            <DialogTitle className="text-xl font-semibold text-slate-900">Suggest a similar title</DialogTitle>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col px-5 pb-5 pt-4">
            <div className="-mx-1 mb-3 flex shrink-0 gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filter media type">
              {FILTERS.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => { setFilter(value); setFeedback(null); }}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${filter === value ? "border-violet-600 bg-violet-600 text-white" : "border-violet-100 bg-violet-50 text-slate-600 hover:bg-violet-100"}`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />{label}
                </button>
              ))}
            </div>
            <label className="relative block shrink-0">
              <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                autoFocus
                aria-label="Search titles"
                value={query}
                onChange={(event) => { setQuery(event.target.value); setFeedback(null); }}
                placeholder={`Search ${FILTERS.find((item) => item.value === filter)?.label.toLowerCase()}…`}
                className="h-12 w-full rounded-xl border border-violet-200 bg-white pl-10 pr-3 text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
              />
            </label>
            {feedback && <p role="status" data-testid="pairing-feedback" className="mt-3 text-xs font-medium text-emerald-700">{feedback}</p>}
            {actionError && <p role="alert" className="mt-3 text-xs text-rose-700">{actionError}</p>}

            <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain" data-testid="pairing-picker-scroll">
              {listLoading && (
                <div className="mb-3 space-y-2" aria-label="Loading your suggestions">
                  {[0, 1].map((item) => <div key={item} className="h-12 animate-pulse rounded-xl bg-violet-100" />)}
                </div>
              )}
              {listError && (
                <div role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  <p>{listError}</p>
                  <button type="button" onClick={() => setListRetry((n) => n + 1)} className="mt-2 min-h-9 font-semibold underline underline-offset-2">Retry loading your picks</button>
                </div>
              )}
              {!listLoading && !listError && submissions.length > 0 && (
                <section className="mb-4 space-y-3" aria-label="Your community picks">
                  {([
                    { label: "Your suggestions", items: submissions.filter((item) => item.is_public === true) },
                  ]).map(({ label, items }) => items.length > 0 && (
                    <div key={label}>
                      <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{label}</h3>
                      <ul className="space-y-1">
                        {items.map((item) => (
                          <li key={item.id} className="flex min-h-12 items-center gap-3 rounded-xl bg-violet-50 px-3 py-2">
                            <span className="flex h-8 w-6 shrink-0 items-center justify-center rounded bg-violet-100 text-violet-600"><PosterGlyph type={item.suggested_media_type} /></span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-medium text-slate-900">{item.suggested_title}</span>
                              <span className="block text-[10px] text-slate-500">{item.suggested_media_type}</span>
                            </span>
                            <button
                              type="button"
                              disabled={!!pendingId}
                              aria-label={`Remove your suggestion ${item.suggested_title}`}
                              onClick={() => void removeSubmission(item)}
                              className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-violet-100 hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-45"
                            >
                              {pendingId === item.id ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <X className="h-4 w-4" aria-hidden="true" />}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </section>
              )}
              {searching && (
                <div className="space-y-2" aria-label="Searching">
                  {[0, 1, 2].map((item) => <div key={item} className="flex h-[76px] gap-3 rounded-xl bg-violet-50 p-2"><div className="h-[60px] w-10 animate-pulse rounded bg-violet-100" /><div className="flex-1 space-y-2 pt-3"><div className="h-3 w-2/3 animate-pulse rounded bg-violet-100" /><div className="h-2 w-1/3 animate-pulse rounded bg-violet-100" /></div></div>)}
                </div>
              )}
              {!searching && searchError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{searchError}</p>}
              {!searching && !searchError && query.trim().length < 2 && <p className="py-7 text-center text-sm text-slate-500">Type at least two characters to search.</p>}
              {!searching && !searchError && query.trim().length >= 2 && results.length === 0 && <p className="py-7 text-center text-sm text-slate-500">No matching titles found.</p>}
              {!searching && !searchError && results.length > 0 && (
                <ul className="space-y-1">
                  {results.map((result, index) => {
                    const title = String(result.title || "Untitled");
                    let identity = "";
                    try {
                      const target = resultIdentity(result);
                      identity = `${target.source}:${target.type}:${target.externalId}`;
                    } catch { /* Unsupported provider results stay visible but cannot be submitted. */ }
                    const alreadyShared = !!identity && sharedIdentities.has(identity);
                    const image = result.poster_url || result.image_url || result.image;
                    return (
                      <li key={`${identity || "result"}:${index}`}>
                        <button
                          type="button"
                          disabled={!identity || !!pendingId || listLoading || !!listError || alreadyShared}
                          onClick={() => void submitResult(result)}
                          aria-label={alreadyShared ? `${title}, already added` : `Add ${title} to community picks`}
                          className="flex min-h-[80px] w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {image ? <BookArtworkImage src={image} alt="" onError={(event) => { event.currentTarget.style.visibility = "hidden"; }} className="h-[64px] w-[43px] shrink-0 rounded-md object-cover" /> : <span className="flex h-[64px] w-[43px] shrink-0 items-center justify-center rounded-md bg-violet-100 text-violet-600"><PosterGlyph type={result.type || result.media_type || ""} /></span>}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-slate-900">{title}</span>
                            <span className="mt-1 block truncate text-xs text-slate-500">{result.creator || result.media_subtype || result.type || result.media_type || "Title"}</span>
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-violet-700">
                            {pendingId === identity ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : alreadyShared ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                            {alreadyShared ? "Added" : pendingId === identity ? "Adding…" : "Add"}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default CommunityMediaPilot;
