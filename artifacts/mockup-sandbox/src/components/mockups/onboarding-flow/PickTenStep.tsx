import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Search, X } from "lucide-react";

const SAMPLE_ROWS = [
  {
    label: "TV Shows",
    items: [
      { title: "Severance", poster: "https://image.tmdb.org/t/p/w300/pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg" },
      { title: "The White Lotus", poster: "https://image.tmdb.org/t/p/w300/gH5i3JbnLsyTvcImlofNvXtH3i5.jpg" },
      { title: "Stranger Things", poster: "https://image.tmdb.org/t/p/w300/49WJfeN0moxb9IPfGn8AIqMGskD.jpg" },
      { title: "The Office", poster: "https://image.tmdb.org/t/p/w300/qWnJzyZhyy74gjpSjIXWmuk0ifX.jpg" },
    ],
  },
  {
    label: "Movies",
    items: [
      { title: "Dune", poster: "https://image.tmdb.org/t/p/w300/d5NXSklXo0qyIYkgV94XAgMIckC.jpg" },
      { title: "Knives Out", poster: "https://image.tmdb.org/t/p/w300/pThyQovXQrw2m0s9x82twj48Jq4.jpg" },
      { title: "Barbie", poster: "https://image.tmdb.org/t/p/w300/iuFNMS8U5cb6xfzi51Dbkovj7vM.jpg" },
      { title: "Oppenheimer", poster: "https://image.tmdb.org/t/p/w300/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg" },
    ],
  },
];

