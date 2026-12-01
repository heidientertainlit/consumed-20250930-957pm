import { useLocation } from "wouter";
import { Plus } from "lucide-react";
import { createNowAddState } from "@/lib/add-media-navigation";

export function HeroCTAButtons() {
  const [location, setLocation] = useLocation();

  return (
    <div className="mx-2">
      <button
        onClick={() => setLocation("/add", {
          state: createNowAddState(location, window.scrollY, crypto.randomUUID()),
        })}
        className="flex min-h-12 w-full flex-col items-center justify-center gap-1 rounded-full bg-[linear-gradient(135deg,#7c3aed_0%,#4f46e5_55%,#2563eb_100%)] px-4 py-3 text-white shadow-[0_7px_20px_rgba(50,42,180,.38)] transition active:scale-[.98] active:brightness-95"
      >
        <span className="flex items-center justify-center gap-2 text-[17px] font-bold leading-tight sm:text-lg">
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
          <span>What are you consuming?</span>
        </span>
        <span className="text-xs font-normal leading-tight text-white/85">Say something or add media.</span>
      </button>
    </div>
  );
}
