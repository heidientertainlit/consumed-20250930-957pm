import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useSearch } from "wouter";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronRight, Clock, Crown, Dna, Loader2, Plus, Share2, Sparkles, Star, Users } from "lucide-react";
import { TribesOverlapIcon } from "@/components/tribes-icon";
import { QuickAddListSheet } from "@/components/quick-add-list-sheet";
import { BookArtworkImage, isBookArtworkType } from "@/components/book-artwork-image";
import Navigation from "@/components/navigation";
import FollowCreatorsCard from "@/components/follow-creators-card";
import { CreatorSearch } from "@/components/creator-search";
import FriendsManager from "@/components/friends-manager";
import { BlockedPeopleList } from "@/components/blocked-people-list";
import { PersonFriendAction } from "@/components/person-friend-action";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { APP_BASE } from "@/lib/share";
import { useToast } from "@/hooks/use-toast";

type Tab = "friends" | "tribes" | "creators";
export type Person = {
  id: string; user_name?: string; display_name?: string; first_name?: string; last_name?: string;
  avatar_url?: string; profile_image_url?: string; avatar?: string; match_score?: number; is_friend?: boolean;
  shared_titles?: Array<{ title?: string; name?: string; image_url?: string | null; media_type?: string } | string>; shared_genres?: string[]; shared_creators?: string[];
};
type Band = { id: string; min: number; max: number; people: Person[] };
type AffinityCursor = { friend: boolean; id: string };
type Affinity = { ready?: boolean; readiness?: { ready?: boolean; has_dna_profile?: boolean; item_count?: number; tracked_items?: number; items_needed?: number; required_tracked_items?: number }; bands?: Band[]; compared_now?: number; has_more?: boolean; next_cursor?: AffinityCursor | null };
type TribeMedia = {
  id?: string; title: string; creator?: string; image_url?: string; media_type?: string; editorial_reason?: string;
  external_id?: string; external_source?: string; avg_rating?: number; like_percent?: number; people_count?: number; activity_count?: number;
};
type TribeTake = {
  id: string; content: string; post_type?: string; created_at?: string; likes_count?: number; comments_count?: number;
  media?: TribeMedia; author: { id: string; display_name: string; avatar_url?: string };
};
type Tribe = {
  id: string; slug: string; name: string; description?: string; identity_statement?: string; accent_color?: string; accent_color_2?: string;
  fit_score: number; evidence: Array<{ label?: string; group?: string; type?: string; value?: string }>; recommended: boolean; is_member: boolean;
  member_count: number; members: Person[]; people?: Person[]; media: TribeMedia[];
  loved_media?: TribeMedia[]; trending_media?: TribeMedia[]; recent_takes?: TribeTake[];
};
type TribesResponse = { readiness: Affinity["readiness"]; tribes: Tribe[] };

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co";
const affinityBandOrder = ["your-people", "common-ground", "wildcards"] as const;
const TribeLabel = ({ children }: { children: React.ReactNode }) =>
  <p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#67447c]" style={{ fontFamily: "inherit", fontWeight: 700 }}>{children}</p>;

