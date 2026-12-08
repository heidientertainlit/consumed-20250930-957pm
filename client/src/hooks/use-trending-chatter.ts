import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { useBlockedUsers } from "@/hooks/use-blocked-users";
import {
  selectTrendingChatter, trendingChatterCandidates,
  type ChatterPost, type ChatterReply,
} from "@/lib/trending-chatter";

export function useTrendingChatter(posts: readonly ChatterPost[], dismissedPostIds: ReadonlySet<string>, enabled: boolean, limit = 2) {
  const { user, session, loading } = useAuth();
  const blocks = useBlockedUsers(user?.id);
  const options = {
    now: Date.now(),
    visibilityReady: enabled && !loading && (!session || (!!user?.id && blocks.isSuccess)),
    blockedUserIds: blocks.data,
    dismissedPostIds,
  };
  const candidates = trendingChatterCandidates(posts, options);
  const ids = candidates.map(post => post.id);
  const threads = useQuery({
    queryKey: ["trending-chatter", user?.id || "guest", blocks.data || [], ids],
    enabled: options.visibilityReady && ids.length > 0,
    staleTime: 60_000,
    retry: 1,
    queryFn: async ({ signal }) => {
      const result: Record<string, ChatterReply[]> = {};
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_KEY || "";
      const token = session?.access_token || anonKey;
      if (!token) throw new Error("Conversation access is unavailable.");
      // At most twelve existing, viewer-visible threads, four requests at once.
      // The comments endpoint rechecks root visibility and filters blocked subtrees.
      for (let offset = 0; offset < ids.length; offset += 4) {
        await Promise.all(ids.slice(offset, offset + 4).map(async id => {
          const response = await fetch(
            `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/social-feed-comments?post_id=${encodeURIComponent(id)}`,
            { signal, headers: { Authorization: `Bearer ${token}`, apikey: anonKey } },
          );
          if (response.status === 404) { result[id] = []; return; }
          if (!response.ok) throw new Error("Trending conversations couldn't load.");
          const data = await response.json();
          if (!Array.isArray(data.comments)) throw new Error("Invalid conversation response.");
          result[id] = data.comments;
        }));
      }
      return result;
    },
  });
  return selectTrendingChatter(candidates, { ...options, threads: threads.isError ? {} : threads.data || {}, limit });
}