export default function PickTenStep() {
  const [loved, setLoved] = useState<string[]>([
    "Severance",
    "The White Lotus",
    "The Office",
    "Dune",
    "Fourth Wing",
    "Crime Junkie",
  ]);
  const [searchedTitles] = useState<string[]>(["Fourth Wing", "Crime Junkie"]);
  const [query, setQuery] = useState("");

  const toggle = (title: string) => {
    setLoved((prev) => (prev.includes(title) ? prev.filter((t) => t !== title) : [...prev, title]));
  };

  const tenProgressPct = Math.min(100, Math.round((loved.length / 10) * 100));
  const remainingToTen = Math.max(0, 10 - loved.length);

  return (
    <div className="min-h-screen w-full flex items-stretch justify-center bg-[#fcfaf2]">
      <div className="w-full max-w-[430px] flex flex-col relative bg-[#fcfaf2]">
        {/* Top bar + 6-step progress matching OnboardingHero */}
        <div className="px-4 pt-4 pb-2">
          <div className="flex items-center justify-between text-[13px] font-semibold text-[#19112b]">
            <span className="inline-flex items-center gap-1">
              <ArrowLeft size={15} /> Back
            </span>
            <span className="text-[#5c536b]">Skip for now</span>
          </div>
          <div className="mt-3 grid grid-cols-6 gap-1.5">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-1.5 rounded-full"
                style={{ background: n <= 4 ? "#6f58c9" : "#e5e0d5" }}
              />
            ))}
          </div>
          <p className="mt-2 text-[11.5px] font-medium text-[#6f58c9]">Step 4 of 6 — Your favorites</p>
          <h1 className="mt-2 text-center text-[25px] font-extrabold tracking-[-0.025em] text-[#19112b]">
            What shapes your <span className="text-[#6f58c9]">DNA?</span>
          </h1>
        </div>

        <div className="flex-1 flex flex-col px-4 pt-2 pb-7">
          <div className="rounded-[24px] bg-white border-2 border-[#1d1135] shadow-[4px_5px_0_#1d1135] px-5 py-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] tracking-[0.16em] font-bold uppercase text-[#6f58c9]">Question 4</p>
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border bg-[#fcfaf2] border-[#e5e0d5] text-[#5c536b]">
                {loved.length} / 10
              </span>
            </div>
            <h2 className="text-[22px] leading-[1.15] font-extrabold tracking-[-0.025em] text-[#19112b] mt-1">
              Pick 10 you like or love.
            </h2>
            <p className="text-[12.5px] text-[#5c536b] mt-1 leading-snug">
              Search for your favorites or tap from suggestions below. 10 unlocks your sharpest DNA &amp; Friend Match.
            </p>

            {/* Live 10-pick progress bar */}
            <div className="mt-2.5 h-1.5 w-full rounded-full bg-[#efeae0] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#6f58c9] transition-all duration-300"
                style={{ width: `${tenProgressPct}%` }}
              />
            </div>

            {/* Search bar */}
            <div className="relative mt-3">
              <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7c728d]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search movies, shows, books, music, podcasts..."
                className="w-full h-10 rounded-xl border-[1.5px] border-[#e5e0d5] bg-[#fcfaf2] pl-9 pr-9 text-[13.5px] text-[#19112b] placeholder:text-[#8f86a0] outline-none"
              />
            </div>

            {/* Pills for searched picks */}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {searchedTitles.map((title) => (
                <button
                  key={title}
                  type="button"
                  onClick={() => toggle(title)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#1d1135] bg-[#eae3fc] px-2.5 py-1 text-[11.5px] font-semibold text-[#19112b]"
                >
                  <span>{title}</span>
                  <X size={11} strokeWidth={2.5} />
                </button>
              ))}
            </div>

            <button
              type="button"
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[13px] border-2 border-[#1d1135] bg-[#f3effa] text-[#1d1135] font-bold shadow-[2px_3px_0_#1d1135]"
            >
              <span>Continue ({remainingToTen} more for full DNA)</span>
              <ArrowRight size={15} strokeWidth={2.5} />
            </button>

            <div className="mt-4 pt-3 border-t border-[#f0ebe2]">
              <p className="text-[10.5px] font-bold tracking-[0.16em] text-[#6f58c9] uppercase mb-3">
                Suggested for you
              </p>
              <div className="space-y-4">
                {SAMPLE_ROWS.map((row) => (
                  <div key={row.label}>
                    <p className="text-[11px] font-bold tracking-[0.14em] text-[#685873] uppercase mb-2">
                      {row.label}
                    </p>
                    <div className="relative -mx-5">
                      <div className="flex gap-2.5 overflow-x-auto pb-1 px-5" style={{ scrollbarWidth: "none" }}>
                        {row.items.map((item) => {
                          const added = loved.includes(item.title);
                          return (
                            <button
                              key={item.title}
                              type="button"
                              onClick={() => toggle(item.title)}
                              className="relative rounded-xl overflow-hidden border flex-shrink-0"
                              style={{
                                width: 104,
                                aspectRatio: "2/3",
                                borderColor: added ? "#1d1135" : "#e5e7eb",
                                boxShadow: added ? "0 0 12px rgba(29,17,53,0.28)" : "none",
                              }}
                            >
                              <img src={item.poster} alt={item.title} className="w-full h-full object-cover" />
                              {added && (
                                <div className="absolute inset-0" style={{ background: "rgba(20,10,40,0.42)" }}>
                                  <span
                                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-white shadow-lg"
                                    style={{ background: "#1d1135" }}
                                  >
                                    <Check size={14} strokeWidth={3} />
                                  </span>
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div
                        className="pointer-events-none absolute inset-y-0 right-0 w-10 flex items-center justify-end pr-1"
                        style={{ background: "linear-gradient(to left, rgba(255,255,255,0.98), rgba(255,255,255,0))" }}
                      >
                        <ChevronRight size={18} className="text-[#5b3879]" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <button type="button" className="mx-auto text-sm text-gray-500 font-medium mt-4">
            None of these — I'll do it later
          </button>
          <p className="text-center text-[12px] text-gray-400 mt-1.5">
            Pick 10 for your sharpest DNA (or continue anytime after 3).
          </p>
        </div>
      </div>
    </div>
  );
}
