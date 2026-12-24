import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "wouter";
import { Brain, Wallet, Plus, Activity, BarChart3, Users, Bell, User, Search, X, ChevronDown, MessageCircle, MessagesSquare, Flame, TrendingUp, Dna, Sparkles, Gamepad2, MessageSquarePlus, Home, Star, DoorOpen } from "lucide-react";
import { FeedbackDialog } from "./feedback-dialog";
import { BookArtworkImage } from "./book-artwork-image";
import { formatSeasonLabel } from "@/lib/tv-season-label";
import { NotificationBell } from "./notification-bell";
import { useAuth } from "@/lib/auth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { showMediaAdded } from "@/lib/media-added-confirmation";
import { useFeatureFlags } from "@/lib/feature-flags";
import { QuickTrackSheet, type QuickTrackMedia } from "./quick-track-sheet";
import { QuickAddListSheet } from "./quick-add-list-sheet";
import { SaveMediaSheet } from "./save-media-sheet";
import { searchFriendLabel, markSearchFriendRequested, type SearchRelationship } from "@/lib/search-friend-state";
import { fetchBookSeriesChildren } from "@/lib/book-series-children";
import { MovieCollectionSearchResults } from "@/components/movie-collection-search-results";

interface NavigationProps {
  onTrackConsumption?: () => void;
  hideTopBar?: boolean;
  inline?: boolean;
  topBarTone?: "default" | "purple";
  roomyTopBar?: boolean;
}

interface MediaResult {
  title: string;
  type: string;
  creator?: string;
  image?: string;
  year?: number;
  external_id?: string;
  external_source?: string;
  description?: string;
}

interface UserResult extends SearchRelationship {
  id: string;
  user_name: string;
  display_name?: string;
  email?: string;
}

