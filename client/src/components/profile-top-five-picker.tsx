import { useEffect, useState } from "react";
import { LoaderCircle, Plus, Search } from "lucide-react";
import { requestMediaSearch } from "@/components/media-search-panel";
import { useAuth } from "@/lib/auth";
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
    setSelectionError(null);
    const error = await onChoose(result);
    if (error) setSelectionError(error);
    else closePicker(false);
  };

  return (
    <Dialog open={open} onOpenChange={closePicker}>
      <DialogContent className="max-h-[min(88dvh,720px)] gap-0 overflow-hidden border-[#514264] bg-[#21182d] p-0 text-white sm:rounded-2xl">
        <DialogHeader className="border-b border-white/10 px-5 pb-4 pt-5 text-left">
          <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-violet-200/70">
            {replaceIndex === null ? `Add to ${categoryLabel}` : `Replace pick ${replaceIndex + 1}`}
          </p>
          <DialogTitle className="mt-1 font-serif text-2xl text-white">Find a title</DialogTitle>
          <DialogDescription className="text-xs text-white/55">
            Search for a title to add to this profile’s Top 5.
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col px-5 pb-5 pt-4">
          <label className="relative block">
            <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-white/45" />
            <input
              autoFocus
              aria-label={`Search ${categoryLabel.toLowerCase()}`}
              value={searchText}
              onChange={(event) => {
                setSearchText(event.target.value);
                setSelectionError(null);
              }}
              placeholder={`Search ${categoryLabel.toLowerCase()}…`}
              className="h-12 w-full rounded-xl border border-white/15 bg-white/[0.06] pl-10 pr-3 text-sm text-white outline-none placeholder:text-white/35 focus:border-violet-200/60 focus:ring-2 focus:ring-violet-200/15"
            />
          </label>
          {selectionError && <p role="alert" className="mt-3 text-xs text-rose-200">{selectionError}</p>}
          <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {searchLoading && (
              <div className="space-y-2" aria-label="Searching">
                {[0, 1, 2].map((item) => (
                  <div key={item} className="flex gap-3 rounded-xl bg-white/[0.04] p-2">
                    <div className="h-[72px] w-12 animate-pulse rounded-md bg-white/10" />
                    <div className="flex-1 space-y-2 pt-3">
                      <div className="h-3 w-2/3 animate-pulse rounded bg-white/10" />
                      <div className="h-2 w-1/3 animate-pulse rounded bg-white/10" />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {!searchLoading && searchError && (
              <p role="alert" className="rounded-lg border border-rose-200/20 bg-rose-950/30 p-3 text-xs leading-relaxed text-rose-100">
                {searchError}
              </p>
            )}
            {!searchLoading && !searchError && searchText.trim().length < 2 && (
              <p className="py-8 text-center text-sm text-white/45">Type at least two characters to search.</p>
            )}
            {!searchLoading && !searchError && searchText.trim().length >= 2 && searchResults.length === 0 && (
              <p className="py-8 text-center text-sm text-white/50">No matching titles found.</p>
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
                        disabled={isPending}
                        onClick={() => void chooseResult(result)}
                        className="flex min-h-[84px] w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:opacity-50"
                      >
                        {image ? (
                          <img
                            src={image}
                            alt=""
                            onError={(event) => { event.currentTarget.style.visibility = "hidden"; }}
                            className="h-[72px] w-12 shrink-0 rounded-md object-cover"
                          />
                        ) : (
                          <span className="flex h-[72px] w-12 shrink-0 items-center justify-center rounded-md bg-violet-200/10 px-1 text-center text-[9px] text-white/60">No art</span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-white">{title}</span>
                          <span className="mt-1 block truncate text-xs text-white/50">
                            {result.creator || result.media_subtype || result.type || result.media_type || "Title"}
                          </span>
                        </span>
                        {isPending ? (
                          <LoaderCircle size={16} className="mr-2 animate-spin text-violet-200" aria-label="Saving" />
                        ) : (
                          <Plus size={16} className="mr-2 text-violet-200" aria-hidden="true" />
                        )}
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
