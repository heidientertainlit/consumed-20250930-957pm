import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import { useAuth } from "@/lib/auth";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co";

interface TribeMedia {
  title: string;
  media_type?: string;
  image_url?: string | null;
}

interface Tribe {
  slug: string;
  accent_color?: string | null;
  accent_color_2?: string | null;
  member_count?: number;
  fit_score: number;
  recommended: boolean;
  media: TribeMedia[];
}

interface TribesResponse {
  readiness?: { ready?: boolean };
  tribes: Tribe[];
}

function mediaTypeLabel(type?: string) {
  const t = (type || "").toLowerCase();
  if (t === "tv" || t === "show" || t === "shows") return "TV";
  if (t === "movie" || t === "movies" || t === "film") return "Movies";
  if (t === "book" || t === "books") return "Books";
  if (t === "music" || t === "album" || t === "song") return "Music";
  if (t === "podcast" || t === "podcasts") return "Podcasts";
  if (t === "youtube") return "YouTube";
  if (t === "game" || t === "games") return "Games";
  return "";
}

export function TrendingTribesSection() {
  const { session, user } = useAuth();

  const { data, isLoading } = useQuery<TribesResponse>({
    queryKey: ["people-tribes-v6", user?.id],
    enabled: Boolean(session?.access_token),
    staleTime: 60_000,
    queryFn: async () => {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/people-tribes`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session!.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "load" }),
      });
      if (!response.ok) throw new Error("Unable to load Tribes");
      return response.json();
    },
  });

  if (!session?.access_token || isLoading) return null;

  const tribes = (data?.tribes || [])
    .filter((t) => Array.isArray(t.media) && t.media.some((m) => m.title?.trim()))
    .slice(0, 5);

  if (tribes.length === 0) return null;

  const isReady = Boolean(data?.readiness?.ready);

  return (
    <section
      className="mb-5 rounded-[24px] bg-white px-5 py-5 shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-7 sm:py-6"
      aria-label="Trending Tribes"
      data-testid="trending-tribes-section"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2
          className="text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-[#201c29] sm:text-[26px]"
          style={{ fontFamily: "Poppins, sans-serif" }}
        >
          Trending Tribes
        </h2>
        <Link
          href="/people?tab=tribes"
          className="inline-flex shrink-0 items-center gap-0.5 text-[13px] font-semibold text-[#7040dc] hover:text-[#5b30bd]"
        >
          See all
          <ChevronRight size={15} />
        </Link>
      </div>

      <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:-mx-7 sm:px-7">
        {tribes.map((tribe, index) => {
          const media = tribe.media.filter((m) => m.title?.trim()).slice(0, 3);
          const types = Array.from(
            new Set(media.map((m) => mediaTypeLabel(m.media_type)).filter(Boolean))
          ).slice(0, 2);
          const accent = tribe.accent_color || ["#8661c5", "#e43b8d", "#ee9a45", "#4d6e9b"][index % 4];
          const accent2 = tribe.accent_color_2 || "#4f46e5";
          const titlesLine = media.map((m) => m.title).slice(0, 2).join(" · ");

          return (
            <Link
              key={tribe.slug}
              href={`/people/tribes/${encodeURIComponent(tribe.slug)}`}
              data-testid={`trending-tribe-card-${tribe.slug}`}
              className="group flex w-[238px] shrink-0 flex-col rounded-[20px] border border-[#ebe5f2] bg-[#fcfafd] p-3.5 transition-colors hover:border-[#d5c6ea] hover:bg-white"
            >
              <div className="flex gap-2">
                {media.map((item, mIdx) => (
                  <div
                    key={`${item.title}-${mIdx}`}
                    className="aspect-[2/3] flex-1 overflow-hidden rounded-lg bg-[#e6dfee]"
                  >
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.title}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-end p-1.5 text-[9px] font-semibold leading-tight text-white"
                        style={{ background: `linear-gradient(145deg, ${accent}, ${accent2})` }}
                      >
                        <span className="line-clamp-2">{item.title}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <p className="mt-3 line-clamp-1 text-[13px] font-semibold text-[#241f2d]">
                {titlesLine}
              </p>

              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-[#7c7388]">
                <span className="truncate">
                  {types.join(" • ") || "Taste group"}
                  {tribe.member_count ? ` · ${tribe.member_count} ${tribe.member_count === 1 ? "person" : "people"}` : ""}
                </span>
                {isReady && tribe.recommended && tribe.fit_score > 0 && (
                  <span className="shrink-0 rounded-full bg-[#efe7fa] px-2 py-0.5 text-[10px] font-bold text-[#6639c8]">
                    {Math.round(tribe.fit_score)}%
                  </span>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