export default function Navigation({ onTrackConsumption, hideTopBar, inline, topBarTone = "default", roomyTopBar = false }: NavigationProps) {
  const [location, setLocation] = useLocation();
  const { user, session } = useAuth();
  const { roomsEnabled } = useFeatureFlags();
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);

  const { data: navAvatar } = useQuery<string | null>({
    queryKey: ['nav-avatar', user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const { data } = await supabase.rpc('get_my_account_profile').select('avatar_url:avatar').single();
      return (data as any)?.avatar_url ?? null;
    },
    enabled: !!user?.id,
    staleTime: 5 * 60_000,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isSaveMediaOpen, setIsSaveMediaOpen] = useState(false);
  const [quickAddMedia, setQuickAddMedia] = useState<any>(null);
  const [trackSheetMedia, setTrackSheetMedia] = useState<QuickTrackMedia | null>(null);
  const [totalPoints, setTotalPoints] = useState<number | null>(null);
  const [searchFeedbackSent, setSearchFeedbackSent] = useState<string | null>(null); // stores query that was reported

  useEffect(() => {
    const handler = () => { setLocation('/add'); };
    window.addEventListener('openAddMedia', handler);
    return () => window.removeEventListener('openAddMedia', handler);
  }, []);

  useEffect(() => {
    if (!user?.id || !session?.access_token) return;
    fetch(`https://mahpgcogwpawvviapqza.supabase.co/functions/v1/calculate-user-points?user_id=${user.id}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
      .then((r) => r.json())
      .then((data) => { if (data?.points?.all_time != null) setTotalPoints(data.points.all_time); })
      .catch(() => {});
  }, [user?.id, session?.access_token]);

  // Prefetch Collections data on hover/touch
  const prefetchCollections = useCallback(async () => {
    if (!session?.access_token || !user?.id) return;
    
    // Prefetch the metadata query (fast)
    queryClient.prefetchQuery({
      queryKey: ['user-lists-metadata', user.id],
      queryFn: async () => {
        const response = await fetch(
          `https://mahpgcogwpawvviapqza.supabase.co/functions/v1/get-user-lists-metadata?user_id=${user.id}`,
          {
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
              'Content-Type': 'application/json',
            },
          }
        );
        if (response.ok) return response.json();
        return { lists: [] };
      },
      staleTime: 5 * 60 * 1000,
    });
    
    // Also prefetch the full lists data (slower but cached)
    queryClient.prefetchQuery({
      queryKey: ['user-lists', user.id],
      queryFn: async () => {
        const response = await fetch(
          `https://mahpgcogwpawvviapqza.supabase.co/functions/v1/get-user-lists-with-media?user_id=${user.id}`,
          {
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
              'Content-Type': 'application/json',
            },
          }
        );
        if (response.ok) return response.json();
        return { lists: [] };
      },
      staleTime: 2 * 60 * 1000,
    });
  }, [session?.access_token, user?.id, queryClient]);

  // Auto-focus when search expands
  useEffect(() => {
    if (isSearchExpanded && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isSearchExpanded]);

  // Detect series from title pattern "X and the Y" → "X"
  const inferSeries = (title: string): string | null => {
    const m = /^(.+?)\s+and\s+the\s+/i.exec(title);
    if (m) { const c = m[1].trim(); if (c.split(/\s+/).length <= 4) return c; }
    return null;
  };

  // Expandable book series state
  const [expandedSeriesId, setExpandedSeriesId] = useState<string | null>(null);
  const [seriesBooksMap, setSeriesBooksMap] = useState<Record<string, MediaResult[]>>({});
  const [loadingSeriesId, setLoadingSeriesId] = useState<string | null>(null);

  const fetchSeriesBooks = async (seriesTitle: string, seriesId: string, author?: string) => {
    if (seriesBooksMap[seriesId] || !session?.access_token) return;
    setLoadingSeriesId(seriesId);
    try {
      const books = await fetchBookSeriesChildren(seriesTitle, author);
      setSeriesBooksMap(prev => ({ ...prev, [seriesId]: books }));
    } catch (_) {}
    finally { setLoadingSeriesId(null); }
  };

  // Per-type caps prevent any single category from flooding results.
  // Music/podcast are capped tightly unless the query is clearly music-intent.
  // Books get a higher cap so a book-heavy query still surfaces them.
  const queryLooksLikeMusic = /\b(song|album|music|soundtrack|listen|track|band|artist)\b/i.test(searchQuery);
  const queryLooksLikeBook = /\b(book|novel|read|author|written|chapter|series)\b/i.test(searchQuery);
  const MAX_PER_TYPE: Record<string, number> = {
    book_series: 1,
    movie: 4,
    tv: 4,
    tv_show: 4,
    book: queryLooksLikeBook ? 8 : 4,
    music: queryLooksLikeMusic ? 4 : 1,
    podcast: queryLooksLikeMusic ? 2 : 1,
    game: 1,
  };
  // Results arrive from the edge function already sorted by relevance score.
  // We preserve that order — just apply per-type caps so no single type floods.
  // Do NOT re-sort by type here: a highly-relevant book should beat a
  // low-relevance movie, not be pushed below it.
  const prioritizeAndDiversify = (results: MediaResult[]): MediaResult[] => {
    const counts: Record<string, number> = {};
    const output: MediaResult[] = [];
    for (const r of results) {
      const t = r.type || 'other';
      const cap = MAX_PER_TYPE[t] ?? 2;
      counts[t] = (counts[t] || 0) + 1;
      if (counts[t] <= cap) output.push(r);
    }
    const trimmed = output.slice(0, 12);

    // Safety net: if books exist in raw results but none made the cut (all slots
    // taken by movies/TV), force the best book in at position 2.
    const hasBook = trimmed.some(r => r.type === 'book' || r.type === 'book_series');
    if (!hasBook) {
      const firstBook = results.find(r => r.type === 'book' || r.type === 'book_series');
      if (firstBook) {
        const insertAt = Math.min(2, trimmed.length);
        trimmed.splice(insertAt, 0, firstBook);
        return trimmed.slice(0, 12);
      }
    }
    return trimmed;
  };

  // Debounced media search
  const mediaQuery = useQuery<MediaResult[]>({
    queryKey: ['inline-media-search', searchQuery, 'pornography-classification-v2'],
    queryFn: async () => {
      if (!searchQuery.trim() || !session?.access_token) return [];

      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co'}/functions/v1/media-search`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: searchQuery, include_book_series: true })
      });

      if (!response.ok) {
        console.error('Media search failed:', response.status);
        throw new Error('Media search failed');
      }
      const data = await response.json();
      return data.results || [];
    },
    enabled: !!searchQuery.trim() && !!session?.access_token && isSearchExpanded,
    staleTime: 30 * 1000,
    gcTime: 60 * 1000,
    retry: 1,
  });

  // Debounced user search
  const userQuery = useQuery<UserResult[]>({
    queryKey: ['inline-user-search', user?.id, searchQuery],
    queryFn: async () => {
      if (!searchQuery.trim() || !session?.access_token) return [];

      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co'}/functions/v1/manage-friendships`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'searchUsers', query: searchQuery })
      });

      if (!response.ok) {
        console.error('User search failed:', response.status);
        throw new Error('User search failed');
      }
      const data = await response.json();
      return data.users || [];
    },
    enabled: !!searchQuery.trim() && !!session?.access_token && isSearchExpanded,
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });

  // Only use cached data if query is successful and search is active
  const mediaResults = (mediaQuery.status === 'success' && searchQuery.trim() && isSearchExpanded) 
    ? (mediaQuery.data || []) 
    : [];
  const userResults = (userQuery.status === 'success' && searchQuery.trim() && isSearchExpanded) 
    ? (userQuery.data || []) 
    : [];
  const isLoadingMedia = mediaQuery.isLoading;
  const isLoadingUsers = userQuery.isLoading;

  // Fetch user's lists for add to list functionality
  const { data: userListsData } = useQuery<any>({
    queryKey: ['user-lists-for-nav'],
    queryFn: async () => {
      if (!session?.access_token) return null;

      const response = await fetch("https://mahpgcogwpawvviapqza.supabase.co/functions/v1/get-user-lists-with-media", {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${session.access_token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch user lists');
      }

      return response.json();
    },
    enabled: !!session?.access_token && isSearchExpanded,
  });

  const systemLists = userListsData?.lists?.filter((list: any) => list.is_default) || [];

  // Add to list mutation
  const addToListMutation = useMutation({
    mutationFn: async ({ media, listType }: { media: MediaResult; listType: string }) => {
      if (!session?.access_token) {
        throw new Error('Not authenticated');
      }

      const mediaData = {
        title: media.title,
        mediaType: media.type || 'movie',
        creator: media.creator || '',
        imageUrl: media.image || '',
        externalId: media.external_id || '',
        externalSource: media.external_source || 'tmdb'
      };

      const response = await fetch('https://mahpgcogwpawvviapqza.supabase.co/functions/v1/track-media', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ media: mediaData, listType }),
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || errorData.message || 'Failed to add to list');
      }
      
      return response.json();
    },
    onSuccess: (result, variables) => {
      const isDuplicate = result?.message === 'Item already in list';
      
      if (isDuplicate) {
        toast({
          title: "Already in list!",
          description: `${variables.media.title} is already in this list.`,
        });
      } else {
        showMediaAdded({ title: variables.media.title, listName: variables.listType, media: variables.media });
      }
      queryClient.invalidateQueries({ queryKey: ['user-lists-for-nav'] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to add item to list. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Send friend request mutation
  const sendFriendRequestMutation = useMutation({
    mutationFn: async (friendId: string) => {
      if (!session?.access_token) {
        throw new Error('Not authenticated');
      }

      const response = await fetch('https://mahpgcogwpawvviapqza.supabase.co/functions/v1/manage-friendships', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ action: 'sendRequest', friendId: friendId })
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to send friend request');
      }
      
      return response.json();
    },
    onSuccess: async (_result, friendId) => {
      // Cancel older search responses before applying the confirmed request.
      await queryClient.cancelQueries({ queryKey: ['inline-user-search', user?.id] });
      queryClient.setQueriesData<UserResult[]>(
        { queryKey: ['inline-user-search', user?.id] },
        people => markSearchFriendRequested(people, friendId),
      );
      for (const key of ['inline-user-search', 'user-search', 'friends', 'people-friends', 'pending-requests', 'people-affinity-v9']) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      toast({
        title: "Friend request sent!",
        description: "You'll be notified when they accept.",
      });
    },
    onError: (error: Error) => {
      const msg = error.message || "";
      void queryClient.invalidateQueries({ queryKey: ['inline-user-search', user?.id] });
      if (msg.includes('Already friends') || msg.includes('duplicate key') || msg.includes('unique constraint')) {
        toast({
          title: "Already friends!",
          description: "You're already connected with this person.",
        });
      } else if (msg.includes('already sent') || msg.includes('Friend request already')) {
        toast({
          title: "Request already sent",
          description: "Your friend request is pending.",
        });
      } else {
        toast({
          title: "Error",
          description: msg || "Failed to send friend request.",
          variant: "destructive",
        });
      }
    },
  });

  const handleSearchToggle = () => {
    if (isSearchExpanded) {
      setIsSearchExpanded(false);
      setSearchQuery("");
    } else {
      setIsSearchExpanded(true);
    }
  };

  const handleMediaClick = (result: MediaResult) => {
    // Book series: toggle inline expansion and fetch individual books on demand
    if (result.type === 'book_series') {
      const sid = result.external_id;
      if (!sid) return;
      if (expandedSeriesId === sid) {
        setExpandedSeriesId(null);
      } else {
        setExpandedSeriesId(sid);
        fetchSeriesBooks(result.title, sid, result.creator);
      }
      return;
    }
    setIsSearchExpanded(false);
    setSearchQuery("");
    const type = result.type;
    const source = result.external_source || 'tmdb';
    const id = result.external_id;
    
    if (type && source && id) {
      setLocation(`/media/${type}/${source}/${id}`);
    }
  };

  const handleUserClick = (userId: string) => {
    setIsSearchExpanded(false);
    setSearchQuery("");
    setLocation(`/user/${userId}`);
  };

  const handleAddToList = (media: MediaResult, listType: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    addToListMutation.mutate({ media, listType });
  };

  const handleSendFriendRequest = (userId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    sendFriendRequestMutation.mutate(userId);
  };

  const hasResults = mediaResults.length > 0 || userResults.length > 0;
  const isLoading = isLoadingMedia || isLoadingUsers;
  const hasError = mediaQuery.status === 'error' || userQuery.status === 'error';

  // Contextual Add keeps the Now feed mounted behind the full Add page.
  // Its page-owned inline navigation is the only active app bar in that state.
  if (location === "/add" && !inline) return null;

  return (
    <>
      {/* Top bar with logo and points */}
      <div
        className="sticky top-0 z-50"
        style={{
          paddingTop: 'max(env(safe-area-inset-top, 0px), 12px)',
          paddingBottom: roomyTopBar ? '6px' : undefined,
          display: hideTopBar ? 'none' : undefined,
          background: topBarTone === "purple"
            ? 'linear-gradient(to right, #21183b, #332052, #4a246b)'
            : 'linear-gradient(to right, #0a0a0f, #12121f, #2d1f4e)',
        }}
      >
        <div className="flex justify-between items-center h-11 px-4 gap-2 min-w-0">
          <Link href="/" className="flex items-center gap-1.5 flex-shrink-0">
            <img
              src="/consumed-logo-new.png"
              alt="consumed"
              className="h-7 w-auto"
              style={{ aspectRatio: 'auto', display: 'block' }}
            />
            <svg
              aria-hidden="true"
              focusable="false"
              viewBox="0 0 36 30"
              className="h-4 w-[19px] shrink-0"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path d="M3 8Q8.5 1 14 8" stroke="#c084fc" strokeWidth="3.2" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 1px rgba(192,132,252,0.9))" }} />
              <path d="M22 8Q27.5 1 33 8" stroke="#c084fc" strokeWidth="3.2" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 1px rgba(192,132,252,0.9))" }} />
              <path d="M8 19Q18 30 28 19" stroke="#c084fc" strokeWidth="3.5" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 1px rgba(192,132,252,0.9))" }} />
            </svg>
          </Link>
          
          <div className="flex items-center gap-3 flex-shrink-0">
            {totalPoints !== null && (
              <Link href="/points" className="flex items-center gap-1 bg-white/10 active:bg-white/20 rounded-full px-2.5 py-1 transition-colors">
                <Star size={11} className="text-amber-400" fill="currentColor" />
                <span className="text-white text-xs font-semibold">
                  {totalPoints >= 1000 ? `${(totalPoints / 1000).toFixed(1).replace(/\.0$/, '')}k` : totalPoints}
                </span>
                <span className="text-white/60 text-[10px]">pts</span>
              </Link>
            )}
            <button
              onClick={handleSearchToggle}
              className="hover:opacity-70 transition-opacity"
              aria-label="Search"
              data-testid="nav-search-toggle"
            >
              {isSearchExpanded ? <X className="text-white" size={20} /> : <Search className="text-white" size={20} />}
            </button>
            <NotificationBell />
          </div>
        </div>

        {/* Expandable Search Bar */}
        {isSearchExpanded && (
          <div className="px-4 pb-3">
            <div className="relative">
              <Input
                ref={searchInputRef}
                type="text"
                placeholder="Search to add media or find friends..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-white/10 border-white/20 text-white placeholder:text-gray-400 rounded-xl"
                data-testid="nav-search-input"
              />
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            </div>

            {/* Search Results Dropdown */}
            {searchQuery.trim() && (
              <div className="mt-2 bg-[#1a1a2e] border border-white/10 rounded-xl flex flex-col" style={{ maxHeight: '22rem' }}>
                <div className="overflow-y-auto flex-1 min-h-0">
                {isLoading && (
                  <div className="p-4 text-center text-gray-400 text-sm">Searching...</div>
                )}
                
                {hasError && !isLoading && (
                  <div className="p-4 text-center text-red-400 text-sm">Search failed. Please try again.</div>
                )}

                {!isLoading && !hasError && !hasResults && searchQuery.length > 1 && (
                  <div className="p-4 text-center text-gray-400 text-sm">No individual titles or people found.</div>
                )}

                {/* Users Section */}
                {userResults.length > 0 && (
                  <div>
                    <div className="px-3 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wide border-b border-white/10">
                      People
                    </div>
                    {userResults.slice(0, 5).map((person) => (
                      <div
                        key={person.id}
                        onClick={() => handleUserClick(person.id)}
                        className="flex items-center justify-between px-3 py-2 hover:bg-white/5 cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center text-white text-sm font-medium">
                            {(person.display_name || person.user_name)?.[0]?.toUpperCase() || '?'}
                          </div>
                          <div>
                            <p className="text-white text-sm font-medium">{person.display_name || person.user_name}</p>
                            <p className="text-gray-400 text-xs">@{person.user_name}</p>
                          </div>
                        </div>
                        {person.id !== user?.id && (searchFriendLabel(person) === "Add" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={(e) => handleSendFriendRequest(person.id, e)}
                            disabled={sendFriendRequestMutation.isPending}
                            className="text-xs h-7 border-purple-500 text-purple-400 hover:bg-purple-500/20"
                          >
                            {sendFriendRequestMutation.isPending && sendFriendRequestMutation.variables === person.id ? "Sending…" : "Add"}
                          </Button>
                        ) : searchFriendLabel(person) === "Wants to connect" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="shrink-0 text-xs h-7 border-purple-500 text-purple-400 hover:bg-purple-500/20"
                            onClick={(e) => {
                              e.stopPropagation();
                              setIsSearchExpanded(false);
                              setLocation("/people");
                            }}
                            title="View friend requests on People"
                          >
                            Wants to connect
                          </Button>
                        ) : (
                          <span role="status" className="shrink-0 rounded-full bg-purple-500/20 px-2.5 py-1 text-xs text-purple-300">
                            {searchFriendLabel(person)}
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                )}

                {/* Media Section */}
                <MovieCollectionSearchResults
                  query={searchQuery}
                  enabled={isSearchExpanded && !!session?.access_token}
                  onOpenMedia={handleMediaClick}
                  onAddMedia={movie => {
                    setQuickAddMedia({
                      title: movie.title,
                      mediaType: 'movie',
                      imageUrl: movie.image,
                      externalId: movie.external_id,
                      externalSource: movie.external_source,
                    });
                    setIsQuickAddOpen(true);
                  }}
                  onRateMedia={movie => setTrackSheetMedia(movie)}
                />
                {mediaResults.length > 0 && (
                  <div>
                    <div className="px-3 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wide border-b border-white/10 flex items-center justify-between">
                      <span>Results</span>
                    </div>
                    {prioritizeAndDiversify(mediaResults).map((media, idx) => {
                      const posterSrc = (media as any).poster_url || (media as any).image_url || media.image || (media as any).poster_path || '';
                      const typeLabel = (media as any).series_count && media.type === 'book_series'
                        ? `${(media as any).series_count}-book series`
                        : media.type === 'tv' ? 'TV show' : media.type;
                      const seriesLabel = (media as any).series || inferSeries(media.title);
                      const mediaObj = {
                        title: media.title,
                        // book_series has no tracking type — map to 'book' for list/action compatibility
                        mediaType: media.type === 'book_series' ? 'book' : (media.type || 'movie'),
                        imageUrl: posterSrc,
                        externalId: media.external_id,
                        externalSource: media.external_source === 'openai' ? 'openlibrary' : (media.external_source || 'tmdb'),
                        creator: media.creator,
                      };
                      const isSeriesExpanded = media.type === 'book_series' && expandedSeriesId === media.external_id;
                      const seriesBooks = media.external_id ? (seriesBooksMap[media.external_id] || []) : [];
                      const isLoadingSeries = loadingSeriesId === media.external_id;
                      return (
                        <div key={`${media.external_id}-${idx}`}>
                          <div className="flex items-start gap-2 px-3 py-2.5 hover:bg-white/5 border-b border-white/[0.04]">
                            <div
                              onClick={() => handleMediaClick(media)}
                              className="flex items-start gap-3 flex-1 min-w-0 cursor-pointer"
                            >
                              {media.type === 'book' ? (
                                <BookArtworkImage src={posterSrc} alt={media.title} coverTitle={media.title}
                                  coverAuthor={media.creator} fallbackWhenMissing
                                  className="w-10 h-14 object-cover rounded shrink-0"
                                  onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                              ) : posterSrc ? (
                                <img src={posterSrc} alt={media.title} className="w-10 h-14 object-cover rounded shrink-0" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                              ) : (
                                <div className="w-10 h-14 bg-gray-700 rounded flex items-center justify-center shrink-0">
                                  <Activity size={16} className="text-gray-500" />
                                </div>
                              )}
                              <div className="flex-1 min-w-0 pt-0.5">
                                <p className="text-white text-sm font-semibold line-clamp-2 leading-snug">{media.title}</p>
                                <p className="text-gray-400 text-xs mt-0.5 capitalize">{typeLabel}{media.year ? ` • ${media.year}` : ''}</p>
                                {media.creator && media.creator !== 'Unknown Author' && (
                                  <p className="text-gray-500 text-xs truncate">{media.creator}</p>
                                )}
                                {media.type === 'tv' && typeof (media as any).matched_season_number === 'number' && (
                                  <span className="inline-block text-[10px] font-medium bg-purple-500/25 text-purple-200 border border-purple-400/40 px-2 py-0.5 rounded-full mt-1 max-w-[180px] truncate">
                                    {formatSeasonLabel((media as any).matched_season_number, (media as any).matched_season_name)}
                                  </span>
                                )}
                                {media.type === 'book_series' && (media as any).series_count > 0 && (
                                  <span className="inline-block text-[10px] font-medium bg-purple-500/30 text-purple-200 border border-purple-400/40 px-1.5 py-0.5 rounded-full mt-1">📚 {(media as any).series_count} books {isSeriesExpanded ? '▲' : '▼'}</span>
                                )}
                                {media.type === 'book' && seriesLabel && (
                                  <span className="inline-block text-[10px] font-medium bg-purple-500/20 text-purple-300 border border-purple-500/30 px-1.5 py-0.5 rounded-full mt-1 max-w-[130px] truncate">📚 {seriesLabel}</span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 flex-shrink-0 mt-1">
                              <button
                                onClick={(e) => { e.stopPropagation(); setQuickAddMedia(mediaObj); setIsQuickAddOpen(true); }}
                                className="w-8 h-8 rounded-full bg-purple-600 hover:bg-purple-700 flex items-center justify-center transition-colors"
                              >
                                <Plus size={15} className="text-white" />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setTrackSheetMedia({
                                    ...media,
                                    type: mediaObj.mediaType,
                                    image: posterSrc,
                                    external_source: mediaObj.externalSource,
                                  });
                                }}
                                aria-label={`Rate ${media.title}`}
                                data-testid={`search-rate-media-${media.external_source}-${media.external_id}`}
                                className="w-8 h-8 rounded-full bg-gradient-to-r from-orange-500 to-pink-500 hover:from-orange-600 hover:to-pink-600 flex items-center justify-center transition-colors relative"
                              >
                                <MessageSquarePlus size={14} className="text-white" />
                                <Star size={8} className="absolute -top-0.5 -right-0.5 fill-yellow-300 text-yellow-300" />
                              </button>
                            </div>
                          </div>
                          {/* Expanded individual books */}
                          {isSeriesExpanded && (
                            <div className="ml-4 mr-2 mb-2 rounded-xl overflow-hidden border border-purple-500/20" style={{ background: 'rgba(109,40,217,0.08)' }}>
                              <div className="px-3 py-1.5 border-b border-purple-500/15 flex items-center gap-1.5">
                                <span className="text-[10px] font-semibold text-purple-300 uppercase tracking-wider">Books in this series</span>
                              </div>
                              {isLoadingSeries ? (
                                <div className="px-4 py-3 text-xs text-gray-400 flex items-center gap-2">
                                  <div className="w-3 h-3 border border-gray-500 border-t-purple-400 rounded-full animate-spin" />
                                  Loading books...
                                </div>
                              ) : seriesBooks.length === 0 ? (
                                <p className="px-4 py-3 text-xs text-gray-500">No individual books found.</p>
                              ) : (
                                seriesBooks.map((book: MediaResult, bIdx: number) => {
                                  const bPoster = (book as any).poster_url || (book as any).image_url || book.image || '';
                                  const bObj = { title: book.title, mediaType: 'book', imageUrl: bPoster, externalId: book.external_id, externalSource: book.external_source || 'googlebooks', creator: book.creator };
                                  return (
                                    <div key={`${book.external_id}-b${bIdx}`} className="flex items-center gap-2 px-3 py-2 hover:bg-white/5 border-b border-purple-500/10 last:border-0">
                                      <div
                                        onClick={() => { setIsSearchExpanded(false); setSearchQuery(""); setLocation(`/media/book/${book.external_source || 'googlebooks'}/${book.external_id}`); }}
                                        className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer"
                                      >
                                        <BookArtworkImage src={bPoster} alt={book.title} coverAuthor={book.creator} fallbackWhenMissing className="w-8 h-11 object-cover rounded shrink-0" />
                                        <div className="flex-1 min-w-0">
                                          <p className="text-white/90 text-xs font-medium line-clamp-2 leading-snug">{book.title}</p>
                                          <p className="text-gray-500 text-[10px] mt-0.5">{book.creator && book.creator !== 'Unknown Author' ? book.creator : ''}{book.year ? (book.creator && book.creator !== 'Unknown Author' ? ` · ${book.year}` : book.year) : ''}</p>
                                        </div>
                                      </div>
                                      <button
                                        onClick={(e) => { e.stopPropagation(); setQuickAddMedia(bObj); setIsQuickAddOpen(true); }}
                                        className="w-7 h-7 rounded-full bg-purple-600 hover:bg-purple-700 flex items-center justify-center transition-colors flex-shrink-0"
                                      >
                                        <Plus size={13} className="text-white" />
                                      </button>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                </div>{/* end scrollable results */}

                {/* Missing search feedback — pinned footer, always visible */}
                {searchQuery.trim().length >= 2 && (
                  <div className="border-t border-white/[0.06] px-3 py-2 flex-shrink-0">
                    {searchFeedbackSent === searchQuery.trim() ? (
                      <p className="text-[11px] text-green-400/80">Thanks! We'll use this to improve search.</p>
                    ) : (
                      <button
                        onClick={async () => {
                          const q = searchQuery.trim();
                          try {
                            await supabase.from('search_feedback').insert({
                              search_query: q,
                              user_id: user?.id ?? null,
                            });
                          } catch (_) { /* silent */ }
                          setSearchFeedbackSent(q);
                          toast({ title: "Got it!", description: "We'll look into improving search for this." });
                        }}
                        className="text-[11px] text-gray-500 hover:text-gray-300 transition-colors text-left w-full"
                      >
                        Can't find what you're looking for? <span className="text-purple-400 hover:text-purple-300">Let us know →</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {((navEl) => (inline ? navEl : createPortal(navEl, document.body)))(
        <nav className={`app-bottom-nav fixed bottom-0 left-0 right-0 ${inline ? 'z-[10]' : 'z-[9999]'}`} style={{ background: '#F6F6F7', borderTop: '1px solid #E5E5E8', WebkitTransform: 'translateZ(0)', transform: 'translateZ(0)', WebkitBackfaceVisibility: 'hidden', backfaceVisibility: 'hidden', boxShadow: '0 -1px 6px rgba(0,0,0,0.04)' }}>
          <div className="flex justify-around items-start px-2" style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 12px), 12px)', paddingTop: '6px' }}>
            {(() => {
              type NavItem =
                | { type: "link"; href: string; label: string; icon: typeof MessagesSquare; fillWhenActive: boolean; testid: string; active: boolean }
                | { type: "add" };
              const items: NavItem[] = [
                { type: "link", href: "/activity", label: "Chatter", icon: MessagesSquare, fillWhenActive: false, testid: "nav-activity", active: location === "/activity" },
                { type: "link", href: "/trending", label: "Trending", icon: TrendingUp, fillWhenActive: false, testid: "nav-trending", active: location === "/trending" },
                { type: "add" },
                { type: "link", href: "/people", label: "People", icon: Users, fillWhenActive: false, testid: "nav-people", active: location === "/people" || location.startsWith("/friends") },
                { type: "link", href: "/profile", label: "DNA", icon: Dna, fillWhenActive: false, testid: "nav-me", active: location === "/profile" },
              ];
              return items.map((item) => {
                if (item.type === "add") {
                  const active = location === "/add";
                  return (
                    <button
                      key="nav-add"
                      onClick={() => setLocation('/add')}
                      className="flex flex-col items-center justify-start flex-1"
                      data-testid="nav-add"
                      aria-label="Add"
                    >
                      <div className={`flex items-center justify-center transition-all ${active ? "w-8 h-8 rounded-full bg-gradient-to-br from-purple-800 to-purple-950 shadow-sm" : "h-8"}`}>
                        <Plus
                          size={active ? 18 : 22}
                          className={active ? "text-white" : "text-gray-600"}
                          strokeWidth={active ? 2.4 : 1.6}
                        />
                      </div>
                      <span className={`text-[10px] mt-0.5 ${active ? "text-purple-800 font-semibold" : "text-gray-500"}`}>Add</span>
                    </button>
                  );
                }
                const Icon = item.icon;
                const active = item.active;
                const showProfilePhoto = item.href === "/profile" && Boolean(navAvatar);
                return (
                  <Link key={item.href} href={item.href} className="flex flex-col items-center justify-start flex-1" data-testid={item.testid} aria-label={item.label}>
                    <div className={`flex items-center justify-center transition-all ${active ? "w-8 h-8 rounded-full bg-gradient-to-br from-purple-800 to-purple-950 shadow-sm" : "h-8"}`}>
                      {showProfilePhoto ? (
                        <img
                          src={navAvatar!}
                          alt=""
                          className={`${active ? "h-6 w-6" : "h-7 w-7"} rounded-full border border-white/80 object-cover`}
                        />
                      ) : (
                        <Icon
                          size={active ? 18 : 22}
                          className={active ? "text-white" : "text-gray-600"}
                          strokeWidth={active ? 2.4 : 1.6}
                          {...(active && item.fillWhenActive ? { fill: "currentColor" } : {})}
                        />
                      )}
                    </div>
                    <span className={`text-[10px] mt-0.5 ${active ? "text-purple-800 font-semibold" : "text-gray-500"}`}>{item.label}</span>
                  </Link>
                );
              });
            })()}
          </div>
        </nav>
      )}

      {/* The same Add Media dialog/save path used by the Now hero. Mount per
          selection so a new title never inherits another title's draft. */}
      {trackSheetMedia && (
        <QuickTrackSheet
          isOpen
          onClose={() => setTrackSheetMedia(null)}
          initialMedia={trackSheetMedia}
        />
      )}

      {/* Quick Add to List Sheet */}
      <QuickAddListSheet
        isOpen={isQuickAddOpen}
        onClose={() => { setIsQuickAddOpen(false); setQuickAddMedia(null); }}
        media={quickAddMedia}
      />

      {/* Save Media Sheet (search → list picker) */}
      <SaveMediaSheet
        isOpen={isSaveMediaOpen}
        onClose={() => setIsSaveMediaOpen(false)}
      />

      {/* Feedback Dialog */}
      <FeedbackDialog
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
      />
    </>
  );
}
