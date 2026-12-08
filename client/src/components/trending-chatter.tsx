import { MessageCircle } from "lucide-react";
import { type TrendingChatterItem } from "@/lib/trending-chatter";

export function TrendingChatter({
  items,
  onOpen,
  title = "Trending Chatter",
  limit = 2,
}: {
  items: TrendingChatterItem[];
  onOpen: (id: string, item: TrendingChatterItem) => void;
  title?: string;
  limit?: number;
}) {
  if (items.length === 0) return null;

  return (
    <section className="relative mb-5 overflow-hidden rounded-[24px] bg-white px-5 py-4 shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-9" aria-labelledby="trending-chatter-title">
      <svg
        aria-hidden="true"
        viewBox="0 0 220 180"
        fill="none"
        className="pointer-events-none absolute -right-5 -top-4 h-44 w-52 select-none text-[#7040dc]/[0.065] sm:h-48 sm:w-56"
      >
        <path
          d="M52 34H168C182.359 34 194 45.6406 194 60V116C194 130.359 182.359 142 168 142H104L68 164V142H52C37.6406 142 26 130.359 26 116V60C26 45.6406 37.6406 34 52 34Z"
          stroke="currentColor"
          strokeWidth="16"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M74 78H146M74 104H122"
          stroke="currentColor"
          strokeWidth="14"
          strokeLinecap="round"
        />
      </svg>
      <h2 id="trending-chatter-title" className="relative z-10 mb-3 text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-[#201c29] sm:text-[26px]">
        {title}
      </h2>
      <div className="relative z-10 divide-y divide-[#f0edf3]">
        {items.slice(0, limit).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onOpen(item.id, item)}
            aria-label={`Open ${item.title} chatter`}
            className="group flex w-full items-start gap-3 py-3.5 text-left first:pt-1.5 last:pb-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
          >
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                alt=""
                loading="lazy"
                className="mt-0.5 h-[56px] w-[42px] shrink-0 rounded-[10px] bg-[#eeebf3] object-cover"
              />
            ) : null}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-medium leading-snug text-[#7c5ca8]">
                {item.title}
              </span>
              <span className="mt-0.5 line-clamp-2 text-[14.5px] font-normal leading-[1.35] text-[#1f1c2c] group-hover:text-[#55217f] transition-colors">
                {item.excerpt}
              </span>
              <span className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#7c5ca8]">
                <MessageCircle aria-hidden="true" className="h-3.5 w-3.5 stroke-[1.8]" />
                {item.replies} {item.replies === 1 ? "reply" : "replies"}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
