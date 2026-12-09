import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Check, Loader2, Plus } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { QuickAddListSheet } from "@/components/quick-add-list-sheet";
import { BookArtworkImage, isBookArtworkType } from "@/components/book-artwork-image";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co";

interface PreviewMediaItem {
  id: string;
  title: string;
  media_type: string;
  image_url: string | null;
  external_id: string | null;
  external_source: string | null;
  creator: string;
}

interface ProfileTastePreviewData {
  allowed: boolean;
  preview?: {
    id: string;
    user_name: string;
    display_name: string;
    avatar: string | null;
    tagline: string;
    archetype_label: string | null;
    is_featured: boolean;
    is_following: boolean;
    items_tracked: number;
    total_points: number;
    favorite_genres: string[];
    favorite_media_types: string[];
    recent_items: PreviewMediaItem[];
  };
}

function mediaHref(item: PreviewMediaItem): string {
  if (!item.external_id || !item.external_source) return "";
  const type = item.media_type === "tv show" || item.media_type === "shows" ? "tv" : (item.media_type || "movie");
  return `/media/${encodeURIComponent(type)}/${encodeURIComponent(item.external_source)}/${item.external_id
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

export function ProfileTastePreview({ targetUserId }: { targetUserId: string }) {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedMedia, setSelectedMedia] = useState<PreviewMediaItem | null>(null);

  const previewQuery = useQuery<ProfileTastePreviewData>({
    queryKey: ["profile-taste-preview", targetUserId, user?.id || "guest"],
    enabled: Boolean(targetUserId),
    staleTime: 60_000,
    queryFn: async () => {
      const bearer = session?.access_token || import.meta.env.VITE_SUPABASE_ANON_KEY || "";
      const res = await fetch(`${SUPABASE_URL}/functions/v1/people-tastemakers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        },
        body: JSON.stringify({ action: "profile_preview", target_user_id: targetUserId }),
      });
      if (!res.ok) return { allowed: false };
      return res.json();
    },
  });

  const followMutation = useMutation({
    mutationFn: async (currentlyFollowing: boolean) => {
      if (!session?.access_token) throw new Error("Sign in to follow");
      const res = await fetch(`${SUPABASE_URL}/functions/v1/people-tastemakers`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: currentlyFollowing ? "unfollow" : "follow",
          tastemaker_id: targetUserId,
        }),
      });
      if (!res.ok) throw new Error("Could not update follow");
      return res.json();
    },
    onSuccess: (result) => {
      queryClient.setQueriesData<ProfileTastePreviewData>(
        { queryKey: ["profile-taste-preview", targetUserId] },
        (current) =>
          current?.preview
            ? { ...current, preview: { ...current.preview, is_following: result.is_following } }
            : current,
      );
      queryClient.invalidateQueries({ queryKey: ["people-tastemakers"] });
    },
  });

  if (previewQuery.isLoading) {
    return (
      <div className="mt-5 rounded-[24px] bg-white p-5 shadow-[0_2px_6px_rgba(26,18,43,0.05)]">
        <div className="h-4 w-32 animate-pulse rounded bg-[#ece7ef]" />
        <div className="mt-4 flex gap-3 overflow-hidden">
          {[1, 2, 3].map((n) => (
            <div key={n} className="aspect-[2/3] w-24 shrink-0 animate-pulse rounded-xl bg-[#ece7ef]" />
          ))}
        </div>
      </div>
    );
  }

  const preview = previewQuery.data?.allowed ? previewQuery.data.preview : null;
  if (!preview) return null;

  return (
    <section
      className="mt-5 rounded-[24px] bg-white px-5 py-5 text-left shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-6 sm:py-6"
      data-testid="profile-taste-preview"
    >
      {/* Top row: Archetype / Tagline + Follow Tastemaker button */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-[#7c5ca8]">
            Taste Preview
          </p>
          <h3
            className="mt-1 text-[20px] font-semibold leading-[1.15] tracking-[-0.03em] text-[#201c29]"
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            {preview.archetype_label || preview.tagline}
          </h3>
        </div>
        {session?.access_token && user?.id !== targetUserId && (
          <button
            type="button"
            disabled={followMutation.isPending}
            onClick={() => followMutation.mutate(preview.is_following)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
              preview.is_following
                ? "border border-[#d8c8f1] bg-[#f4eefb] text-[#6639c8]"
                : "bg-[#7040dc] text-white hover:bg-[#5e32c4]"
            }`}
          >
            {followMutation.isPending ? (
              <Loader2 size={12} className="animate-spin" />
            ) : preview.is_following ? (
              <>
                <Check size={12} /> Following
              </>
            ) : (
              <>
                <Plus size={12} /> Follow
              </>
            )}
          </button>
        )}
      </div>

      {/* Stats strip: Items Tracked & Total Points */}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-[#fbf8f5] px-4 py-3">
          <p
            className="text-xl font-semibold leading-none text-[#201c29]"
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            {preview.items_tracked.toLocaleString()}
          </p>
          <p className="mt-1 text-[11px] font-medium text-[#6f687a]">Items tracked</p>
        </div>
        <div className="rounded-2xl bg-[#fbf8f5] px-4 py-3">
          <p
            className="text-xl font-semibold leading-none text-[#7040dc]"
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            {preview.total_points.toLocaleString()}
          </p>
          <p className="mt-1 text-[11px] font-medium text-[#6f687a]">Total points</p>
        </div>
      </div>

      {/* Favorite Genres */}
      {preview.favorite_genres.length > 0 && (
        <div className="mt-5 border-t border-[#f0edf3] pt-4">
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[.12em] text-[#7c5ca8]">
            Genres they love
          </p>
          <div className="flex flex-wrap gap-1.5">
            {preview.favorite_genres.map((genre) => (
              <span
                key={genre}
                className="rounded-full bg-[#efe7fa] px-3 py-1 text-xs font-medium text-[#6639c8]"
              >
                {genre}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Recently Consumed */}
      {preview.recent_items.length > 0 && (
        <div className="mt-5 border-t border-[#f0edf3] pt-4">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[.12em] text-[#7c5ca8]">
            Recently consumed
          </p>
          <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {preview.recent_items.map((item) => {
              const href = mediaHref(item);
              const poster = (
                <div className="aspect-[2/3] w-24 overflow-hidden rounded-xl bg-[#eeebf3]">
                  {item.image_url || isBookArtworkType(item.media_type) ? (
                    <BookArtworkImage
                      src={item.image_url || ""}
                      alt={item.title}
                      coverTitle={item.title}
                      coverAuthor={item.creator}
                      fallbackWhenMissing={isBookArtworkType(item.media_type)}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full flex-col justify-between bg-gradient-to-br from-[#302452] to-[#1c1630] p-2.5 text-white">
                      <span className="text-[9px] font-semibold uppercase tracking-wider text-violet-200">
                        {item.media_type}
                      </span>
                      <span className="line-clamp-3 text-[11px] font-semibold leading-tight">
                        {item.title}
                      </span>
                    </div>
                  )}
                </div>
              );
              return (
                <div key={item.id} className="relative w-24 shrink-0">
                  {href ? (
                    <Link href={href} className="block">
                      {poster}
                    </Link>
                  ) : (
                    poster
                  )}
                  {session?.access_token && href && (
                    <button
                      type="button"
                      onClick={() => setSelectedMedia(item)}
                      aria-label={`Add ${item.title} to your lists`}
                      className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border border-white/25 text-white transition active:scale-90"
                      style={{ background: "rgba(0,0,0,0.62)", backdropFilter: "blur(4px)" }}
                    >
                      <Plus size={14} />
                    </button>
                  )}
                  <p className="mt-1.5 line-clamp-2 text-[11px] font-semibold leading-tight text-[#201c29]">
                    {item.title}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {selectedMedia && (
        <QuickAddListSheet
          isOpen
          onClose={() => setSelectedMedia(null)}
          media={{
            title: selectedMedia.title,
            mediaType: selectedMedia.media_type,
            imageUrl: selectedMedia.image_url || undefined,
            externalId: selectedMedia.external_id || undefined,
            externalSource: selectedMedia.external_source || undefined,
            creator: selectedMedia.creator || undefined,
          }}
          attribution={{
            ownerUserId: targetUserId,
            sourceType: "profile",
          }}
        />
      )}
    </section>
  );
}
