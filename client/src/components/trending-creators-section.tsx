import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Check, ChevronRight, Plus } from "lucide-react";
import { useAuth } from "@/lib/auth";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co";

interface SuggestedCreator {
  name: string;
  role: string;
  image?: string | null;
  externalId: string;
  externalSource: string;
  trackedCount: number;
}

const AVATAR_TONES = [
  "bg-[#efe7fa] text-[#6639c8]",
  "bg-[#e6f0fb] text-[#285ea8]",
  "bg-[#fceaf3] text-[#a9336d]",
  "bg-[#fdf2e3] text-[#9b5b16]",
];

function initialsFor(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function TrendingCreatorsSection() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set());
  const [pendingId, setPendingId] = useState<string | null>(null);

  const { data, isLoading } = useQuery<{ creators: SuggestedCreator[] }>({
    queryKey: ["suggest-creators", session?.user?.id],
    enabled: Boolean(session?.access_token),
    staleTime: 1000 * 60 * 30,
    queryFn: async () => {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/suggest-creators`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session!.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error("Failed to load creators");
      return res.json();
    },
  });

  if (!session?.access_token || isLoading) return null;

  const creators = (data?.creators || []).slice(0, 10);
  if (creators.length === 0) return null;

  const toggleFollow = async (creator: SuggestedCreator) => {
    if (!session?.access_token || pendingId) return;
    const isFollowed = followedIds.has(creator.externalId);
    setPendingId(creator.externalId);
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/follow-creator`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: isFollowed ? "unfollow" : "follow",
          creatorName: creator.name,
          creatorRole: creator.role,
          creatorImage: creator.image || "",
          externalId: creator.externalId,
          externalSource: creator.externalSource,
        }),
      });
      if (res.ok || res.status === 409) {
        setFollowedIds((prev) => {
          const next = new Set(prev);
          if (isFollowed) next.delete(creator.externalId);
          else next.add(creator.externalId);
          return next;
        });
        queryClient.invalidateQueries({ queryKey: ["people-followed-creators"] });
        queryClient.invalidateQueries({ queryKey: ["/api/creator-updates"] });
        queryClient.invalidateQueries({ queryKey: ["suggest-creators"], refetchType: "none" });
      }
    } catch {
      // keep previous button state
    } finally {
      setPendingId(null);
    }
  };

  return (
    <section
      className="mb-5 rounded-[24px] bg-white px-5 py-5 shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-7 sm:py-6"
      aria-label="Trending Tastemakers"
      data-testid="trending-creators-section"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2
          className="text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-[#201c29] sm:text-[26px]"
          style={{ fontFamily: "Poppins, sans-serif" }}
        >
          Trending Tastemakers
        </h2>
        <Link
          href="/people?tab=creators"
          className="inline-flex shrink-0 items-center gap-0.5 text-[13px] font-semibold text-[#7040dc] hover:text-[#5b30bd]"
        >
          See all
          <ChevronRight size={15} />
        </Link>
      </div>

      <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:-mx-7 sm:px-7">
        {creators.map((creator, idx) => {
          const isFollowed = followedIds.has(creator.externalId);
          const isBusy = pendingId === creator.externalId;
          return (
            <div
              key={`${creator.externalSource}-${creator.externalId}`}
              data-testid={`trending-creator-card-${creator.externalId}`}
              className="flex w-[132px] shrink-0 flex-col items-center rounded-[20px] border border-[#ebe5f2] bg-[#fcfafd] px-3 py-3.5 text-center"
            >
              {creator.image ? (
                <img
                  src={creator.image}
                  alt={creator.name}
                  className="h-14 w-14 rounded-full object-cover ring-2 ring-white shadow-sm"
                  loading="lazy"
                />
              ) : (
                <span
                  className={`flex h-14 w-14 items-center justify-center rounded-full text-sm font-bold ring-2 ring-white shadow-sm ${
                    AVATAR_TONES[idx % AVATAR_TONES.length]
                  }`}
                >
                  {initialsFor(creator.name)}
                </span>
              )}

              <p className="mt-2.5 line-clamp-1 w-full text-[13px] font-semibold text-[#241f2d]">
                {creator.name}
              </p>
              <p className="mt-0.5 line-clamp-1 w-full text-[11px] text-[#837b8f]">
                {creator.role || "Tastemaker"}
              </p>

              <button
                type="button"
                onClick={() => toggleFollow(creator)}
                disabled={isBusy}
                className={`mt-3 inline-flex w-full items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors disabled:opacity-60 ${
                  isFollowed
                    ? "border border-[#d8c8f1] bg-[#f4eefb] text-[#6639c8]"
                    : "bg-[#7040dc] text-white hover:bg-[#5e32c4]"
                }`}
              >
                {isFollowed ? (
                  <>
                    <Check size={12} strokeWidth={2.5} />
                    Following
                  </>
                ) : (
                  <>
                    <Plus size={12} strokeWidth={2.5} />
                    Follow
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
