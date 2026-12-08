import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import Navigation from "@/components/navigation";
import { TopTrendingCarousel } from "@/components/top-trending-carousel";
import { TrendingChatter } from "@/components/trending-chatter";
import { TrendingPollCard } from "@/components/trending-poll-card";
import { TrendingTribesSection } from "@/components/trending-tribes-section";
import { TrendingCreatorsSection } from "@/components/trending-creators-section";
import { QuickAddListSheet } from "@/components/quick-add-list-sheet";
import { useAuth } from "@/lib/auth";
import { useTrendingChatter } from "@/hooks/use-trending-chatter";
import { trendingChatterDestination, type ChatterPost } from "@/lib/trending-chatter";

const EMPTY_DISMISSED = new Set<string>();

function normalizeSocialFeedPost(post: any): ChatterPost {
  const rawMedia = Array.isArray(post.mediaItems)
    ? post.mediaItems
    : post.media_title
      ? [{
          title: post.media_title,
          imageUrl: post.image_url,
          mediaType: post.media_type,
          externalSource: post.media_external_source,
          externalId: post.media_external_id,
        }]
      : [];

  return {
    id: String(post.id || ""),
    type: String(post.type || post.post_type || ""),
    content: String(post.content || ""),
    timestamp: String(post.timestamp || post.created_at || ""),
    comments: Number(post.comments ?? post.commentsCount ?? post.comments_count ?? 0),
    containsSpoilers: Boolean(post.containsSpoilers ?? post.contains_spoilers),
    user: post.user?.id
      ? { id: String(post.user.id) }
      : post.user_id
        ? { id: String(post.user_id) }
        : undefined,
    mediaItems: rawMedia.map((m: any) => ({
      title: String(m.title || ""),
      imageUrl: m.imageUrl || m.image_url || undefined,
      mediaType: m.mediaType || m.media_type || undefined,
      externalSource: m.externalSource || m.external_source || undefined,
      externalId: m.externalId || m.external_id || undefined,
    })),
  };
}

export default function TrendingPage() {
  const [, setLocation] = useLocation();
  const { session, loading: authLoading } = useAuth();
  const [quickAddMedia, setQuickAddMedia] = useState<{
    title: string;
    mediaType: string;
    imageUrl?: string;
    externalId?: string;
    externalSource?: string;
    creator?: string;
  } | null>(null);

  const isGuestMode = !authLoading && !session;

  const { data: feedPosts = [], isLoading: feedLoading, isError: feedError } = useQuery<ChatterPost[]>({
    queryKey: ["trending-page-chatter-posts", isGuestMode ? "guest" : "auth"],
    enabled: !authLoading,
    staleTime: 60_000,
    retry: 1,
    queryFn: async () => {
      const authToken = session?.access_token || import.meta.env.VITE_SUPABASE_ANON_KEY;
      if (!authToken) return [];
      const baseUrl = import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co";
      const response = await fetch(`${baseUrl}/functions/v1/social-feed?limit=150&offset=0`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
      });
      if (!response.ok) throw new Error("Failed to load trending conversations");
      const raw = await response.json();
      const rows = Array.isArray(raw) ? raw : Array.isArray(raw?.posts) ? raw.posts : [];
      return rows.map(normalizeSocialFeedPost);
    },
  });

  const trendingChatter = useTrendingChatter(feedPosts, EMPTY_DISMISSED, !feedError && !feedLoading, 4);
  const quickAddPayload = useMemo(() => quickAddMedia, [quickAddMedia]);

  return (
    <div className="min-h-[100dvh] bg-[#fbf8f5]">
      <Navigation />

      {/* Header */}
      <div
        className="px-4 pt-5 pb-5 text-white"
        style={{ background: "linear-gradient(to right, #0a0a0f 0%, #12121f 50%, #2d1f4e 100%)" }}
      >
        <div className="mx-auto max-w-3xl text-center">
          <h1
            className="text-[28px] leading-[1.12] tracking-[-.02em] text-white"
            style={{ fontFamily: "Poppins, sans-serif", fontWeight: 600 }}
          >
            Trending
          </h1>
        </div>
      </div>

      {/* Content */}
      <main className="mx-auto max-w-3xl px-4 pt-5 pb-28">
        {/* Trending Media */}
        <TopTrendingCarousel
          onAdd={(media) => setQuickAddMedia(media)}
        />

        {/* Trending Conversations — opens straight into Media Detail */}
        {feedLoading ? (
          <section className="mb-5 rounded-[24px] bg-white px-5 py-6 shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-9">
            <div className="flex items-center justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin text-purple-500" />
            </div>
          </section>
        ) : (
          <TrendingChatter
            title="Trending Chatter"
            items={trendingChatter}
            limit={4}
            onOpen={(_id, item) => setLocation(trendingChatterDestination(item))}
          />
        )}

        {/* Featured Consumed Poll (photo matchups via play_context='trending_featured') */}
        <TrendingPollCard mode="featured" />

        {/* Trending Polls (curated play_context='trending' or most-active open polls) */}
        <TrendingPollCard mode="trending" />

        {/* Trending Tribes */}
        <TrendingTribesSection />

        {/* Trending Creators */}
        <TrendingCreatorsSection />
      </main>

      <QuickAddListSheet
        isOpen={Boolean(quickAddPayload)}
        onClose={() => setQuickAddMedia(null)}
        media={quickAddPayload}
      />
    </div>
  );
}