const feedSafeName = (first?: string, last?: string) => {
  const cleanFirst = first?.trim();
  const cleanLast = last?.trim();
  return cleanFirst ? `${cleanFirst}${cleanLast ? ` ${cleanLast[0].toUpperCase()}.` : ""}` : "";
};
const nameFor = (person: Person) => {
  const canonical = feedSafeName(person.first_name, person.last_name);
  if (canonical) return canonical;
  const displayParts = person.display_name?.trim().split(/\s+/).filter(Boolean) || [];
  if (displayParts.length > 1) return feedSafeName(displayParts[0], displayParts.at(-1));
  return person.display_name || person.user_name || "Consumed member";
};
const initials = (name: string) => name.split(/\s+/).map((word) => word[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
const evidenceFor = (person: Person) => {
  const title = (person.shared_titles || []).map((item) => typeof item === "string" ? item : item.title || item.name).find(Boolean);
  return title || person.shared_genres?.[0] || person.shared_creators?.[0] || "Taste profile compared";
};
const mediaTypeLabel = (type?: string) => {
  const value = normalizedGroupMediaType(type);
  if (!value) return "";
  if (value === "youtube") return "YouTube";
  return `${value[0].toUpperCase()}${value.slice(1)}`;
};
const normalizedGroupMediaType = (type?: string) => {
  const value = type?.trim().toLowerCase() || "";
  if (["book", "books"].includes(value)) return "books";
  if (["movie", "movies", "film"].includes(value)) return "movies";
  if (["tv", "show", "shows", "series"].includes(value)) return "shows";
  if (["music", "track", "album", "artist"].includes(value)) return "music";
  if (["podcast", "podcasts"].includes(value)) return "podcasts";
  if (["game", "games"].includes(value)) return "games";
  if (["youtube", "youtube_video", "youtube_channel", "video", "channel"].includes(value)) return "youtube";
  return value;
};
const groupConnectionKind = (tribe: Tribe, allowOverall = true) => {
  const evidenceText = tribe.evidence
    .map((item) => `${item.group || ""} ${item.type || ""} ${item.label || ""}`.toLowerCase())
    .join(" ");
  if (/\bratings?\b|\bscoring\b|\bscore pattern\b/.test(evidenceText)) return "ratings";
  if (/\bcomfort\b|\brewatch\b|\breread\b/.test(evidenceText)) return "comfort";
  if (/\brecent\b|\bcurrently\b|\blately\b|\bcurrent interest\b/.test(evidenceText)) return "recent";
  if (tribe.evidence.some((item) => ["title", "titles", "media_title"].includes((item.type || "").toLowerCase()))) return "titles";
  const counts = new Map<string, number>();
  tribe.media.forEach((item) => {
    const type = normalizedGroupMediaType(item.media_type);
    if (type) counts.set(type, (counts.get(type) || 0) + 1);
  });
  const rankedTypes = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const total = rankedTypes.reduce((sum, [, count]) => sum + count, 0);
  const dominantType = rankedTypes[0]?.[0] || "";
  const dominantShare = total ? (rankedTypes[0]?.[1] || 0) / total : 0;
  if (allowOverall && rankedTypes.length >= 2 && dominantShare <= 0.6) return "overall";
  const distinctiveFormat = ["podcasts", "youtube"].find((format) =>
    rankedTypes.some(([type]) => type === format)
    || tribe.evidence.some((item) => item.type === "media_type" && normalizedGroupMediaType(item.value) === format)
  );
  if (distinctiveFormat) return distinctiveFormat;
  const strongestEvidence = tribe.evidence.slice(0, 3);
  const genreEvidenceCount = strongestEvidence.filter((item) =>
    `${item.group || ""} ${item.type || ""}`.toLowerCase().includes("genre")
  ).length;
  if (strongestEvidence.length && genreEvidenceCount >= Math.ceil(strongestEvidence.length / 2)) return "genres";
  if (["books", "movies", "shows", "music", "podcasts", "games", "youtube"].includes(dominantType)) return dominantType;
  return "general";
};
const groupAffinityPositioning = (tribe: Tribe, allowOverall = true) => {
  const kind = groupConnectionKind(tribe, allowOverall);
  if (kind === "overall") return { title: "People who share your taste across entertainment", line: "You overlap across shows, books, movies, and more." };
  if (kind === "books") return { title: "People who share your taste in books", line: "You may be different elsewhere. Books are where you connect." };
  if (kind === "movies") return { title: "People who share your taste in movies", line: "You’re drawn to many of the same films and stories." };
  if (kind === "shows") return { title: "People who share your taste in TV", line: "The same shows keep pulling you in." };
  if (kind === "music") return { title: "People who share your taste in music", line: "You come back to many of the same artists and sounds." };
  if (kind === "podcasts") return { title: "People who share your taste in podcasts", line: "You listen for many of the same voices and ideas." };
  if (kind === "games") return { title: "People who share your taste in games", line: "You’re drawn to many of the same ways to play." };
  if (kind === "youtube") return { title: "People who share your taste on YouTube", line: "You follow many of the same creators and rabbit holes." };
  if (kind === "genres") return { title: "People who love the same genres", line: "The same kinds of stories and worlds keep finding you." };
  if (kind === "titles") return { title: "People who love the same titles", line: "Specific favorites are what connect this group." };
  if (kind === "ratings") return { title: "People who rate things like you do", line: "Your highs, lows, and in-betweens follow a similar pattern." };
  if (kind === "comfort") return { title: "People with similar comfort favorites", line: "You return to many of the same familiar favorites." };
  if (kind === "recent") return { title: "People who are into what you’re into lately", line: "Your current interests are moving in the same direction." };
  return { title: "People who are into what you’re into", line: "A specific part of your entertainment taste connects this group." };
};
const compactCount = (count: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(count);

function Avatar({ person, small = false }: { person: Person; small?: boolean }) {
  const src = person.profile_image_url || person.avatar_url || person.avatar;
  const size = small ? "h-8 w-8 text-[10px]" : "h-10 w-10 text-xs";
  return src ? <img src={src} alt="" className={`${size} shrink-0 rounded-full object-cover bg-[#d9d4ee]`} /> :
    <span className={`${size} grid shrink-0 place-items-center rounded-full bg-[#e5dff3] font-bold text-[#4c3972]`}>{initials(nameFor(person))}</span>;
}

function AvatarStack({ people }: { people: Person[] }) {
  const previewPeople = people.slice(0, 4);
  if (!previewPeople.length) return null;

  return <div className="flex items-center">{previewPeople.map((person, index) => {
    const src = person.profile_image_url || person.avatar_url || person.avatar;
    return src
      ? <img
          key={person.id}
          src={src}
          alt={nameFor(person)}
          className={`h-8 w-8 shrink-0 rounded-full border-2 border-[#fffdfb] bg-[#e5dff3] object-cover ${index ? "-ml-2" : ""}`}
        />
      : <span
          key={person.id}
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-[#fffdfb] bg-[#e5dff3] text-[9px] font-bold text-[#4c3972] ${index ? "-ml-2" : ""}`}
        >
          {initials(nameFor(person))}
        </span>;
  })}</div>;
}

async function functionRequest<T>(path: "people-affinity" | "people-tribes", token: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error || "This section is unavailable right now.");
  }
  return response.json();
}

async function hydrateTribeMediaImages(data: TribesResponse, token: string): Promise<TribesResponse> {
  const missing = data.tribes.flatMap((tribe) =>
    tribe.media
      .filter((item) => item.title?.trim() && (!item.image_url || !item.external_id || !item.external_source))
      .map((item) => ({
        title: item.title.trim(),
        mediaType: item.media_type?.trim() || "",
        key: `${item.media_type?.trim().toLowerCase() || ""}:${item.title.trim().toLowerCase()}`,
      }))
  );
  const unique = [...new Map(missing.map((item) => [item.key, item])).values()];
  const resolvedEntries = await Promise.all(unique.map(async (item) => {
    try {
      const params = new URLSearchParams({ query: item.title });
      if (item.mediaType) params.set("type", item.mediaType);
      const response = await fetch(`${SUPABASE_URL}/functions/v1/media-search?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return [item.key, null] as const;
      const payload = await response.json();
      const results = Array.isArray(payload?.results) ? payload.results : Array.isArray(payload) ? payload : [];
      const normalizedTitle = item.title.toLowerCase().replace(/[^a-z0-9]+/g, "");
      const match = results.find((result: any) =>
        String(result?.title || result?.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "") === normalizedTitle
      ) || results[0];
      if (!match) return [item.key, null] as const;
      return [item.key, {
        image_url: String(match.poster_url || match.image || match.image_url || match.cover_url || ""),
        external_id: String(match.external_id || match.id || ""),
        external_source: String(match.external_source || match.source || ""),
      }] as const;
    } catch {
      return [item.key, null] as const;
    }
  }));
  const resolvedByKey = new Map(resolvedEntries.filter(([, resolved]) => Boolean(resolved)));
  return {
    ...data,
    tribes: data.tribes.map((tribe) => ({
      ...tribe,
      media: tribe.media.map((item) => {
        const key = `${item.media_type?.trim().toLowerCase() || ""}:${item.title.trim().toLowerCase()}`;
        const resolved = resolvedByKey.get(key);
        return {
          ...item,
          image_url: item.image_url || resolved?.image_url || undefined,
          external_id: item.external_id || resolved?.external_id || undefined,
          external_source: item.external_source || resolved?.external_source || undefined,
        };
      }),
    })),
  };
}

async function hydrateFriendSharedTitleImages(data: Affinity, token: string): Promise<Affinity> {
  const friends = (data.bands || []).flatMap((band) => band.people).filter((person) => person.is_friend);
  const missing = friends.flatMap((person) =>
    (person.shared_titles || []).slice(0, 3).flatMap((item) => {
      const title = typeof item === "string" ? item : item.title || item.name || "";
      const mediaType = typeof item === "string" ? "" : item.media_type || "";
      const imageUrl = typeof item === "string" ? "" : item.image_url || "";
      return title.trim() && !imageUrl
        ? [{ title: title.trim(), mediaType: mediaType.trim(), key: `${mediaType.toLowerCase()}:${title.toLowerCase()}` }]
        : [];
    })
  );
  const unique = [...new Map(missing.map((item) => [item.key, item])).values()];
  if (!unique.length) return data;

  const resolvedEntries = await Promise.all(unique.map(async (item) => {
    try {
      const params = new URLSearchParams({ query: item.title });
      if (item.mediaType) params.set("type", item.mediaType);
      const response = await fetch(`${SUPABASE_URL}/functions/v1/media-search?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return [item.key, ""] as const;
      const payload = await response.json();
      const results = Array.isArray(payload?.results) ? payload.results : Array.isArray(payload) ? payload : [];
      const normalizedTitle = item.title.toLowerCase().replace(/[^a-z0-9]+/g, "");
      const match = results.find((result: any) =>
        String(result?.title || result?.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "") === normalizedTitle
      ) || results[0];
      const image = match?.poster_url || match?.image || match?.image_url || match?.cover_url || "";
      return [item.key, String(image)] as const;
    } catch {
      return [item.key, ""] as const;
    }
  }));
  const imagesByKey = new Map(resolvedEntries.filter(([, image]) => Boolean(image)));

  return {
    ...data,
    bands: (data.bands || []).map((band) => ({
      ...band,
      people: band.people.map((person) => {
        if (!person.is_friend) return person;
        return {
          ...person,
          shared_titles: (person.shared_titles || []).map((item) => {
            const title = typeof item === "string" ? item : item.title || item.name || "";
            const mediaType = typeof item === "string" ? "" : item.media_type || "";
            const image = imagesByKey.get(`${mediaType.toLowerCase()}:${title.toLowerCase()}`);
            if (!image) return item;
            return typeof item === "string" ? { title: item, image_url: image } : { ...item, image_url: item.image_url || image };
          }),
        };
      }),
    })),
  };
}

export default function PeoplePage({ initialTribeId }: { initialTribeId?: string } = {}) {
  const { session, user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const automaticMatchBatches = useRef(0);
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  const [peopleSearchQuery, setPeopleSearchQuery] = useState("");
  const [relationshipStatus, setRelationshipStatus] = useState<"loading" | "none" | "pending">("none");
  const [isSendingRequest, setIsSendingRequest] = useState(false);
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const tabParam = params.get("tab");
  const tab: Tab = initialTribeId ? "tribes" : tabParam === "tribes" || tabParam === "creators" ? tabParam : "friends";
  const selectedSlug = params.get("tribe");
  const setTab = (next: Tab) => setLocation(`/people?tab=${next}`);
  const setTribe = (id?: string) => setLocation(id ? `/people/tribes/${encodeURIComponent(id)}` : "/people?tab=tribes");
  const openPerson = async (person: Person) => {
    if (person.is_friend) {
      setLocation(`/user/${person.id}`);
      return;
    }
    if (!user?.id) return;
    const { data } = await supabase
      .from("friendships")
      .select("status")
      .or(`and(user_id.eq.${user.id},friend_id.eq.${person.id}),and(user_id.eq.${person.id},friend_id.eq.${user.id})`)
      .maybeSingle();
    if (data?.status === "accepted") {
      setLocation(`/user/${person.id}`);
      return;
    }
    setRelationshipStatus(data?.status === "pending" ? "pending" : "none");
    setSelectedPerson(person);
  };
  const sendFriendRequest = async () => {
    if (!selectedPerson || !session?.access_token) return;
    setIsSendingRequest(true);
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/manage-friendships`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sendRequest", friendId: selectedPerson.id }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok && !String(result?.error || "").toLowerCase().includes("already")) {
        throw new Error(result?.error || "Unable to send friend request.");
      }
      queryClient.invalidateQueries({ queryKey: ["person-friendship-status", user?.id, selectedPerson.id] });
      queryClient.invalidateQueries({ queryKey: ["pending-requests"] });
      setSelectedPerson(null);
      toast({
        title: response.ok ? "Request sent" : "Request already pending",
        description: response.ok ? `Your request to ${nameFor(selectedPerson)} is on its way.` : "You already sent this person a friend request.",
      });
    } catch (error) {
      toast({ title: "Couldn’t send request", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    } finally {
      setIsSendingRequest(false);
    }
  };

  const affinityQuery = useQuery({
    queryKey: ["people-affinity-v9", user?.id], enabled: !!session?.access_token && (tab === "friends" || tab === "tribes"),
    queryFn: async () => {
      const data = await functionRequest<Affinity>("people-affinity", session!.access_token, { action: "load", batch_size: 25 });
      void hydrateFriendSharedTitleImages(data, session!.access_token).then((hydrated) => {
        queryClient.setQueryData<Affinity>(["people-affinity-v9", user?.id], (current) => {
          if (!current) return hydrated;
          const hydratedPeople = new Map(
            (hydrated.bands || []).flatMap((band) => band.people).map((person) => [person.id, person]),
          );
          return {
            ...current,
            bands: (current.bands || []).map((band) => ({
              ...band,
              people: band.people.map((person) => {
                const enriched = hydratedPeople.get(person.id);
                return enriched ? { ...person, shared_titles: enriched.shared_titles } : person;
              }),
            })),
          };
        });
      });
      return data;
    },
    staleTime: 60_000,
  });
  const tribesQuery = useQuery({
    queryKey: ["people-tribes-v6", user?.id], enabled: !!session?.access_token,
    queryFn: async () => hydrateTribeMediaImages(
      await functionRequest<TribesResponse>("people-tribes", session!.access_token, { action: "load" }),
      session!.access_token,
    ), staleTime: 60_000,
  });
  const moreMatches = useMutation({
    mutationFn: () => functionRequest<Affinity>("people-affinity", session!.access_token, { action: "more", cursor: affinityQuery.data?.next_cursor, batch_size: 25 }),
    onSuccess: (next) => queryClient.setQueryData<Affinity>(["people-affinity-v9", user?.id], (old) => {
      if (!old) return next;
      const mergedBands: Band[] = affinityBandOrder.flatMap((id) => {
        const band = next.bands?.find((candidate) => candidate.id === id)
          || old.bands?.find((candidate) => candidate.id === id);
        if (!band) return [];
        const previous = old.bands?.find((band) => band.id === id)?.people || [];
        const incoming = next.bands?.find((band) => band.id === id)?.people || [];
        const people = [...previous, ...incoming]
          .filter((person, index, all) => all.findIndex((candidate) => candidate.id === person.id) === index)
          .sort((a, b) => Number(b.is_friend) - Number(a.is_friend)
            || Number(b.match_score || 0) - Number(a.match_score || 0)
            || a.id.localeCompare(b.id));
        return [{ ...band, people }];
      });
      return {
        ...old,
        ...next,
        compared_now: (old.compared_now || 0) + (next.compared_now || 0),
        bands: mergedBands,
      };
    }),
  });
  useEffect(() => {
    automaticMatchBatches.current = 0;
  }, [user?.id]);
  useEffect(() => {
    if (!affinityQuery.data?.has_more || moreMatches.isPending || automaticMatchBatches.current >= 3) return;
    automaticMatchBatches.current += 1;
    moreMatches.mutate();
  }, [affinityQuery.data?.has_more, affinityQuery.data?.next_cursor, moreMatches.isPending]);
  const membership = useMutation({
    mutationFn: ({ slug, joined }: { slug: string; joined: boolean }) => functionRequest<TribesResponse>("people-tribes", session!.access_token, { action: joined ? "leave" : "join", slug }),
    onSuccess: async (data, variables) => {
      queryClient.setQueryData(["people-tribes-v6", user?.id], await hydrateTribeMediaImages(data, session!.access_token));
      toast({
        title: variables.joined ? "Group unfollowed" : "Following",
        description: variables.joined ? "You’ll no longer get updates from this group." : "You’ll see more from this group in Now.",
      });
    },
    onError: (error: Error) => toast({ title: "Couldn’t update membership", description: error.message }),
  });
  const creatorsQuery = useQuery({
    queryKey: ["people-followed-creators", user?.id], enabled: !!user?.id && tab === "creators",
    queryFn: async () => { const { data, error } = await supabase.from("followed_creators").select("creator_name,creator_role,creator_image,external_id,external_source").eq("user_id", user!.id); if (error) throw error; return data || []; },
  });
  const copyInvite = async () => {
    if (!user?.id) return;
    const url = `${APP_BASE}/invite/${user.id}`;
    try { if (typeof navigator.share === "function") await navigator.share({ title: "Join me on Consumed", text: "Compare your cross-media taste with me on Consumed.", url }); else await navigator.clipboard.writeText(url); toast({ title: "Invite ready", description: typeof navigator.share === "function" ? "Share sheet opened." : "Invite link copied." }); } catch { /* intentional cancellation */ }
  };
  const selectedTribe = tribesQuery.data?.tribes.find((tribe) => tribe.id === initialTribeId || tribe.slug === selectedSlug);
  const relatedPeople = (affinityQuery.data?.bands || [])
    .flatMap((band) => band.people)
    .filter((person, index, all) => all.findIndex((candidate) => candidate.id === person.id) === index)
    .sort((a, b) => Number(Boolean(b.profile_image_url || b.avatar_url || b.avatar)) - Number(Boolean(a.profile_image_url || a.avatar_url || a.avatar)));
  const tabs: Array<{ id: Tab; label: string; Icon: React.ComponentType<{ size?: number | string; strokeWidth?: number | string; "aria-hidden"?: boolean | "true" | "false" }> }> = [
    { id: "friends", label: "Friends", Icon: Users },
    { id: "tribes", label: "Tribes", Icon: TribesOverlapIcon },
    { id: "creators", label: "Tastemakers", Icon: Crown },
  ];
  return <div className="min-h-[100dvh] bg-[#fbf8f5] pb-28 text-[#201c29]">
    <Navigation />
    <header
      className="px-4 pt-5 pb-5 text-white"
      style={{ background: "linear-gradient(to right, #0a0a0f 0%, #12121f 50%, #2d1f4e 100%)" }}
    >
      <div className="mx-auto max-w-3xl text-center">
        <h1
          className="text-[28px] leading-[1.12] tracking-[-.02em] text-white"
          style={{ fontFamily: "Poppins, sans-serif", fontWeight: 600 }}
        >
          People
        </h1>
      </div>
    </header>
    <div className="bg-[#fbf8f5] px-4 pt-4">
      <nav className="mx-auto grid w-full max-w-3xl grid-cols-3 rounded-full bg-[#f0eff2] p-[3px]" role="tablist" aria-label="People sections">
        {tabs.map(({ id, label, Icon }) => <button
          key={id}
          onClick={() => setTab(id)}
          role="tab"
          aria-selected={tab === id}
          className={`flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full px-2 text-center text-[13px] font-medium leading-tight transition-[color,background-color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7040dc] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f0eff2] sm:gap-2 sm:px-4 sm:text-sm ${
            tab === id
              ? "bg-[#7040dc] text-white shadow-[0_1px_3px_rgba(48,25,93,0.18)]"
              : "text-[#64636d] hover:bg-[#e9e7ed] hover:text-[#35333d]"
          }`}
        >
          <Icon size={id === "creators" ? 16 : 19} strokeWidth={tab === id ? 2.25 : 1.8} aria-hidden="true" />
          <span className="whitespace-nowrap">{label}</span>
        </button>)}
      </nav>
    </div>
    <main className="mx-auto max-w-3xl px-4">

       {tab === "friends" && <Friends query={affinityQuery} more={moreMatches} onSelectPerson={openPerson} onInvite={copyInvite} userId={user?.id} searchQuery={peopleSearchQuery} onSearchQueryChange={setPeopleSearchQuery} />}
      {tab === "tribes" && <Tribes query={tribesQuery} selected={selectedTribe} onSelect={setTribe} membership={membership} relatedPeople={relatedPeople} />}
      {tab === "creators" && <Creators query={creatorsQuery} />}
    </main>
    <Dialog open={!!selectedPerson} onOpenChange={(open) => !open && setSelectedPerson(null)}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-3xl border-violet-100 bg-white px-6 py-9 text-center text-[#211b31] shadow-2xl">
        <DialogHeader className="items-center">
          {selectedPerson && <Avatar person={selectedPerson} />}
          <DialogTitle className="pt-3 text-2xl font-bold tracking-tight text-[#211b31]">
            {selectedPerson ? nameFor(selectedPerson) : "Consumed member"}
          </DialogTitle>
          {selectedPerson?.user_name && <p className="text-sm text-gray-500">@{selectedPerson.user_name}</p>}
          <DialogDescription className="pt-5 text-center">
            <span className="block text-lg font-bold text-[#211b31]">Their profile is for friends</span>
            <span className="mt-2 block text-sm leading-relaxed text-gray-500">
              Connect to see their Entertainment DNA, ratings, lists, and what they’re consuming.
            </span>
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 flex justify-center">
          {relationshipStatus === "loading" ? (
            <button disabled className="inline-flex items-center rounded-full bg-gray-200 px-6 py-2.5 text-sm font-bold text-gray-500">
              <Loader2 size={17} className="mr-2 animate-spin" /> Checking connection
            </button>
          ) : relationshipStatus === "pending" ? (
            <button onClick={() => setSelectedPerson(null)} className="inline-flex items-center rounded-full bg-gray-200 px-6 py-2.5 text-sm font-bold text-gray-600">
              <Clock size={17} className="mr-2" /> Request Pending
            </button>
          ) : (
            <button
              onClick={sendFriendRequest}
              disabled={isSendingRequest}
              className="inline-flex items-center rounded-full bg-violet-700 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-violet-800 disabled:opacity-60"
            >
              {isSendingRequest ? <Loader2 size={17} className="mr-2 animate-spin" /> : <Users size={17} className="mr-2" />}
              {isSendingRequest ? "Sending…" : "Add Friend"}
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  </div>;
}

type FriendsProps = {
  query: ReturnType<typeof useQuery<Affinity>>;
  more: ReturnType<typeof useMutation<Affinity, Error, void>>;
  onSelectPerson: (person: Person) => void;
  onInvite: () => void;
  userId?: string;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
};

function Friends(props: FriendsProps) {
  return <>
    <FriendsContent {...props} />
    {props.userId && <BlockedPeopleList userId={props.userId} />}
  </>;
}

function FriendsContent({ query, more, onSelectPerson, onInvite, userId, searchQuery, onSearchQueryChange }: FriendsProps) {
  const managerSearchProps = {
    searchQuery,
    onSearchQueryChange,
    hideBlockedSection: true,
    hideBlockActions: true,
    searchPlaceholder: "Search friends and users",
    searchInputLabel: "Search friends and users",
    noUsersMessage: "No friends or users found. Try a different search.",
  };
  if (query.isLoading) return <section className="mt-7"><FriendsHeader />{userId && <div className="mb-10"><FriendsManager userId={userId} {...managerSearchProps} /></div>}<div className="space-y-3"><div className="h-5 w-36 animate-pulse rounded bg-[#e6e0e7]" />{[1, 2].map((item) => <div key={item} className="h-[252px] animate-pulse rounded-[22px] bg-[#e6e0e7]" />)}</div></section>;
  const data = query.data;
  if (query.isError) return <section className="mt-7"><FriendsHeader /><ErrorState onRetry={() => query.refetch()} />{userId && <div className="mt-8"><FriendsManager userId={userId} {...managerSearchProps} /></div>}</section>;
  if (!data?.ready) {
    const count = data?.readiness?.tracked_items ?? data?.readiness?.item_count ?? 0;
    const needed = data?.readiness?.items_needed ?? Math.max(0, 10 - count);
    return <section className="mt-7">
      <FriendsHeader />
      {userId && <div className="mb-10"><FriendsManager userId={userId} {...managerSearchProps} /></div>}
      <div className="border-t border-[#e2dbe5] pt-7">
        <p className="text-[10px] font-medium uppercase tracking-[.18em] text-[#817786]">People you might click with</p>
        <div className="mt-3 rounded-[18px] border border-dashed border-[#d6ceda] px-5 py-6">
          <p className="text-sm font-bold text-[#3b2c47]">Your taste matches are getting ready.</p>
          <p className="mt-1 text-sm leading-5 text-[#746b7b]">
            {needed > 0
              ? `Track ${needed} more ${needed === 1 ? "item" : "items"} to start seeing people with overlapping taste.`
              : "We’ll add compatible people here as more members build their Entertainment DNA."}
          </p>
          {needed > 0 && <Link href="/add" className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-[#513879]">Track more <ArrowUpRight size={15} /></Link>}
        </div>
      </div>
    </section>;
  }
  const ordered = affinityBandOrder.map((id) => ({ id, people: data.bands?.find((band) => band.id === id)?.people || [] })).filter((band) => band.people.length);
  const friendMatchScores = Object.fromEntries(
    ordered.flatMap((band) => band.people)
      .filter((person) => person.is_friend && person.match_score != null)
      .map((person) => [person.id, Math.round(person.match_score || 0)])
  );
  const closestFriend = ordered
    .flatMap((band) => band.people)
    .filter((person) => person.is_friend && person.match_score != null)
    .sort((a, b) => (b.match_score || 0) - (a.match_score || 0))[0];
  const discoverable = ordered.map((band) => ({ ...band, people: band.people.filter((person) => !person.is_friend) })).filter((band) => band.people.length);
  const featured = discoverable.flatMap((band) => band.people.map((person) => ({ person, band }))).sort((a, b) => (b.person.match_score || 0) - (a.person.match_score || 0)).slice(0, 2);
  const featuredIds = new Set(featured.map(({ person }) => person.id));
  const remaining = discoverable
    .filter((band) => band.id !== "wildcards")
    .flatMap((band) => band.people)
    .filter((person) => !featuredIds.has(person.id));
  return <section className="mt-5 space-y-5">
    <div className="rounded-[24px] bg-white px-5 py-5 shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-7 sm:py-6">
      <FriendsHeader />
      {userId && <FriendsManager userId={userId} matchScores={friendMatchScores} featuredFriend={closestFriend} {...managerSearchProps} />}
    </div>
    <div className="rounded-[24px] bg-white px-5 py-5 shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-7 sm:py-6">
      <h2
        className="text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-[#201c29] sm:text-[26px]"
        style={{ fontFamily: "Poppins, sans-serif" }}
      >
        Find New Friends
      </h2>
      <p className="mt-1 mb-4 text-xs font-medium text-[#7c5ca8]">People you might click with</p>
       {featured.length > 0 ? <div className="grid gap-3 lg:grid-cols-2">{featured.map(({ person }) => <FeaturedMatch key={person.id} person={person} onSelect={onSelectPerson} />)}</div> : <div className="rounded-[20px] border border-[#ebe5f2] bg-[#fcfafd] px-5 py-6 text-sm text-[#6f687a]"><p className="font-semibold text-[#201c29]">No new taste matches yet.</p><p className="mt-1 leading-5">We’ll add compatible people here as more members build their Entertainment DNA.</p></div>}
    </div>
     {remaining.length > 0 && <div className="rounded-[24px] bg-white px-5 py-5 shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-7 sm:py-6"><div className="mb-3 flex items-end justify-between"><div><h3 className="text-[20px] font-semibold leading-[1.12] tracking-[-0.035em] text-[#201c29]" style={{ fontFamily: "Poppins, sans-serif" }}>More people to explore</h3><p className="mt-0.5 text-xs text-[#7b7180]">Every overlap is a place to start.</p></div></div><div className="divide-y divide-[#f0edf3]">{remaining.map((person) => <MatchRow key={person.id} person={person} onSelect={onSelectPerson} />)}</div></div>}
    {data.has_more && <button disabled={more.isPending} onClick={() => more.mutate()} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#7040dc] hover:text-[#5b30bd] disabled:opacity-50">Compare more people <ChevronRight size={15} /></button>}
  </section>;
}

function FriendsHeader() {
  return <div className="mb-4"><p className="text-[11px] font-semibold uppercase tracking-[.12em] text-[#7c5ca8]">Friends & Matches</p><h2 className="mt-1 text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-[#201c29] sm:text-[26px]" style={{ fontFamily: "Poppins, sans-serif" }}>Your circle.</h2><p className="mt-1 text-sm leading-5 text-[#6f687a]">Friends you know. People you might want to.</p></div>;
}

function FeaturedMatch({ person, onSelect }: { person: Person; onSelect: (person: Person) => void }) {
  const shared = (person.shared_titles || []).map((item) => typeof item === "string" ? { title: item } : { ...item, title: item.title || item.name }).filter((item): item is { title: string; image_url?: string | null; media_type?: string } => Boolean(item.title));
  const posters = shared.filter((item) => Boolean(item.image_url)).slice(0, 3);
  const totalShared = (person.shared_titles?.length || 0) + (person.shared_genres?.length || 0) + (person.shared_creators?.length || 0);
  return <div className="overflow-hidden rounded-[20px] border border-[#ebe5f2] bg-[#fcfafd] transition-colors hover:border-[#d5c6ea] hover:bg-white">
    <button type="button" onClick={() => onSelect(person)} className="group relative block w-full p-4 text-left transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7040dc] focus-visible:ring-inset">
    <div className="relative flex items-start gap-3"><Avatar person={person} /><div className="flex h-10 min-w-0 flex-1 flex-col justify-center"><p className="truncate text-[15px] font-semibold leading-none text-[#201c29]">{nameFor(person)}</p><span className="mt-1.5 w-fit rounded-full bg-[#efe7fa] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[.06em] text-[#6639c8]">New match</span></div><div className="text-right"><p className="text-2xl font-semibold leading-none tracking-[-0.04em] text-[#7040dc]" style={{ fontFamily: "Poppins, sans-serif" }}>{Math.round(person.match_score || 0)}%</p></div></div>
    <div className="relative mt-3.5"><p className="mb-2 text-[11px] font-semibold uppercase tracking-[.08em] text-[#7c5ca8]">You both love</p>{posters.length ? <div className="flex gap-2">{posters.map((item, tileIndex) => <SharedTitleTile key={`${item.title}-${tileIndex}`} item={item} />)}{totalShared > posters.length && <div className="flex aspect-[4/5] w-[64px] shrink-0 flex-col items-center justify-center rounded-xl bg-[#efe7fa] text-[#6639c8]"><span className="text-base font-semibold">+{totalShared - posters.length}</span><span className="text-[9px] font-medium">more</span></div>}</div> : <p className="line-clamp-2 text-xs leading-5 text-[#6f687a]">{shared.slice(0, 3).map((item) => item.title).join(" · ") || "Your taste profiles were compared across media."}</p>}</div>
    <div className="relative mt-4 flex items-center justify-between border-t border-[#f0edf3] pt-3 text-xs font-semibold text-[#7040dc]"><span>{totalShared ? `${totalShared} thing${totalShared === 1 ? "" : "s"} in common` : "Taste profile compared"}</span><ChevronRight size={15} className="transition-transform duration-200 group-hover:translate-x-0.5" /></div>
    </button>
    <div className="mx-4 mb-3"><PersonFriendAction personId={person.id} name={nameFor(person)} isFriend={person.is_friend} /></div>
  </div>;
}

function SharedTitleTile({ item }: { item: { title: string; image_url?: string | null } }) {
  return <div className="aspect-[4/5] w-[64px] shrink-0 overflow-hidden rounded-xl bg-[#eeebf3] shadow-sm"><img src={item.image_url || ""} alt={item.title} className="h-full w-full object-cover" loading="lazy" /></div>;
}

function MatchRow({ person, onSelect }: { person: Person; onSelect: (person: Person) => void }) {
  return <div className="group flex min-h-[62px] w-full items-center gap-2 rounded-xl px-1 py-2.5 text-left transition hover:bg-[#faf8fc]">
    <button type="button" onClick={() => onSelect(person)} className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7040dc]">
      <Avatar person={person} small /><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><p className="truncate text-sm font-semibold text-[#201c29]">{nameFor(person)}</p><span className="shrink-0 rounded-full bg-[#efe7fa] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[.06em] text-[#6639c8]">New match</span></div><p className="truncate text-xs text-[#6f687a]">{evidenceFor(person)}</p></div><span className="text-base font-semibold text-[#7040dc]" style={{ fontFamily: "Poppins, sans-serif" }}>{Math.round(person.match_score || 0)}%</span>
    </button>
    <PersonFriendAction personId={person.id} name={nameFor(person)} isFriend={person.is_friend} />
  </div>;
}

function Tribes({ query, selected, onSelect, membership, relatedPeople }: { query: ReturnType<typeof useQuery<TribesResponse>>; selected?: Tribe; onSelect: (slug?: string) => void; membership: ReturnType<typeof useMutation<TribesResponse, Error, { slug: string; joined: boolean }>>; relatedPeople: Person[] }) {
  if (query.isLoading) return <div className="mt-7 grid gap-3 sm:grid-cols-2">{[1, 2, 3, 4].map((item) => <div key={item} className="h-44 animate-pulse rounded-2xl bg-[#e6e0e7]" />)}</div>;
  if (query.isError) return <div className="mt-7"><ErrorState onRetry={() => query.refetch()} /></div>;
  const isReady = Boolean(query.data?.readiness?.ready);
  const tribes = query.data?.tribes || [];
  const displayTribes = tribes
    .map((tribe, originalIndex) => ({ tribe, originalIndex }))
    .sort((a, b) => {
      const overallDifference = Number(groupConnectionKind(b.tribe) === "overall") - Number(groupConnectionKind(a.tribe) === "overall");
      if (overallDifference) return overallDifference;
      if (groupConnectionKind(a.tribe) === "overall" && groupConnectionKind(b.tribe) === "overall") return b.tribe.fit_score - a.tribe.fit_score;
      return a.originalIndex - b.originalIndex;
    })
    .map(({ tribe }) => tribe);
  const overallTribeSlug = displayTribes.find((tribe) => groupConnectionKind(tribe) === "overall")?.slug;
  if (selected) return <TribeDetail tribe={selected} onBack={() => onSelect()} membership={membership} personalized={isReady} allowOverall={selected.slug === overallTribeSlug} />;
  return <section id="tribe-list" className="mt-5 scroll-mt-4 space-y-5">
    <div className="rounded-[24px] bg-white px-5 py-5 shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-7 sm:py-6">
      <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-[#7c5ca8]">Tribes</p>
      <h2 className="mt-1 text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-[#201c29] sm:text-[26px]" style={{ fontFamily: "Poppins, sans-serif" }}>Where your DNA fits.</h2>
      <p className="mt-1.5 text-sm leading-5 text-[#6f687a]">Find communities built around what you love — and discover what to watch, read, play, and talk about next.</p>
      {!isReady && <div className="mt-4 rounded-[18px] border border-[#ebe5f2] bg-[#fcfafd] p-4"><p className="text-sm font-semibold text-[#201c29]">Explore taste groups now</p><p className="mt-1 text-sm leading-5 text-[#6f687a]">Track {query.data?.readiness?.items_needed || 10} more {(query.data?.readiness?.items_needed || 10) === 1 ? "item" : "items"} to reveal which groups share the most with you.</p><Link href="/add" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#7040dc]">Track more <ArrowUpRight size={15} /></Link></div>}
    </div>
    {!displayTribes.length ? <div className="rounded-[24px] bg-white px-5 py-8 text-sm text-[#6f687a] shadow-[0_2px_6px_rgba(26,18,43,0.05)]">There are no taste groups to recommend right now.</div> :
      <div className="grid gap-4">{displayTribes.map((tribe, index) => {
        const accent = tribe.accent_color || ["#ee9a45", "#e43b8d", "#8661c5", "#7da649"][index % 4];
        const media = tribe.media.filter((item) => item.title?.trim()).slice(0, 3);
        const typeLabels = Array.from(new Set(media.map((item) => item.media_type?.trim()).filter(Boolean)))
          .slice(0, 3)
          .map((type) => mediaTypeLabel(type));
        const matchedTypeLabels = tribe.evidence
          .filter((item) => (item.type || "").toLowerCase() === "media_type")
          .map((item) => mediaTypeLabel(item.value || item.label || ""))
          .filter(Boolean);
        const genreLabels = tribe.evidence
          .filter((item) => `${item.group || ""} ${item.type || ""}`.toLowerCase().includes("genre"))
          .map((item) => item.value || item.label || "")
          .filter(Boolean);
        const affinityTags = Array.from(new Set(isReady ? [...matchedTypeLabels, ...genreLabels] : typeLabels)).slice(0, 3);
        const positioning = groupAffinityPositioning(tribe, tribe.slug === overallTribeSlug);
        const cardPeople = tribe.members.length
          ? tribe.members.slice(0, 4)
          : relatedPeople.length
            ? Array.from({ length: Math.min(4, relatedPeople.length) }, (_, offset) => relatedPeople[(index * 2 + offset) % relatedPeople.length])
            : [];
        return <button
            key={tribe.slug}
            onClick={() => onSelect(tribe.id)}
          className="group relative overflow-hidden rounded-[24px] bg-white px-5 py-5 text-left shadow-[0_2px_6px_rgba(26,18,43,0.05)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(48,25,93,0.09)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7040dc] focus-visible:ring-offset-2 sm:px-7 sm:py-6"
        >
          <div>
            {isReady && <TribeLabel>{Math.round(tribe.fit_score)}% overlap</TribeLabel>}
            <h3 className={`${isReady ? "mt-2" : ""} text-[19px] font-semibold leading-[1.18] tracking-[-0.03em] text-[#201c29] sm:text-[21px]`} style={{ fontFamily: "Poppins, sans-serif" }}>{positioning.title}</h3>
            <p className="mt-1.5 text-sm leading-5 text-[#6f687a]">{positioning.line}</p>
          </div>
          {!isReady && media.length > 0 && <div className="mt-4 flex gap-2">
            {media.map((item, mediaIndex) => <div key={`${item.id}-${mediaIndex}`} className="relative aspect-[4/5] w-[58px] shrink-0 overflow-hidden rounded-lg bg-[#eeebf3] shadow-sm">
              {item.image_url
                ? <img src={item.image_url} alt={item.title} className="h-full w-full object-cover" />
                : <div className="flex h-full items-end p-2 text-[9px] font-bold leading-tight text-white" style={{ background: `linear-gradient(145deg, ${accent}, ${tribe.accent_color_2 || "#4d6e9b"})` }}>{item.title}</div>}
            </div>)}
          </div>}
          {affinityTags.length > 0 && <p className="mt-3 text-[11px] font-semibold text-[#7c5ca8]">{affinityTags.join(" · ")}</p>}
          <div className="mt-4 border-t border-[#f0edf3] pt-4">
            <div className="flex items-center gap-3">
              {cardPeople.length > 0 && <AvatarStack people={cardPeople} />}
              <span className="text-xs font-medium text-[#6f687a]">
                {tribe.member_count > 0 ? `${compactCount(tribe.member_count)} ${tribe.member_count === 1 ? "person" : "people"} in this group` : "People with related taste"}
              </span>
            </div>
            <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-[#7040dc]">See what they’re into <ArrowRight size={15} className="transition group-hover:translate-x-0.5" /></span>
          </div>
        </button>;
      })}</div>}
  </section>;
}

function TribeDetail({ tribe, onBack, membership, personalized, allowOverall }: { tribe: Tribe; onBack: () => void; membership: ReturnType<typeof useMutation<TribesResponse, Error, { slug: string; joined: boolean }>>; personalized: boolean; allowOverall: boolean }) {
  const { toast } = useToast();
  const [showPeople, setShowPeople] = useState(false);
  const [takeMediaToAdd, setTakeMediaToAdd] = useState<{ media: TribeMedia; authorId: string; takeId: string } | null>(null);
  const positioning = groupAffinityPositioning(tribe, allowOverall);
  const connectionMedia = tribe.media.filter((item) => item.title?.trim()).slice(0, 3);
  const lovedMedia = (tribe.loved_media || []).filter((item) => item.title?.trim()).slice(0, 6);
  const trendingMedia = (tribe.trending_media || []).filter((item) => item.title?.trim()).slice(0, 6);
  const groupPeople = (tribe.people?.length ? tribe.people : tribe.members).slice(0, 8);
  const recentTakes = (tribe.recent_takes || []).slice(0, 3);
  const share = async () => {
    const previewKind = groupConnectionKind(tribe, allowOverall);
    const url = `${APP_BASE}/people/tribes/${encodeURIComponent(tribe.id)}?preview=${encodeURIComponent(previewKind)}`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "People with taste like yours", text: "Take a look at this taste group on Consumed.", url });
      } else {
        await navigator.clipboard.writeText(url);
      }
      toast({ title: typeof navigator.share === "function" ? "Share sheet opened" : "Group link copied" });
    } catch { /* intentional cancellation */ }
  };
  return <section className="mt-7"><button onClick={onBack} className="mb-5 inline-flex items-center gap-1 text-sm font-bold text-[#543d72]"><ArrowLeft size={16} /> All taste groups</button>
    <div className="overflow-hidden rounded-[24px] bg-white shadow-[0_2px_6px_rgba(26,18,43,0.05)]"><div className="bg-white p-5 sm:p-6"><div>{personalized && <TribeLabel>{Math.round(tribe.fit_score)}% overlap</TribeLabel>}<h2 className={`${personalized ? "mt-2" : ""} max-w-xl text-2xl font-semibold leading-[1.12] tracking-[-0.04em] text-[#201c29] sm:text-3xl`} style={{ fontFamily: "Poppins, sans-serif" }}>{positioning.title}</h2><p className="mt-2.5 max-w-xl text-sm leading-5 text-[#6f687a]">{positioning.line}</p></div>
      <div className="mt-4 flex flex-wrap gap-2">{personalized && <button disabled={membership.isPending} onClick={() => membership.mutate({ slug: tribe.slug, joined: tribe.is_member })} className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition ${tribe.is_member ? "border border-[#bdb0c4] bg-[#fbf9fa] text-[#4e3d58]" : "bg-[#4f3373] text-[#faf8fb] hover:bg-[#432965]"}`}>{tribe.is_member && <Check size={15} />}{membership.isPending ? "Updating…" : tribe.is_member ? "Following" : "Follow group"}</button>}<button onClick={share} className="inline-flex items-center gap-2 rounded-full border border-[#bdb0c4] bg-[#fbf9fa]/80 px-4 py-2 text-sm font-bold text-[#503c61]"><Share2 size={15} /> Share</button></div>
      {groupPeople.length > 0 && <button type="button" aria-expanded={showPeople} onClick={() => setShowPeople((open) => !open)} className="mt-4 flex w-full items-center border-t border-[#ded8d2] pt-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#67447c]">
        <span className="flex shrink-0 -space-x-2">{groupPeople.slice(0, 4).map((person) => <span key={person.id} className="rounded-full border-2 border-[#fffdf9]"><Avatar person={person} small /></span>)}</span>
        <span className="ml-3 min-w-0 flex-1 text-sm font-bold text-[#493654]">People in this group</span>
        <span className="mr-2 text-xs font-semibold text-[#74677a]">{groupPeople.length}</span>
        <ChevronRight size={17} className={`text-[#67447c] transition-transform ${showPeople ? "rotate-90" : ""}`} />
      </button>}</div>
       {showPeople && groupPeople.length > 0 && <div className="border-t border-[#f0edf3] bg-white p-4 sm:p-5"><div className="grid gap-2">{groupPeople.map((person) => <div key={person.id} className="flex items-center gap-2 rounded-[18px] border border-[#ebe5f2] bg-[#fcfafd] p-3"><Link href={`/user/${encodeURIComponent(person.id)}`} className="flex min-w-0 flex-1 items-center gap-3"><Avatar person={person} /><span className="min-w-0 flex-1 truncate text-sm font-semibold text-[#201c29]">{nameFor(person)}</span>{person.match_score != null && <span className="text-base font-semibold text-[#7040dc]" style={{ fontFamily: "Poppins, sans-serif" }}>{Math.round(person.match_score)}%</span>}</Link><PersonFriendAction personId={person.id} name={nameFor(person)} isFriend={person.is_friend} /></div>)}</div></div>}
      {!personalized && connectionMedia.length > 0 && <div className="bg-[#fffdf9] p-6 sm:p-8"><TribeLabel>Examples from this group</TribeLabel><MediaShelf media={connectionMedia} tribe={tribe} /></div>}
      {lovedMedia.length > 0 && <div className="border-t border-[#e4ded8] bg-[#fffdf9] p-6 sm:p-8"><TribeLabel>Loved by this group</TribeLabel><p className="mt-2 text-sm text-[#746b7b]">Things you haven’t consumed yet that people with this taste rate highly.</p><MediaShelf media={lovedMedia} tribe={tribe} metric="loved" /></div>}
      {trendingMedia.length > 0 && <div className="border-t border-[#e4ded8] bg-[#fcfaf6] p-6 sm:p-8"><TribeLabel>Trending with this group</TribeLabel><p className="mt-2 text-sm text-[#746b7b]">What people with this taste have been tracking and discussing lately.</p><MediaShelf media={trendingMedia} tribe={tribe} metric="trending" /></div>}
      {recentTakes.length > 0 && <div className="border-t border-[#e4ded8] bg-[#fffdf9] p-6 sm:p-8"><TribeLabel>What they’re talking about</TribeLabel><div className="mt-4 space-y-3">{recentTakes.map((take) => {
        const mediaHref = mediaDetailHref(take.media);
        return <article key={take.id} className="rounded-2xl border border-[#e1d9e3] bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2">{take.author.avatar_url ? <img src={take.author.avatar_url} alt="" className="h-7 w-7 rounded-full object-cover" /> : <span className="grid h-7 w-7 place-items-center rounded-full bg-[#e5dff3] text-[9px] font-bold text-[#4c3972]">{initials(take.author.display_name)}</span>}<span className="text-xs font-bold text-[#3b2c47]">{take.author.display_name}</span></div>
          {take.media?.title && (
            <div className="mt-3 flex items-center justify-between gap-2">
              {mediaHref
                ? <Link href={mediaHref} className="block truncate text-xs font-bold uppercase tracking-[.08em] text-[#67447c] hover:underline focus:outline-none focus-visible:underline">{take.media.title}</Link>
                : <p className="truncate text-xs font-bold uppercase tracking-[.08em] text-[#67447c]">{take.media.title}</p>}
              {mediaHref && (
                <button
                  type="button"
                  onClick={() => setTakeMediaToAdd({ media: take.media!, authorId: take.author.id, takeId: take.id })}
                  aria-label={`Add ${take.media.title} to your lists`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#d8c8f1] bg-[#f4eefb] px-2.5 py-0.5 text-[11px] font-semibold text-[#6639c8] hover:bg-[#ebe0f8]"
                >
                  <Plus size={12} /> Add
                </button>
              )}
            </div>
          )}
          <Link href={`/post/${encodeURIComponent(take.id)}`} className="block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#67447c]">
            <p className="mt-1 line-clamp-3 text-sm leading-5 text-[#544b58]">“{take.content}”</p>
            <p className="mt-3 text-xs font-semibold text-[#85798b]">♥ {take.likes_count || 0} · {take.comments_count || 0} replies</p>
          </Link>
        </article>;
      })}</div></div>}
      {takeMediaToAdd && (
        <QuickAddListSheet
          isOpen
          onClose={() => setTakeMediaToAdd(null)}
          media={{
            title: takeMediaToAdd.media.title,
            mediaType: normalizedGroupMediaType(takeMediaToAdd.media.media_type) === "shows" ? "tv" : (takeMediaToAdd.media.media_type || "movie").trim().toLowerCase(),
            imageUrl: takeMediaToAdd.media.image_url,
            externalId: takeMediaToAdd.media.external_id?.trim(),
            externalSource: takeMediaToAdd.media.external_source?.trim(),
            creator: takeMediaToAdd.media.creator,
          }}
          attribution={{
            ownerUserId: takeMediaToAdd.authorId,
            sourceType: "tribe_post",
            sourceId: takeMediaToAdd.takeId,
          }}
        />
      )}
     </div>
  </section>;
}

function mediaDetailHref(item?: TribeMedia) {
  const mediaId = item?.external_id?.trim();
  const mediaSource = item?.external_source?.trim();
  const mediaType = normalizedGroupMediaType(item?.media_type) === "shows" ? "tv" : (item?.media_type || "movie").trim().toLowerCase();
  return mediaId && mediaSource
    ? `/media/${encodeURIComponent(mediaType)}/${encodeURIComponent(mediaSource)}/${mediaId.split("/").map(encodeURIComponent).join("/")}`
    : "";
}

function MediaShelf({ media, tribe, metric }: { media: TribeMedia[]; tribe: Tribe; metric?: "loved" | "trending" }) {
  const [selectedMedia, setSelectedMedia] = useState<TribeMedia | null>(null);
  return <><div className="mt-4 flex gap-3 overflow-x-auto pb-1">{media.map((item, index) => {
    const href = mediaDetailHref(item);
    const card = <article className="w-28 shrink-0"><div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-[#ddd6e0]">{item.image_url ? <img src={item.image_url} alt={item.title} className="h-full w-full object-cover" /> : <div className="flex h-full flex-col justify-between p-3 text-white" style={{ background: `linear-gradient(145deg, ${tribe.accent_color || "#745386"}, ${tribe.accent_color_2 || "#4d6e9b"})` }}><span className="text-[9px] font-bold uppercase tracking-[.14em] text-white/65">{item.media_type}</span><span className="font-serif text-xl text-white/90">0{index + 1}</span></div>}</div><p className="mt-2 line-clamp-2 text-xs font-bold">{item.title}</p>{metric === "loved" && <p className="mt-1 text-[10px] font-semibold text-[#6f5a7d]">{item.like_percent != null ? `${item.like_percent}% liked it` : ""}{item.like_percent != null && item.avg_rating != null ? " · " : ""}{item.avg_rating != null ? `${item.avg_rating} ★` : ""}</p>}{metric === "trending" && item.people_count != null && <p className="mt-1 text-[10px] font-semibold text-[#6f5a7d]">{item.people_count} {item.people_count === 1 ? "person" : "people"} lately</p>}{!metric && item.creator && <p className="truncate text-[11px] text-[#7b7180]">{item.creator}</p>}</article>;
    return <div key={`${item.id || item.external_source || item.title}-${index}`} className="relative shrink-0">
      {href
        ? <Link href={href} className="block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#67447c]">{card}</Link>
        : card}
      <button
        type="button"
        onClick={() => setSelectedMedia(item)}
        disabled={!href}
        aria-label={`Add ${item.title} to your lists`}
        title={href ? "Add to your lists" : "Media details unavailable"}
        className="absolute right-2 top-[6.25rem] flex h-8 w-8 items-center justify-center rounded-full border border-white/20 transition-all active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#67447c] disabled:opacity-40"
        style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
      >
        <Plus size={16} className="text-white" aria-hidden="true" />
      </button>
    </div>;
  })}</div>
    {selectedMedia && <QuickAddListSheet
      isOpen
      onClose={() => setSelectedMedia(null)}
      media={{
        title: selectedMedia.title,
        mediaType: normalizedGroupMediaType(selectedMedia.media_type) === "shows" ? "tv" : (selectedMedia.media_type || "movie").trim().toLowerCase(),
        imageUrl: selectedMedia.image_url,
        externalId: selectedMedia.external_id?.trim(),
        externalSource: selectedMedia.external_source?.trim(),
        creator: selectedMedia.creator,
      }}
      elevated
    />}
  </>;
}

type TastemakerItem = {
  id: string;
  user_name: string;
  display_name: string;
  avatar: string | null;
  tagline: string;
  archetype_label?: string | null;
  favorite_genres?: string[];
  recent_posters?: Array<{ title: string; media_type: string; image_url: string | null }>;
  poster_context?: "favorites" | "recent" | "want_to";
  is_featured: boolean;
  is_following: boolean;
};

type TastemakersResponse = {
  featured: TastemakerItem[];
  tastemakers: TastemakerItem[];
  search_results: TastemakerItem[] | null;
  following_ids: string[];
};

function TastemakerCard({
  person,
  onToggleFollow,
  busy,
  isSelf = false,
}: {
  person: TastemakerItem;
  onToggleFollow: (person: TastemakerItem) => void;
  busy: boolean;
  isSelf?: boolean;
}) {
  const genres = person.favorite_genres || [];
  const posters = person.recent_posters || [];
  const subtitle = person.is_featured
    ? person.tagline || "Featured Tastemaker"
    : person.archetype_label || "Top Tastemaker";
  const posterHeading =
    person.poster_context === "favorites"
      ? "Favorites"
      : person.poster_context === "want_to"
        ? "On their radar"
        : "Recently added";

  return (
    <div
      className="py-4 first:pt-1 last:pb-1"
      data-testid={`tastemaker-row-${person.id}`}
    >
      {/* Header: avatar + name + purple subtitle + right chevron (and Follow for others) */}
      <div className="flex items-center gap-3">
        <Link
          href={`/u/${encodeURIComponent(person.id)}`}
          className="flex min-w-0 flex-1 items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7040dc] rounded-xl"
        >
          {person.avatar ? (
            <img
              src={person.avatar}
              alt={person.display_name}
              className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-[#e6e0e9]"
            />
          ) : (
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#efe7fa] text-sm font-bold text-[#6639c8]">
              {initials(person.display_name)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p
              className="truncate text-[17px] font-semibold leading-tight text-[#1a1625]"
              style={{ fontFamily: "Poppins, sans-serif" }}
            >
              {person.display_name}
            </p>
            <p className="mt-0.5 truncate text-[13.5px] font-medium text-[#6c4bc5]">
              {subtitle}
            </p>
          </div>
          {isSelf && <ChevronRight size={20} className="shrink-0 text-[#6f687a]" />}
        </Link>
        {!isSelf && (
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onToggleFollow(person)}
              data-testid={`tastemaker-follow-${person.id}`}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                person.is_following
                  ? "border border-[#d8c8f1] bg-[#f4eefb] text-[#6639c8]"
                  : "border border-[#dad3e0] bg-white text-[#201c29] hover:border-[#7040dc] hover:text-[#7040dc]"
              }`}
            >
              {busy ? (
                <Loader2 size={12} className="animate-spin" />
              ) : person.is_following ? (
                <>
                  <Check size={12} />
                  Following
                </>
              ) : (
                <>
                  <Plus size={12} />
                  Follow
                </>
              )}
            </button>
            <Link
              href={`/u/${encodeURIComponent(person.id)}`}
              aria-label={`View ${person.display_name}`}
              className="text-[#6f687a] hover:text-[#201c29]"
            >
              <ChevronRight size={20} />
            </Link>
          </div>
        )}
      </div>

      {/* Dot-separated genres line */}
      {genres.length > 0 && (
        <p className="mt-3 text-[13.5px] leading-snug text-[#6f687a]">
          {genres.join(" · ")}
        </p>
      )}

      {/* Label above + 3 large rounded posters */}
      {posters.length > 0 && (
        <Link
          href={`/u/${encodeURIComponent(person.id)}`}
          className="mt-3.5 block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7040dc] rounded-xl"
        >
          <p className="mb-2.5 text-[13.5px] font-medium text-[#4a4458]">
            {posterHeading}
          </p>
          <div className="grid grid-cols-3 gap-2.5">
            {posters.slice(0, 3).map((item, idx) => (
              <div
                key={`${item.title}-${idx}`}
                className="aspect-[2/3] overflow-hidden rounded-xl bg-[#eeebf3]"
              >
                {item.image_url || isBookArtworkType(item.media_type) ? (
                  <BookArtworkImage
                    src={item.image_url || ""}
                    alt={item.title}
                    coverTitle={item.title}
                    fallbackWhenMissing={isBookArtworkType(item.media_type)}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full items-end bg-gradient-to-br from-[#302452] to-[#1c1630] p-2 text-[10px] font-semibold leading-tight text-white">
                    <span className="line-clamp-3">{item.title}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Link>
      )}
    </div>
  );
}

function Creators({ query }: { query: ReturnType<typeof useQuery<any[]>> }) {
  const { user, session } = useAuth();
  const queryClient = useQueryClient();
  const [pendingFollowId, setPendingFollowId] = useState<string | null>(null);
  const [showAllFeatured, setShowAllFeatured] = useState(false);
  const [showAllTop, setShowAllTop] = useState(false);

  const tastemakersQuery = useQuery<TastemakersResponse>({
    queryKey: ["people-tastemakers", user?.id || "guest"],
    queryFn: async () => {
      const bearer = session?.access_token || import.meta.env.VITE_SUPABASE_ANON_KEY || "";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (bearer) headers.Authorization = `Bearer ${bearer}`;
      const res = await fetch(`${SUPABASE_URL}/functions/v1/people-tastemakers`, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "load" }),
      });
      if (!res.ok) throw new Error("Failed to load tastemakers");
      return res.json();
    },
    staleTime: 30 * 1000,
  });

  const followMutation = useMutation({
    mutationFn: async (person: TastemakerItem) => {
      if (!session?.access_token) throw new Error("Sign in to follow tastemakers.");
      setPendingFollowId(person.id);
      const res = await fetch(`${SUPABASE_URL}/functions/v1/people-tastemakers`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: person.is_following ? "unfollow" : "follow",
          tastemaker_id: person.id,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || "Could not update follow");
      }
      return res.json();
    },
    onSuccess: (result) => {
      queryClient.setQueriesData<TastemakersResponse>(
        { queryKey: ["people-tastemakers"] },
        (current) => {
          if (!current) return current;
          const patch = (list: TastemakerItem[]) =>
            list.map((item) =>
              item.id === result.tastemaker_id
                ? { ...item, is_following: result.is_following }
                : item,
            );
          return {
            ...current,
            featured: patch(current.featured),
            tastemakers: patch(current.tastemakers),
            search_results: current.search_results ? patch(current.search_results) : null,
          };
        },
      );
    },
    onSettled: () => setPendingFollowId(null),
  });

  const featured = tastemakersQuery.data?.featured || [];
  const tastemakers = tastemakersQuery.data?.tastemakers || [];
  const visibleFeatured = showAllFeatured ? featured : featured.slice(0, 3);
  const visibleTop = showAllTop ? tastemakers : tastemakers.slice(0, 3);

  return <section className="mt-5 space-y-5">
    {/* 1. Tastemakers — one unified white rounded card */}
    <div className="rounded-[24px] bg-white px-5 py-5 shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-7 sm:py-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-[#7c5ca8]">TASTEMAKERS</p>
        <h2
          className="mt-1 text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-[#201c29] sm:text-[26px]"
          style={{ fontFamily: "Poppins, sans-serif" }}
        >
          Good taste is contagious.
        </h2>
        <p className="mt-1.5 text-sm leading-5 text-[#6f687a]">Discover the people who create, shape and inspire what you consume.</p>
      </div>

      {/* Featured Tastemakers */}
      <div className="mt-5 border-t border-[#f0edf3] pt-5">
        <div className="flex items-center justify-between gap-3">
          <h3
            className="text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-[#201c29] sm:text-[24px]"
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            Featured Tastemakers
          </h3>
          {featured.length > 3 && (
            <button
              type="button"
              onClick={() => setShowAllFeatured((v) => !v)}
              className="text-[13px] font-semibold text-[#7040dc] hover:text-[#5b30bd]"
            >
              {showAllFeatured ? "Show less" : "See all"}
            </button>
          )}
        </div>
        {tastemakersQuery.isLoading ? (
          <div className="mt-4 flex gap-4 overflow-hidden">
            {[1, 2, 3].map((n) => (
              <div key={n} className="flex w-[108px] shrink-0 flex-col items-center">
                <div className="h-16 w-16 animate-pulse rounded-full bg-[#ece7ef]" />
                <div className="mt-2.5 h-3 w-16 animate-pulse rounded bg-[#ece7ef]" />
                <div className="mt-2 h-7 w-full animate-pulse rounded-full bg-[#ece7ef]" />
              </div>
            ))}
          </div>
        ) : visibleFeatured.length > 0 ? (
          <div className="mt-3 divide-y divide-[#f0edf3]">
            {visibleFeatured.map((person) => (
              <TastemakerCard
                key={person.id}
                person={person}
                busy={pendingFollowId === person.id}
                isSelf={person.id === user?.id}
                onToggleFollow={(p) => followMutation.mutate(p)}
              />
            ))}
          </div>
        ) : (
          <p className="mt-3 rounded-xl bg-[#fbf8f5] px-4 py-3 text-sm text-[#6f687a]">
            Featured partners coming soon.
          </p>
        )}
      </div>

      {/* Top Tastemakers */}
      <div className="mt-5 border-t border-[#f0edf3] pt-5">
        <div className="flex items-center justify-between gap-3">
          <h3
            className="text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-[#201c29] sm:text-[24px]"
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            Top Tastemakers
          </h3>
          {tastemakers.length > 3 && (
            <button
              type="button"
              onClick={() => setShowAllTop((v) => !v)}
              className="text-[13px] font-semibold text-[#7040dc] hover:text-[#5b30bd]"
            >
              {showAllTop ? "Show less" : "See all"}
            </button>
          )}
        </div>
        {tastemakersQuery.isError ? (
          <div className="mt-4"><ErrorState onRetry={() => tastemakersQuery.refetch()} /></div>
        ) : tastemakersQuery.isLoading ? (
          <div className="mt-4 flex gap-4 overflow-hidden">
            {[1, 2, 3].map((n) => (
              <div key={n} className="flex w-[108px] shrink-0 flex-col items-center">
                <div className="h-16 w-16 animate-pulse rounded-full bg-[#ece7ef]" />
                <div className="mt-2.5 h-3 w-16 animate-pulse rounded bg-[#ece7ef]" />
                <div className="mt-2 h-7 w-full animate-pulse rounded-full bg-[#ece7ef]" />
              </div>
            ))}
          </div>
        ) : visibleTop.length > 0 ? (
          <div className="mt-3 divide-y divide-[#f0edf3]">
            {visibleTop.map((person) => (
              <TastemakerCard
                key={person.id}
                person={person}
                busy={pendingFollowId === person.id}
                isSelf={person.id === user?.id}
                onToggleFollow={(p) => followMutation.mutate(p)}
              />
            ))}
          </div>
        ) : (
          <p className="mt-3 rounded-xl bg-[#fbf8f5] px-4 py-3 text-sm text-[#6f687a]">
            Top Tastemakers will appear here as people add titles inspired by others on Consumed.
          </p>
        )}
      </div>
    </div>

    {/* 2. Creators — one unified white rounded card */}
    <div className="rounded-[24px] bg-white px-5 py-5 shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-7 sm:py-6">
      <h3
        className="text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-[#201c29] sm:text-[26px]"
        style={{ fontFamily: "Poppins, sans-serif" }}
      >
        Creators
      </h3>
      <p className="mt-1 text-xs leading-5 text-[#6f687a]">The people behind what you love — authors, actors, directors, and musicians.</p>
      {query.isError && <div className="mt-4"><ErrorState onRetry={() => query.refetch()} /></div>}
      {query.isLoading ? (
        <div className="mt-4 h-24 animate-pulse rounded-xl bg-[#ece7ef]" />
      ) : query.data?.length ? (
        <div className="mt-4 border-t border-[#f0edf3] pt-4">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[.12em] text-[#7c5ca8]">Following</p>
          <div className="flex gap-4 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {query.data.map((creator: any) => (
              <div key={`${creator.external_source}-${creator.external_id}`} className="w-20 shrink-0 text-center">
                {creator.creator_image ? (
                  <img src={creator.creator_image} alt="" className="mx-auto h-14 w-14 rounded-full object-cover ring-1 ring-[#e6e0e9]" />
                ) : (
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#efe7fa] text-xs font-bold text-[#6639c8]">
                    {initials(creator.creator_name)}
                  </span>
                )}
                <p className="mt-2 line-clamp-2 text-xs font-semibold text-[#201c29]">{creator.creator_name}</p>
                <p className="truncate text-[10px] text-[#7b7180]">{creator.creator_role}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <div className="mt-5">
        <FollowCreatorsCard dismissible={false} embedded />
      </div>
      <div className="mt-5 border-t border-[#f0edf3] pt-5">
        <CreatorSearch followedCreators={query.data || []} followsReady={query.isSuccess} />
      </div>
    </div>
  </section>;
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return <div className="rounded-xl border border-[#ded6e2] bg-[#fbf9fa] p-6 text-sm text-[#746b7b]">This view didn’t load. <button onClick={onRetry} className="ml-1 font-bold text-[#543d72]">Try again</button></div>;
}