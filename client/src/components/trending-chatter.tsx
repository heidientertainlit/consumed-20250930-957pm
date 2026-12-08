import { ArrowRight } from "lucide-react";
import { splitChatterOpening, type TrendingChatterItem } from "@/lib/trending-chatter";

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
    <section className="mb-5 rounded-[24px] bg-white px-5 py-4 shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-9" aria-labelledby="trending-chatter-title">
      <h2 id="trending-chatter-title" className="mb-3 text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-[#201c29] sm:text-[26px]">
        {title}
      </h2>
      <div className="divide-y divide-[#f0edf3]">
        {items.slice(0, limit).map((item) => {
          const { opening, remainder } = splitChatterOpening(item.excerpt);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpen(item.id, item)}
              aria-label={`Open ${item.title} conversation`}
              className="group flex w-full items-center gap-3 py-3 text-left first:pt-1 last:pb-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
            >
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt=""
                  loading="lazy"
                  className="h-[52px] w-[38px] shrink-0 rounded-[7px] bg-[#eeebf3] object-cover"
                />
              ) : null}
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[13px] font-semibold leading-[1.4] text-[#201c29]">
                  {opening}
                </span>
                {remainder ? (
                  <span className="mt-0.5 line-clamp-2 text-[12px] font-normal leading-[1.45] text-[#625b6b]">
                    {remainder}
                  </span>
                ) : null}
                <span className="mt-1 block truncate text-[11px] font-medium leading-snug text-[#8a8292]">
                  {item.title}
                </span>
                <span className="mt-1 block text-[10px] font-medium text-[#8a8292]">
                  {item.replies} {item.replies === 1 ? "reply" : "replies"}
                </span>
              </span>
              <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[#9b93a3] transition-transform duration-150 group-hover:translate-x-0.5 group-active:translate-x-0" />
            </button>
          );
        })}
      </div>
    </section>
  );
}
