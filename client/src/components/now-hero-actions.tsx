import { useState } from "react";
import { Plus } from "lucide-react";
import FeedComposerBar from "@/components/feed-composer-bar";

export function HeroCTAButtons() {
  const [composerOpen, setComposerOpen] = useState(false);

  return (
    <>
      <div className="flex w-full">
        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          className="flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[linear-gradient(135deg,#7c3aed_0%,#4f46e5_55%,#2563eb_100%)] px-3 text-white shadow-[0_3px_10px_rgba(50,42,180,.2)] transition active:scale-[.98] active:brightness-95"
        >
          <Plus size={16} strokeWidth={2} className="shrink-0" aria-hidden="true" />
          <span className="truncate text-[14px] font-medium leading-tight sm:text-[15px]">Say Something</span>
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
