import { useLocation } from "wouter";
import { Plus } from "lucide-react";
import { createNowAddState } from "@/lib/add-media-navigation";

export function HeroCTAButtons() {
  const [location, setLocation] = useLocation();

  return (
    <div>
      <button
        onClick={() => setLocation("/add", {
          state: createNowAddState(location, window.scrollY, crypto.randomUUID()),
        })}
        className="flex h-10 w-full items-center justify-center gap-2 rounded-2xl bg-[linear-gradient(135deg,#7c3aed_0%,#6d35d4_55%,#5540c9_100%)] px-4 py-0 text-white shadow-[0_3px_10px_rgba(50,42,180,.2)] transition active:scale-[.98] active:brightness-95"
      >
        <Plus size={18} strokeWidth={2} className="shrink-0" aria-hidden="true" />
        <span className="text-[15px] font-medium leading-tight sm:text-base">Add Media or Say Something</span>
      </button>
    </div>
  );
}
