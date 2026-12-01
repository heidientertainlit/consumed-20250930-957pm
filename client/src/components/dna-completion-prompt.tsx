import { Dna } from "lucide-react";

export function DnaCompletionPrompt({
  onClick,
  isFirstTimeIdentity = false,
}: {
  onClick: () => void;
  isFirstTimeIdentity?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative mt-4 flex w-full items-center gap-2.5 rounded-2xl px-3 py-3 text-left transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300 sm:px-4"
      style={{
        background: "#322047",
        border: "1px solid rgba(192,132,252,0.25)",
      }}
    >
      <Dna size={18} className="shrink-0 text-purple-300" aria-hidden="true" />
      <span className="min-w-0 flex-1 text-[12.5px] leading-snug" style={{ color: "rgba(255,255,255,0.85)" }}>
        <span className="font-semibold">{isFirstTimeIdentity ? "Discover your Entertainment DNA™ Profile" : "Finish setting up your Entertainment DNA™ Profile"}</span>
        <span style={{ color: "rgba(255,255,255,0.65)" }}> to unlock your full entertainment identity.</span>
      </span>
      <span className="text-purple-300 text-xs font-bold shrink-0">Start →</span>
    </button>
  );
}
