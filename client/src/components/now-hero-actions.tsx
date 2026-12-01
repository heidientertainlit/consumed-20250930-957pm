import { useState } from "react";
import { useLocation } from "wouter";
import { Plus } from "lucide-react";
import FeedComposerBar from "@/components/feed-composer-bar";
import { createNowAddState } from "@/lib/add-media-navigation";

export function HeroCTAButtons() {
  const [location, setLocation] = useLocation();
  const [composerOpen, setComposerOpen] = useState(false);

  return (
    <>
      <div className="flex w-full gap-2">
        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          className="flex h-10 min-w-0 flex-1 items-center justify-center rounded-xl bg-[linear-gradient(135deg,#7c3aed_0%,#4f46e5_55%,#2563eb_100%)] px-3 text-white shadow-[0_3px_10px_rgba(50,42,180,.2)] transition active:scale-[.98] active:brightness-95"
        >
          <span className="truncate text-[14px] font-medium leading-tight sm:text-[15px]">Say Something</span>
        </button>
        <button
          type="button"
          onClick={() => setLocation("/add", {
            state: createNowAddState(location, window.scrollY, crypto.randomUUID()),
          })}
          className="flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3 text-white/90 transition hover:bg-white/10 active:scale-[.98]"
        >
          <Plus size={16} strokeWidth={2} className="shrink-0" aria-hidden="true" />
          <span className="truncate text-[14px] font-medium leading-tight sm:text-[15px]">Add Media</span>
        </button>
      </div>
      {composerOpen && (
        <FeedComposerBar
          startExpanded
          requireMedia
          onExternalClose={() => setComposerOpen(false)}
        />
      )}
    </>
  );
}
