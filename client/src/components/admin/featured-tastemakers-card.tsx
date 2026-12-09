import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Search, Star, X } from "lucide-react";
import { useAuth } from "@/lib/auth";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co";

type AdminTastemakerUser = {
  id: string;
  user_name: string;
  display_name: string;
  avatar: string | null;
  is_featured_tastemaker: boolean;
  tastemaker_tagline: string;
  is_persona?: boolean;
};

export function FeaturedTastemakersAdminCard() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [taglines, setTaglines] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query.trim()), 250);
    return () => window.clearTimeout(t);
  }, [query]);

  const featuredQuery = useQuery<{ featured: AdminTastemakerUser[] }>({
    queryKey: ["admin-featured-tastemakers"],
    enabled: !!session?.access_token,
    queryFn: async () => {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/people-tastemakers`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session!.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "admin_list_featured" }),
      });
      if (!res.ok) throw new Error("Failed to load featured tastemakers");
      return res.json();
    },
  });

  const searchQuery = useQuery<{ users: AdminTastemakerUser[] }>({
    queryKey: ["admin-search-tastemakers", debounced],
    enabled: !!session?.access_token && debounced.length >= 2,
    queryFn: async () => {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/people-tastemakers`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session!.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "admin_search_users", query: debounced }),
      });
      if (!res.ok) throw new Error("Failed to search users");
      return res.json();
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      userId,
      isFeatured,
      tagline,
    }: {
      userId: string;
      isFeatured: boolean;
      tagline: string;
    }) => {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/people-tastemakers`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session!.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "admin_set_featured",
          user_id: userId,
          is_featured: isFeatured,
          tagline,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "Could not update Featured Tastemaker");
      return data.user as AdminTastemakerUser;
    },
    onSuccess: (updated) => {
      setStatusMessage(
        updated.is_featured_tastemaker
          ? `Featured @${updated.user_name}`
          : `Removed @${updated.user_name} from Featured`,
      );
      queryClient.invalidateQueries({ queryKey: ["admin-featured-tastemakers"] });
      queryClient.invalidateQueries({ queryKey: ["admin-search-tastemakers"] });
      queryClient.invalidateQueries({ queryKey: ["people-tastemakers"] });
    },
    onError: (err: Error) => setStatusMessage(err.message),
  });

  const featured = featuredQuery.data?.featured || [];
  const results = searchQuery.data?.users || [];

  const renderUserRow = (u: AdminTastemakerUser) => {
    const taglineValue = taglines[u.id] ?? u.tastemaker_tagline ?? "";
    const saving = updateMutation.isPending && updateMutation.variables?.userId === u.id;
    return (
      <div
        key={u.id}
        className="flex flex-col gap-2 rounded-xl border border-gray-800 bg-gray-900/70 p-3 sm:flex-row sm:items-center"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-semibold text-white">{u.display_name}</p>
            <span className="truncate text-xs text-gray-400">@{u.user_name}</span>
          </div>
          <input
            type="text"
            value={taglineValue}
            onChange={(e) => setTaglines((prev) => ({ ...prev, [u.id]: e.target.value }))}
            placeholder="Tagline (e.g. Books & pop culture)"
            maxLength={80}
            className="mt-1.5 w-full rounded-lg border border-gray-700 bg-gray-950 px-2.5 py-1.5 text-xs text-gray-100 placeholder:text-gray-500 focus:border-purple-500 focus:outline-none"
          />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {u.is_featured_tastemaker && (
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                updateMutation.mutate({ userId: u.id, isFeatured: true, tagline: taglineValue })
              }
              className="rounded-lg border border-gray-700 px-3 py-1.5 text-xs font-medium text-gray-200 hover:bg-gray-800 disabled:opacity-50"
            >
              Save tagline
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              updateMutation.mutate({
                userId: u.id,
                isFeatured: !u.is_featured_tastemaker,
                tagline: taglineValue,
              })
            }
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
              u.is_featured_tastemaker
                ? "border border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                : "bg-purple-600 text-white hover:bg-purple-500"
            }`}
          >
            {saving ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Star size={13} className={u.is_featured_tastemaker ? "fill-amber-300" : ""} />
            )}
            {u.is_featured_tastemaker ? "Remove Featured" : "Make Featured"}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="mb-8 rounded-2xl border border-amber-700/40 bg-gradient-to-br from-amber-950/30 to-purple-950/20 p-5">
      <div className="mb-3 flex items-center gap-2.5">
        <div className="rounded-xl bg-amber-900/50 p-2.5">
          <Star size={18} className="text-amber-300" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-white">Featured Tastemakers</h2>
          <p className="text-xs text-gray-400">
            Designate official partners (e.g. Just Wanna Chat) on People → Tastemakers. Independent of organic ranking.
          </p>
        </div>
      </div>

      {statusMessage && (
        <p className="mb-3 rounded-lg bg-gray-900/80 px-3 py-2 text-xs text-purple-200">
          {statusMessage}
        </p>
      )}

      {/* Search existing Consumed users */}
      <div className="relative mb-3">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Consumed accounts by name or @username…"
          className="w-full rounded-xl border border-gray-700 bg-gray-950 py-2.5 pl-9 pr-9 text-sm text-white placeholder:text-gray-500 focus:border-purple-500 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {debounced.length >= 2 && (
        <div className="mb-4 space-y-2">
          {searchQuery.isFetching ? (
            <p className="flex items-center gap-2 text-xs text-gray-400">
              <Loader2 size={13} className="animate-spin" /> Searching accounts…
            </p>
          ) : results.length > 0 ? (
            results.map(renderUserRow)
          ) : (
            <p className="text-xs text-gray-400">No matching accounts for “{debounced}”.</p>
          )}
        </div>
      )}

      {/* Currently featured list */}
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-400">
          Currently Featured ({featured.length})
        </p>
        {featuredQuery.isLoading ? (
          <p className="text-xs text-gray-500">Loading…</p>
        ) : featured.length > 0 ? (
          <div className="space-y-2">{featured.map(renderUserRow)}</div>
        ) : (
          <p className="text-xs text-gray-500">No featured tastemakers yet. Search an account above to feature it.</p>
        )}
      </div>
    </div>
  );
}
