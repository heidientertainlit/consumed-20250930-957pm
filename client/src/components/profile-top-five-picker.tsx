import { BookArtworkImage } from "@/components/book-artwork-image";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Plus, Search } from "lucide-react";
import { requestMediaSearch } from "@/components/media-search-panel";
import { useAuth } from "@/lib/auth";
import { prepareBookArtwork } from "@/lib/book-artwork";
import { SUPABASE_URL } from "@/lib/supabase";
import type { TopFiveType } from "@/lib/profile-top-five";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type ProfileTopFivePickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: TopFiveType;
  categoryLabel: string;
  replaceIndex: number | null;
  isPending: boolean;
  onChoose: (result: any) => Promise<string | null>;
};

function messageFor(error: unknown) {
  return error instanceof Error ? error.message : "Search couldn't load. Try again.";
}

export function ProfileTopFivePicker({
  open,
  onOpenChange,
  category,
  categoryLabel,
  replaceIndex,
  isPending,
  onChoose,
}: ProfileTopFivePickerProps) {
  const { session } = useAuth();
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [preparingArtwork, setPreparingArtwork] = useState(false);
  const selectionLock = useRef(false);
  const selectionGeneration = useRef(0);
  const selectionOpen = useRef(open);
  selectionOpen.current = open;
  useEffect(() => () => { selectionOpen.current = false; }, []);
  useEffect(() => {
    selectionGeneration.current++;
    selectionLock.current = false;
    setPreparingArtwork(false);
  }, [open, category]);

  useEffect(() => {
    if (!open) return;
    const term = searchText.trim();
    setSearchResults([]);
    setSearchError(null);
    setSearchLoading(term.length >= 2);
    if (term.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const bearer = session?.access_token;
      if (!bearer) {
        setSearchLoading(false);
        setSearchError("Your session is unavailable. Sign in again to search titles.");
        return;
      }
      void requestMediaSearch({
        query: term,
        type: category,
        bearer,
        signal: controller.signal,
        includeBookSeries: false,
      }).then((results) => {
        if (!controller.signal.aborted) setSearchResults(results);
      }).catch((error: unknown) => {
        if (!controller.signal.aborted) setSearchError(messageFor(error));
      }).finally(() => {
        if (!controller.signal.aborted) setSearchLoading(false);
      });
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, searchText, category, session?.access_token]);

  const closePicker = (nextOpen: boolean) => {
    if (isPending) return;
    if (!nextOpen) {
      setSearchText("");
      setSearchResults([]);
      setSearchError(null);
      setSelectionError(null);
    }
    onOpenChange(nextOpen);
  };

  const chooseResult = async (result: any) => {
    if (isPending || selectionLock.current) return;
    const generation = selectionGeneration.current;
    selectionLock.current = true;
    setPreparingArtwork(true);
    setSelectionError(null);
    try {
      const prepared = await prepareBookArtwork(result, {
        supabaseUrl: SUPABASE_URL, accessToken: session?.access_token || import.meta.env.VITE_SUPABASE_ANON_KEY || "",
      });
      if (!selectionOpen.current || generation !== selectionGeneration.current) return;
      const error = await onChoose(prepared);
      if (error) setSelectionError(error);
      else closePicker(false);
    } finally {
      if (generation === selectionGeneration.current) {
        selectionLock.current = false;
        if (selectionOpen.current) setPreparingArtwork(false);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={closePicker}>
      <DialogContent className="flex max-h-[min(88dvh,720px)] flex-col gap-0 overflow-hidden rounded-2xl border-violet-100 bg-[#fffdfb] p-0 text-slate-900 shadow-xl [&>button]:text-slate-500 [&>button:hover]:bg-violet-50">
        <DialogHeader className="shrink-0 border-b border-violet-100 px-5 pb-4 pr-12 pt-5 text-left">
          <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-violet-700">
            {replaceIndex === null ? "Profile favorites" : `Replace pick ${replaceIndex + 1}`}
          </p>
          <DialogTitle className="mt-1 font-serif text-2xl font-normal text-slate-900">Your Top 5 {categoryLabel}</DialogTitle>
          <DialogDescription className="text-xs text-slate-600">
            {replaceIndex === null ? "Choose up to five all-time favorites." : `Choose a title to replace pick ${replaceIndex + 1}.`}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col px-5 pb-5 pt-4">
          <label className="relative block">
            <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              aria-label={`Search ${categoryLabel.toLowerCase()}`}
              value={searchText}
              onChange={(event) => {
                setSearchText(event.target.value);
                setSelectionError(null);
              }}
              placeholder={`Search ${categoryLabel.toLowerCase()}…`}
              className="h-12 w-full rounded-xl border border-violet-200 bg-white pl-10 pr-3 text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
            />
          </label>
          {selectionError && <p role="alert" className="mt-3 text-xs text-rose-700">{selectionError}</p>}
          <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {searchLoading && (
              <div className="space-y-2" aria-label="Searching">
                {[0, 1, 2].map((item) => (
                  <div key={item} className="flex gap-3 rounded-xl bg-violet-50 p-2">
                    <div className="h-[72px] w-12 animate-pulse rounded-md bg-violet-100" />
                    <div className="flex-1 space-y-2 pt-3">
                      <div className="h-3 w-2/3 animate-pulse rounded bg-violet-100" />
                      <div className="h-2 w-1/3 animate-pulse rounded bg-violet-100" />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {!searchLoading && searchError && (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs leading-relaxed text-rose-800">
                {searchError}
              </p>
            )}
            {!searchLoading && !searchError && searchText.trim().length < 2 && (
              <p className="py-8 text-center text-sm text-slate-500">Type at least two characters to search.</p>
            )}
            {!searchLoading && !searchError && searchText.trim().length >= 2 && searchResults.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-500">No matching titles found.</p>
            )}
            {!searchLoading && searchResults.length > 0 && (
              <ul className="space-y-1">
                {searchResults.map((result, index) => {
                  const title = String(result.title || "Untitled");
                  const image = result.image || result.image_url || result.poster_url;
                  return (
                    <li key={`${result.external_source || "result"}:${result.external_id || index}`}>
                      <button
                        type="button"
                        disabled={isPending || preparingArtwork}
                        aria-label={replaceIndex === null ? `Add ${title} to Top 5` : `Replace pick ${replaceIndex + 1} with ${title}`}
                        onClick={() => void chooseResult(result)}
                        className="flex min-h-[84px] w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50"
                      >
                        {image || result.type === "book" ? (
                          <BookArtworkImage
                            src={image}
                            alt=""
                            coverTitle={title}
                            coverAuthor={result.creator}
                            fallbackWhenMissing={result.type === "book"}
                            onError={(event) => { event.currentTarget.style.visibility = "hidden"; }}
                            className="h-[72px] w-12 shrink-0 rounded-md object-cover"
                          />
                        ) : (
                          <span className="flex h-[72px] w-12 shrink-0 items-center justify-center rounded-md bg-violet-100 px-1 text-center text-[9px] text-violet-700">No art</span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-slate-900">{title}</span>
                          <span className="mt-1 block truncate text-xs text-slate-500">
                            {result.creator || result.media_subtype || result.type || result.media_type || "Title"}
                          </span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-violet-700">
                          {isPending || preparingArtwork ? <LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                          {isPending || preparingArtwork ? "Saving…" : replaceIndex === null ? "Add to Top 5" : "Replace pick"}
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
  );
}

export default ProfileTopFivePicker;
