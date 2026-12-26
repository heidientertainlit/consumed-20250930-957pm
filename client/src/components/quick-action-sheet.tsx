import { useState, useEffect, useRef } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Star, Vote, Flame, HelpCircle, MessageSquare, Trophy, X, Search, Loader2, Plus, ChevronDown, ListPlus, ArrowLeft, Swords, Folder, Check, Play, Clock, Ban, Heart, BarChart2, TrendingUp, ListOrdered, Globe, Lock, Paperclip, Eye } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { showMediaAdded } from "@/lib/media-added-confirmation";
import { queryClient } from "@/lib/queryClient";
import { supabase } from "@/lib/supabase";
import { prepareBookArtwork } from "@/lib/book-artwork";
import { formatSeasonLabel } from "@/lib/tv-season-label";
import { trackEvent } from "@/lib/posthog";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Checkbox } from "@/components/ui/checkbox";
import { StarRatingControl } from "./star-rating-control";
import MentionTextarea from "@/components/mention-textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getBookVolumeLabel } from "@/lib/book-volume";
import {
  MEDIA_SEARCH_FILTERS,
  requestMediaSearch,
} from "@/components/media-search-panel";

type IntentType = "capture" | "say" | "play" | null;
type ActionType = "track" | "post" | "prediction" | "rank" | "challenge" | null;

interface QuickActionSheetProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedMedia?: {
    title: string;
    mediaType: string;
    imageUrl?: string;
    externalId?: string;
    externalSource?: string;
    creator?: string;
  } | null;
  roomId?: string | null;
  roomDefaultMedia?: {
    title: string;
    mediaType?: string | null;
    imageUrl?: string | null;
  } | null;
  onPosted?: () => void;
  preselectedIntent?: "capture" | null;
  preselectedTab?: "hot_take" | "review" | "prediction" | "poll" | null;
  preselectedListType?: string | null;
}

export function QuickActionSheet({ isOpen, onClose, preselectedMedia, roomId, roomDefaultMedia, onPosted, preselectedIntent, preselectedTab, preselectedListType }: QuickActionSheetProps) {
  const { session, user } = useAuth();
  const { toast } = useToast();
  
  const [selectedIntent, setSelectedIntent] = useState<IntentType>(null);
  const [selectedAction, setSelectedAction] = useState<ActionType>(null);
  const [sayMode, setSayMode] = useState<"review" | "ask">("review");
  const [isPosting, setIsPosting] = useState(false);
  
  const [contentText, setContentText] = useState("");
  const [containsSpoilers, setContainsSpoilers] = useState(false);
  
  const [selectedMedia, setSelectedMedia] = useState<any>(null);
  
  // Set preselected media and go to track form
  useEffect(() => {
    if (isOpen && preselectedMedia) {
      setSelectedMedia({
        title: preselectedMedia.title,
        type: preselectedMedia.mediaType,
        image_url: preselectedMedia.imageUrl,
        external_id: preselectedMedia.externalId,
        external_source: preselectedMedia.externalSource,
        creator: preselectedMedia.creator,
      });
      setSelectedIntent("capture");
      setSelectedAction("track");
      setAddToList(true);
      if (preselectedListType) setSelectedListId(preselectedListType);
    } else if (isOpen && roomId && !preselectedMedia) {
      // Room discussion: open Add Media flow so users can search + post media to the room
      setSelectedIntent("capture");
      setSelectedAction("track");
      setShareToFeed(false);
      setTrackPostType("thought");
      if (roomDefaultMedia?.title) {
        setSelectedMedia({
          title: roomDefaultMedia.title,
          type: roomDefaultMedia.mediaType ?? undefined,
          image_url: roomDefaultMedia.imageUrl ?? undefined,
        });
      }
    } else if (isOpen && preselectedIntent === "capture" && !preselectedMedia && !roomId) {
      // Direct Add Media flow (e.g. from "Have a Take?" score card button)
      setSelectedIntent("capture");
      setSelectedAction("track");
      if (preselectedTab) {
        setTrackPostType(preselectedTab === 'poll' ? 'thought' : preselectedTab);
      }
    } else if (isOpen && preselectedTab && !preselectedMedia && !roomId) {
      setSelectedIntent("capture");
      setSelectedAction("track");
      setTrackPostType(preselectedTab === 'poll' ? 'thought' : preselectedTab);
    } else if (isOpen) {
      // Default: go straight to the composer
      setSelectedIntent("capture");
      setSelectedAction("track");
    }
    if (isOpen && !roomId) {
      setShareToFeed(true);
    }
  }, [isOpen, preselectedMedia, roomId, roomDefaultMedia, preselectedIntent, preselectedListType]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  
  const [ratingValue, setRatingValue] = useState(0);
  const [rewatchCount, setRewatchCount] = useState<number>(1);
  
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  
  const [recCategory, setRecCategory] = useState<string>("");
  
  const [addToList, setAddToList] = useState(false);
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [privateMode, setPrivateMode] = useState(false);
  const [selectedRankId, setSelectedRankId] = useState<string>("");
  const [trackPostType, setTrackPostType] = useState<"thought" | "review" | "prediction" | "hot_take" | "question" | "rank">("review");

  const [selectedSeason, setSelectedSeason] = useState<number | null>(null);
  const [selectedEpisode, setSelectedEpisode] = useState<number | null>(null);
  const [seasons, setSeasons] = useState<any[]>([]);
  const [episodes, setEpisodes] = useState<any[]>([]);
  const [isLoadingSeasons, setIsLoadingSeasons] = useState(false);
  const [isLoadingEpisodes, setIsLoadingEpisodes] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [isListDrawerOpen, setIsListDrawerOpen] = useState(false);
  const [showCreateRankDialog, setShowCreateRankDialog] = useState(false);
  const [newRankName, setNewRankName] = useState("");
  const [newRankVisibility, setNewRankVisibility] = useState("public");
  const [shareToFeed, setShareToFeed] = useState(true);
  const [isMediaModalOpen, setIsMediaModalOpen] = useState(false);
  const [mediaTypeFilter, setMediaTypeFilter] = useState<Exclude<(typeof MEDIA_SEARCH_FILTERS)[number]["value"], undefined> | undefined>(undefined);
  const [correctedQuery, setCorrectedQuery] = useState<string | null>(null);

  const episodeCache = useRef<Record<string, any[]>>({});
  const searchAbortRef = useRef<AbortController | null>(null);

  const { data: userListsData } = useQuery<any>({
    queryKey: ['user-lists-with-media'],
    queryFn: async () => {
      if (!session?.access_token) return null;
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co';
      const response = await fetch(`${supabaseUrl}/functions/v1/get-user-lists-with-media`, {
        method: "GET",
        headers: { "Authorization": `Bearer ${session.access_token}` },
      });
      if (!response.ok) throw new Error('Failed to fetch user lists');
      return response.json();
    },
    enabled: !!session?.access_token && isOpen,
  });

  const userLists = userListsData?.lists || [];

  const { data: userRanksData } = useQuery<any>({
    queryKey: ['user-ranks'],
    queryFn: async () => {
      if (!session?.access_token) return null;
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co';
      const response = await fetch(`${supabaseUrl}/functions/v1/get-user-ranks`, {
        method: "GET",
        headers: { "Authorization": `Bearer ${session.access_token}` },
      });
      if (!response.ok) throw new Error('Failed to fetch user ranks');
      return response.json();
    },
    enabled: !!session?.access_token && isOpen && (selectedAction === "rank" || trackPostType === "rank"),
  });

  const userRanks = userRanksData?.ranks || [];

  const [, setLocation] = useLocation();

  const createRankMutation = useMutation({
    mutationFn: async () => {
      if (!session?.access_token || !newRankName.trim()) throw new Error('Missing title or session');
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co';
      const response = await fetch(`${supabaseUrl}/functions/v1/create-rank`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: newRankName.trim(), visibility: newRankVisibility }),
      });
      if (!response.ok) throw new Error('Failed to create rank');
      return response.json();
    },
    onSuccess: (data) => {
      const rankId = data?.data?.id;
      setNewRankName("");
      setNewRankVisibility("public");
      setShowCreateRankDialog(false);
      queryClient.invalidateQueries({ queryKey: ['user-ranks'] });
      queryClient.invalidateQueries({ queryKey: ['public-ranks-play'] });
      if (rankId) setLocation(`/rank/${rankId}`);
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to create rank", variant: "destructive" });
    },
  });

  useEffect(() => {
    const trimmedQuery = searchQuery.trim();
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;
    searchReqIdQA.current += 1;

    if (!trimmedQuery) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    if (trimmedQuery.length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(() => void handleMediaSearch(trimmedQuery, mediaTypeFilter), 200);
    return () => clearTimeout(timer);
  }, [searchQuery, session?.access_token, mediaTypeFilter]);

  useEffect(() => () => {
    searchAbortRef.current?.abort();
    searchReqIdQA.current += 1;
  }, []);

  useEffect(() => {
    if (selectedMedia?.type === 'tv' && selectedMedia.external_id) {
      const matchedSeason =
        typeof (selectedMedia as any).matched_season_number === 'number'
          ? (selectedMedia as any).matched_season_number
          : null;
      setSelectedSeason(matchedSeason);
      fetchSeasons(selectedMedia.external_id);
    } else {
      setSeasons([]);
      setEpisodes([]);
      setSelectedSeason(null);
      setSelectedEpisode(null);
    }
  }, [selectedMedia]);

  useEffect(() => {
    if (selectedMedia?.type === 'tv' && selectedMedia.external_id && selectedSeason !== null) {
      fetchEpisodes(selectedMedia.external_id, selectedSeason);
    } else {
      setEpisodes([]);
      setSelectedEpisode(null);
    }
  }, [selectedSeason]);

  const searchReqIdQA = useRef(0);

  const handleMediaSearch = async (
    query: string,
    type?: Exclude<(typeof MEDIA_SEARCH_FILTERS)[number]["value"], undefined>,
  ) => {
    const bearer = session?.access_token || import.meta.env.VITE_SUPABASE_ANON_KEY;
    if (!bearer) return;
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    const reqId = ++searchReqIdQA.current;
    setIsSearching(true);
    setCorrectedQuery(null);
    try {
      const results = await requestMediaSearch({ query, type, bearer, signal: controller.signal });
      if (reqId === searchReqIdQA.current) {
        setSearchResults(results);
      }
    } catch (error) {
      if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) return;
      console.error('Search error:', error);
    } finally {
      if (reqId === searchReqIdQA.current) {
        setIsSearching(false);
        if (searchAbortRef.current === controller) searchAbortRef.current = null;
      }
    }
  };

  const renderMediaTypeFilters = (testId: string) => (
    <div
      className="scrollbar-hide flex w-full min-w-0 max-w-full gap-1.5 overflow-x-auto pb-1"
      style={{ scrollbarWidth: "none" }}
      aria-label="Filter media type"
      data-testid={testId}
    >
      {MEDIA_SEARCH_FILTERS.map(({ value, label }) => {
        const active = mediaTypeFilter === value;
        const testValue = value || "all";
        return (
          <button
            key={testValue}
            type="button"
            aria-pressed={active}
            data-testid={`${testId}-${testValue}`}
            onClick={() => setMediaTypeFilter(value)}
            className={`shrink-0 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors ${
              active
                ? "border-purple-600 bg-purple-600 text-white"
                : "border-gray-200 bg-white text-gray-700 hover:border-purple-300 hover:bg-purple-50"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );

  const fetchSeasons = async (externalId: string) => {
    setIsLoadingSeasons(true);
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co';
      const response = await fetch(
        `${supabaseUrl}/functions/v1/get-media-details?source=tmdb&external_id=${externalId}&media_type=tv`,
        { headers: { 'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` } }
      );
      if (response.ok) {
        const data = await response.json();
        if (data.seasons?.length > 0) setSeasons(data.seasons);
      }
    } catch (error) {
      console.error('Error fetching seasons:', error);
    } finally {
      setIsLoadingSeasons(false);
    }
  };

  const fetchEpisodes = async (externalId: string, seasonNum: number) => {
    const cacheKey = `${externalId}-${seasonNum}`;
    if (cacheKey in episodeCache.current) {
      setEpisodes(episodeCache.current[cacheKey]);
      return;
    }
    
    setIsLoadingEpisodes(true);
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co';
      const response = await fetch(
        `${supabaseUrl}/functions/v1/get-season-episodes?external_id=${externalId}&season=${seasonNum}`,
        { headers: { 'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` } }
      );
      if (response.ok) {
        const data = await response.json();
        const eps = data.episodes || [];
        episodeCache.current[cacheKey] = eps;
        setEpisodes(eps);
      }
    } catch (error) {
      console.error('Error fetching episodes:', error);
    } finally {
      setIsLoadingEpisodes(false);
    }
  };

  const resetAll = () => {
    setSelectedIntent(null);
    setSelectedAction(null);
    setSayMode("review");
    setContentText("");
    setContainsSpoilers(false);
    setSelectedMedia(null);
    setSearchQuery("");
    setSearchResults([]);
    setMediaTypeFilter(undefined);
    setRatingValue(0);
    setRewatchCount(1);
    setPollOptions(["", ""]);
    setRecCategory("");
    setAddToList(false);
    setSelectedListId("currently");
    setPrivateMode(false);
    setSelectedRankId("");
    setSelectedSeason(null);
    setSelectedEpisode(null);
    setSeasons([]);
    setEpisodes([]);
    setTrackPostType("review");
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const handleIntentSelect = (intent: IntentType) => {
    setSelectedIntent(intent);
    if (intent === "capture") {
      setSelectedAction("track");
    } else if (intent === "say") {
      setSelectedAction("post");
      setSayMode("review");
    } else if (intent === "play") {
      setSelectedAction(null);
    }
  };

  const handleActionSelect = (action: ActionType) => {
    setSelectedAction(action);
  };

  const handleBack = () => {
    // If opened with a preselected entry point (no chooser was ever shown), back = close
    if (preselectedIntent || preselectedTab || preselectedMedia || roomId) {
      handleClose();
      return;
    }
    if (selectedAction && selectedIntent === "play") {
      setSelectedAction(null);
    } else if (selectedIntent) {
      setSelectedIntent(null);
      setSelectedAction(null);
    }
    setSearchQuery("");
    setSearchResults([]);
  };

  const handlePost = async () => {
    if (!session?.access_token) return;
    
    setIsPosting(true);
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co';
      const artworkMedia = selectedMedia ? await prepareBookArtwork(selectedMedia, {
        supabaseUrl, accessToken: session.access_token,
      }) : null;
      
      if (selectedAction === "track") {
        if (!selectedMedia && !roomId) {
          if (trackPostType === 'review') {
            toast({ title: "You have to add media to review", variant: "destructive" });
          } else {
            toast({ title: "Please select media to track", variant: "destructive" });
          }
          setIsPosting(false);
          return;
        }
        
        // Room mode: post to social_posts directly, optionally also track media
        if (roomId) {
          const { data: { user: authUser } } = await supabase.auth.getUser();
          if (!authUser) throw new Error('Not authenticated');
          const postType =
            trackPostType === 'review'     ? 'rate_review' :
            trackPostType === 'thought'    ? 'thought'     :
            trackPostType === 'hot_take'   ? 'hot_take'    :
            trackPostType === 'question'   ? 'question'    :
            trackPostType === 'prediction' ? 'predict'     :
            'rate_review';
          const { error: postError } = await supabase.from('social_posts').insert({
            user_id: authUser.id,
            content: contentText || null,
            post_type: postType,
            // Room posts must be 'public' so the RLS policy lets all members read them.
            // They are kept out of the main feed by the room_id IS NULL filter in social-feed.
            visibility: 'public',
            media_title: selectedMedia?.title || null,
            media_type: selectedMedia?.type?.toLowerCase() || null,
            media_external_id: selectedMedia?.external_id || null,
            media_external_source: selectedMedia?.external_source || null,
            image_url: artworkMedia?.image || artworkMedia?.image_url || '',
            rating: ratingValue > 0 ? ratingValue : null,
            contains_spoilers: containsSpoilers,
            fire_votes: 0,
            ice_votes: 0,
            room_id: roomId,
          });
          if (postError) throw postError;
          // Also track to list if media selected and a list is chosen
          if (selectedMedia && selectedListId) {
            await fetch(`${supabaseUrl}/functions/v1/track-media`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                media: {
                  title: selectedMedia.title,
                  mediaType: selectedMedia.type,
                  creator: selectedMedia.creator || '',
                  imageUrl: selectedMedia.image || selectedMedia.image_url || '',
                  externalId: selectedMedia.external_id,
                  externalSource: selectedMedia.external_source || 'tmdb',
                },
                listType: selectedListId || 'currently',
                rating: ratingValue > 0 ? ratingValue : undefined,
                privateMode: true, // don't double-post to feed
              }),
            });
            window.dispatchEvent(new CustomEvent('consumed:media-tracked'));
          }
          queryClient.invalidateQueries({ queryKey: ['room-posts', roomId] });
          queryClient.invalidateQueries({ queryKey: ['social-feed'] });
          queryClient.invalidateQueries({ queryKey: ['feed'] });
          onPosted?.();
          handleClose();
          return;
        }
        
        // ── Thought ───────────────────────────────────────────────────────────
        if (trackPostType === 'thought') {
          if (!contentText.trim()) {
            toast({ title: "Please write your thought", variant: "destructive" });
            return;
          }
          const { data: { user: authUser } } = await supabase.auth.getUser();
          if (!authUser) throw new Error('Not authenticated');
          const { error: tErr } = await supabase.from('social_posts').insert({
            user_id: authUser.id,
            content: contentText,
            post_type: 'thought',
            visibility: 'public',
            media_title: selectedMedia?.title || null,
            media_type: selectedMedia?.type?.toLowerCase() || null,
            media_external_id: selectedMedia?.external_id || null,
            media_external_source: selectedMedia?.external_source || null,
            image_url: artworkMedia?.image || artworkMedia?.image_url || '',
            contains_spoilers: containsSpoilers,
            fire_votes: 0,
            ice_votes: 0,
          });
          if (tErr) throw tErr;
          queryClient.invalidateQueries({ queryKey: ['social-feed'] });
          queryClient.invalidateQueries({ queryKey: ['feed'] });
          handleClose();
          return;
        }

        // ── Hot Take ──────────────────────────────────────────────────────────
        if (trackPostType === 'hot_take') {
          if (!contentText.trim()) {
            toast({ title: "Please write your hot take", variant: "destructive" });
            return;
          }
          const { data: { user: authUser } } = await supabase.auth.getUser();
          if (!authUser) throw new Error('Not authenticated');
          if (selectedMedia && selectedListId) {
            await fetch(`${supabaseUrl}/functions/v1/track-media`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                media: {
                  title: selectedMedia.title,
                  mediaType: selectedMedia.type,
                  creator: selectedMedia.creator || '',
                  imageUrl: selectedMedia.image || selectedMedia.image_url || '',
                  externalId: selectedMedia.external_id,
                  externalSource: selectedMedia.external_source || 'tmdb',
                },
                listType: selectedListId || 'currently',
                privateMode: true,
              }),
            });
            window.dispatchEvent(new CustomEvent('consumed:media-tracked'));
          }
          const { error: htErr } = await supabase.from('social_posts').insert({
            user_id: authUser.id,
            content: contentText,
            post_type: 'hot_take',
            visibility: 'public',
            media_title: selectedMedia?.title || null,
            media_type: selectedMedia?.type?.toLowerCase() || null,
            media_external_id: selectedMedia?.external_id || null,
            media_external_source: selectedMedia?.external_source || null,
            image_url: artworkMedia?.image || artworkMedia?.image_url || '',
            contains_spoilers: containsSpoilers,
            fire_votes: 0,
            ice_votes: 0,
          });
          if (htErr) throw htErr;
          queryClient.invalidateQueries({ queryKey: ['user-lists-with-media'] });
          queryClient.invalidateQueries({ queryKey: ['social-feed'] });
          queryClient.invalidateQueries({ queryKey: ['feed'] });
          
          handleClose();
          return;
        }

        // ── Question ───────────────────────────────────────────────────────────
        if (trackPostType === 'question') {
          if (!contentText.trim()) {
            toast({ title: "Please write your question", variant: "destructive" });
            return;
          }
          const { data: { user: authUser } } = await supabase.auth.getUser();
          if (!authUser) throw new Error('Not authenticated');
          if (selectedMedia && selectedListId) {
            await fetch(`${supabaseUrl}/functions/v1/track-media`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                media: {
                  title: selectedMedia.title,
                  mediaType: selectedMedia.type,
                  creator: selectedMedia.creator || '',
                  imageUrl: selectedMedia.image || selectedMedia.image_url || '',
                  externalId: selectedMedia.external_id,
                  externalSource: selectedMedia.external_source || 'tmdb',
                },
                listType: selectedListId || 'currently',
                privateMode: true,
              }),
            });
            window.dispatchEvent(new CustomEvent('consumed:media-tracked'));
          }
          const { error: qErr } = await supabase.from('social_posts').insert({
            user_id: authUser.id,
            content: contentText,
            post_type: 'question',
            visibility: 'public',
            media_title: selectedMedia?.title || null,
            media_type: selectedMedia?.type?.toLowerCase() || null,
            media_external_id: selectedMedia?.external_id || null,
            media_external_source: selectedMedia?.external_source || null,
            image_url: artworkMedia?.image || artworkMedia?.image_url || '',
            contains_spoilers: false,
            fire_votes: 0,
            ice_votes: 0,
          });
          if (qErr) throw qErr;
          // Also create a prediction pool for the poll options if provided
          const validPollOpts = pollOptions.filter(o => o.trim());
          if (validPollOpts.length >= 2) {
            await fetch(`${supabaseUrl}/functions/v1/create-prediction`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                question: contentText,
                options: validPollOpts,
                type: 'poll',
                media_external_id: selectedMedia?.external_id || null,
                media_external_source: selectedMedia?.external_source || null,
                media_title: selectedMedia?.title || null,
                media_type: selectedMedia?.type || null,
              }),
            });
          }
          queryClient.invalidateQueries({ queryKey: ['user-lists-with-media'] });
          queryClient.invalidateQueries({ queryKey: ['social-feed'] });
          queryClient.invalidateQueries({ queryKey: ['feed'] });
          toast({ title: "Poll posted!" });
          handleClose();
          return;
        }

        // ── Rank (add media to an existing rank) ───────────────────────────────
        if (trackPostType === 'rank') {
          if (!selectedRankId) {
            toast({ title: "Please select a rank", variant: "destructive" });
            return;
          }
          if (!selectedMedia) {
            toast({ title: "Please select media to rank", variant: "destructive" });
            return;
          }
          const rankResp = await fetch(`${supabaseUrl}/functions/v1/add-rank-item`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              rankId: selectedRankId,
              media: {
                title: selectedMedia.title,
                mediaType: selectedMedia.type,
                creator: selectedMedia.creator || '',
                imageUrl: selectedMedia.image || selectedMedia.image_url || '',
                externalId: selectedMedia.external_id,
                externalSource: selectedMedia.external_source || 'tmdb',
              },
            }),
          });
          if (!rankResp.ok) throw new Error('Failed to add to rank');
          const rankName = userRanks.find((r: any) => r.id === selectedRankId)?.title || 'rank';
          toast({ title: `Added ${selectedMedia.title} to ${rankName}!` });
          queryClient.invalidateQueries({ queryKey: ['user-ranks'] });
          queryClient.invalidateQueries({ queryKey: ['social-feed'] });
          queryClient.invalidateQueries({ queryKey: ['feed'] });
          handleClose();
          return;
        }

        // First track the media
        const trackResponse = await fetch(`${supabaseUrl}/functions/v1/track-media`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            media: {
              title: selectedMedia.title,
              mediaType: selectedMedia.type,
              creator: selectedMedia.creator || '',
              imageUrl: selectedMedia.image || selectedMedia.image_url || '',
              externalId: selectedMedia.external_id,
              externalSource: selectedMedia.external_source || 'tmdb',
              seasonNumber: selectedSeason ?? undefined,
              episodeNumber: selectedEpisode ?? undefined,
              episodeTitle:
                selectedEpisode !== null
                  ? episodes.find((ep: any) => (ep.episodeNumber ?? ep.episode_number) === selectedEpisode)?.name || undefined
                  : undefined,
              ...(selectedMedia.type === 'book' && selectedMedia.volume_number != null
                ? { volumeNumber: selectedMedia.volume_number }
                : {}),
            },
            listType: selectedListId || 'currently',
            rating: ratingValue > 0 ? ratingValue : undefined,
            review: trackPostType === 'review' ? contentText : undefined,
            containsSpoilers,
            privateMode,
            skip_social_post: privateMode,
            rewatchCount: rewatchCount > 1 ? rewatchCount : undefined,
          }),
        });
        
        if (!trackResponse.ok) {
          const errorData = await trackResponse.json().catch(() => ({}));
          console.error('Track media error:', trackResponse.status, errorData);
          throw new Error(errorData.error || 'Failed to track media');
        }
        
        window.dispatchEvent(new CustomEvent('consumed:media-tracked'));
        trackEvent('media_tracked', { 
          media_type: selectedMedia.type, 
          list_type: selectedListId || 'currently',
          has_rating: ratingValue > 0
        });
        
        if (trackPostType === 'prediction' && contentText.trim()) {
          const validPredOptions = pollOptions.filter(o => o.trim());
          if (validPredOptions.length >= 2) {
            await fetch(`${supabaseUrl}/functions/v1/create-prediction`, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${session.access_token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                question: contentText,
                options: validPredOptions,
                type: "predict",
                media_external_id: selectedMedia.external_id || null,
                media_external_source: selectedMedia.external_source || null,
                media_title: selectedMedia.title || null,
                media_type: selectedMedia.media_type || selectedMedia.type || null,
              }),
            });
          }
        }
        
        queryClient.invalidateQueries({ queryKey: ['user-lists-with-media'] });
        queryClient.invalidateQueries({ queryKey: ['social-feed'] });
        queryClient.invalidateQueries({ queryKey: ['feed'] });
        showMediaAdded({ title: selectedMedia.title, listName: userLists.find((list: any) => list.id === selectedListId)?.title || selectedListId || 'currently', media: selectedMedia, rating: ratingValue });
        
      } else if (selectedAction === "post") {
        if (!contentText.trim()) {
          toast({ title: "Please add some text", variant: "destructive" });
          return;
        }
        
        const { data: { user: authUser } } = await supabase.auth.getUser();
        if (!authUser) throw new Error('Not authenticated');
        
        const postType = sayMode || "review";
        const { error } = await supabase.from('social_posts').insert({
          user_id: authUser.id,
          content: contentText,
          post_type: postType,
          visibility: roomId && !shareToFeed ? 'private' : 'public',
          media_title: selectedMedia?.title || null,
          media_type: selectedMedia?.type?.toLowerCase() || null,
          media_external_id: selectedMedia?.external_id || null,
          media_external_source: selectedMedia?.external_source || null,
          image_url: artworkMedia?.image || artworkMedia?.image_url || '',
          contains_spoilers: containsSpoilers,
          fire_votes: 0,
          ice_votes: 0,
          room_id: roomId || null,
        });
        
        if (error) throw error;
        
        if (roomId) {
          queryClient.invalidateQueries({ queryKey: ['room-posts', roomId] });
          onPosted?.();
        }
        queryClient.invalidateQueries({ queryKey: ['social-feed'] });
        queryClient.invalidateQueries({ queryKey: ['feed'] });
        
      } else if (selectedAction === "prediction") {
        const validOptions = pollOptions.filter(o => o.trim());
        if (validOptions.length < 2) {
          toast({ title: "Add at least 2 options", variant: "destructive" });
          return;
        }
        if (!contentText.trim()) {
          toast({ title: "Please add your prediction question", variant: "destructive" });
          return;
        }
        
        const response = await fetch(`${supabaseUrl}/functions/v1/create-prediction`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            question: contentText,
            options: validOptions,
            type: "predict",
            media_external_id: selectedMedia?.external_id || null,
            media_external_source: selectedMedia?.external_source || null,
            media_title: selectedMedia?.title || null,
            media_type: selectedMedia?.media_type || selectedMedia?.type || null,
          }),
        });
        
        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          console.error('Create prediction error:', errData);
          throw new Error('Failed to create prediction');
        }
        
        queryClient.invalidateQueries({ queryKey: ['social-feed'] });
        queryClient.invalidateQueries({ queryKey: ['feed'] });
        
      } else if (selectedAction === "rank") {
        if (!selectedMedia || !selectedRankId) {
          toast({ title: "Please select a rank and media", variant: "destructive" });
          return;
        }
        
        const response = await fetch(`${supabaseUrl}/functions/v1/add-rank-item`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            rankId: selectedRankId,
            media: {
              title: selectedMedia.title,
              mediaType: selectedMedia.type,
              creator: selectedMedia.creator || '',
              imageUrl: selectedMedia.image || selectedMedia.image_url || '',
              externalId: selectedMedia.external_id,
              externalSource: selectedMedia.external_source || 'tmdb',
            },
          }),
        });
        
        if (!response.ok) throw new Error('Failed to add to rank');
        
        toast({ title: `Added ${selectedMedia.title} to rank!` });
        queryClient.invalidateQueries({ queryKey: ['user-ranks'] });
      }
      
      handleClose();
    } catch (error) {
      console.error('Post error:', error);
      toast({ title: "Something went wrong", variant: "destructive" });
    } finally {
      setIsPosting(false);
    }
  };

  const intents = [
    { 
      id: "capture" as IntentType, 
      label: "Add Media", 
      icon: Plus, 
      iconColor: "text-white", 
      bgColor: "bg-gradient-to-br from-violet-500 to-purple-700", 
      desc: "Track, rate, or review something" 
    },
    { 
      id: "say" as IntentType, 
      label: "Say something", 
      icon: MessageSquare, 
      iconColor: "text-white", 
      bgColor: "bg-gradient-to-br from-blue-500 to-indigo-700", 
      desc: "Share a thought, hot take, or ask for recs" 
    },
    { 
      id: "play" as IntentType, 
      label: "Play", 
      icon: Swords, 
      iconColor: "text-white", 
      bgColor: "bg-gradient-to-br from-fuchsia-500 to-purple-700", 
      desc: "Create a poll, add to rankings" 
    },
  ];

  const playActions = [
    { id: "prediction" as ActionType, label: "Create a Prediction", icon: Vote, desc: "Predict what happens next" },
    { id: "challenge" as ActionType, label: "Challenge a Friend", icon: Swords, desc: "Coming soon" },
  ];

  const actions = [
    { id: "track" as ActionType, label: "Track & Rate", icon: Star, iconColor: "text-yellow-500", bgColor: "bg-yellow-50", desc: "Log something you finished" },
    { id: "post" as ActionType, label: "Post", icon: MessageSquare, iconColor: "text-blue-500", bgColor: "bg-blue-50", desc: "Share a thought" },
    { id: "prediction" as ActionType, label: "Prediction", icon: Vote, iconColor: "text-purple-500", bgColor: "bg-purple-50", desc: "Predict what happens next" },
    { id: "challenge" as ActionType, label: "Challenge", icon: Swords, iconColor: "text-pink-500", bgColor: "bg-pink-50", desc: "Challenge a friend" },
  ];

  const renderActionContent = () => {
    if (selectedAction === "track") {
      const isRoomMode = !!roomId;
      return (
        <div className="space-y-4 pb-20">

          {/* ── Composer card ── */}
          <div className="rounded-2xl border border-gray-200 overflow-hidden bg-white">
            <textarea
              value={contentText}
              onChange={(e) => setContentText(e.target.value)}
              placeholder={
                trackPostType === 'thought'    ? "What's your take?" :
                trackPostType === 'review'     ? "Write your review..." :
                trackPostType === 'prediction' ? "What do you predict?" :
                trackPostType === 'question'   ? "Ask fans a question to vote on…" :
                "Say something..."
              }
              className="w-full px-4 pt-4 pb-3 resize-none text-base text-gray-900 bg-transparent border-0 outline-none focus:outline-none focus:ring-0 placeholder:text-gray-400 min-h-[100px]"
              style={{ boxShadow: 'none' }}
              rows={4}
            />

            <div className="h-px bg-gray-100 mx-4" />

            {/* 4 action type icon buttons */}
            <div className="flex items-center justify-around px-4 py-4">
              {([
                { key: 'thought'    as const, label: 'Take',    icon: <Flame size={22} />,     active: 'bg-orange-100 text-orange-500' },
                { key: 'review'     as const, label: 'Rate',    icon: <Star size={22} />,      active: 'bg-yellow-100 text-yellow-500' },
                { key: 'prediction' as const, label: 'Predict', icon: <Eye size={22} />,       active: 'bg-teal-100 text-teal-500' },
                { key: 'question'   as const, label: 'Poll',    icon: <BarChart2 size={22} />, active: 'bg-green-100 text-green-500' },
              ] as const).map(({ key, label, icon, active }) => (
                <button key={key} onClick={() => setTrackPostType(key)} className="flex flex-col items-center gap-1.5">
                  <div className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors ${
                    trackPostType === key ? active : 'bg-gray-100 text-gray-400'
                  }`}>
                    {icon}
                  </div>
                  <span className={`text-xs font-semibold transition-colors ${trackPostType === key ? 'text-gray-800' : 'text-gray-400'}`}>
                    {label}
                  </span>
                </button>
              ))}
            </div>

            <div className="h-px bg-gray-100" />

            {/* Bottom bar: Add media (left) | Post + Cancel (right) */}
            <div className="flex items-center px-4 py-3">
              <button
                onClick={() => setIsMediaModalOpen(true)}
                className="flex items-center gap-1.5 text-sm font-medium text-gray-400 hover:text-purple-500 transition-colors"
              >
                <Paperclip size={15} />
                <span>{selectedMedia ? 'Change media' : 'Add media'}</span>
              </button>
              <div className="ml-auto flex items-center gap-3">
                <button
                  onClick={handlePost}
                  disabled={!canPost() || isPosting}
                  className="rounded-full bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white text-sm font-bold px-6 py-2.5 transition-colors"
                  data-testid="submit-action-inline"
                >
                  {isPosting ? <Loader2 className="animate-spin" size={15} /> : roomId ? "Share" : "Post"}
                </button>
                <button onClick={handleClose} className="text-sm font-medium text-gray-400 hover:text-gray-600 transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          </div>

          {/* ── Rating (below composer, for review / prediction) ── */}
          {(trackPostType === 'review' || trackPostType === 'prediction') && (
            <div className="space-y-1 px-1">
              <span className="text-base font-medium text-gray-600">Rating:</span>
              <StarRatingControl value={ratingValue} onChange={setRatingValue} disabled={isPosting} />
            </div>
          )}

          {/* ── Poll / Prediction options ── */}
          {(trackPostType === 'prediction' || trackPostType === 'question') && (
            <div className="space-y-2">
              {pollOptions.map((option, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input type="text" value={option}
                    onChange={(e) => { const n = [...pollOptions]; n[idx] = e.target.value; setPollOptions(n); }}
                    placeholder={`Option ${idx + 1}`}
                    className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm"
                  />
                  {pollOptions.length > 2 && (
                    <button onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== idx))} className="p-1 text-gray-400 hover:text-red-500">
                      <X size={16} />
                    </button>
                  )}
                </div>
              ))}
              {pollOptions.length < 4 && (
                <button onClick={() => setPollOptions([...pollOptions, ""])} className="text-sm text-purple-600 hover:text-purple-700 font-medium">
                  + Add option
                </button>
              )}
            </div>
          )}

          {/* ── Take — spoiler toggle ── */}
          {trackPostType === 'thought' && (
            <button type="button" onClick={() => setContainsSpoilers(v => !v)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-sm transition-colors ${
                containsSpoilers ? 'bg-amber-50 border-amber-300 text-amber-700' : 'bg-gray-50 border-gray-200 text-gray-600'
              }`}>
              <span className="flex items-center gap-2"><span>⚠️</span> Contains spoilers</span>
              <div className="w-8 h-4 rounded-full relative transition-colors" style={{ background: containsSpoilers ? '#fbbf24' : '#d1d5db' }}>
                <div className={`absolute top-0.5 w-3 h-3 bg-white rounded-full shadow transition-transform ${containsSpoilers ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </div>
            </button>
          )}


          {/* ── Attached media ── */}
          <div>
            {selectedMedia && (
              <>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Attached media</p>
                <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
                  {selectedMedia.image && (
                    <img src={selectedMedia.image} alt={selectedMedia.title} className="w-10 h-14 object-cover rounded flex-shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 text-sm truncate">{selectedMedia.title}</p>
                    <p className="text-xs text-gray-500 capitalize">{selectedMedia.type}{selectedMedia.year && ` • ${selectedMedia.year}`}</p>
                  </div>
                  <button onClick={() => setSelectedMedia(null)} className="p-1.5 hover:bg-gray-200 rounded-full transition-colors">
                    <X size={14} className="text-gray-500" />
                  </button>
                </div>

                {/* ── Save to List — prominent toggle card ── */}
                <div className="mt-3">
                  {!selectedListId ? (
                    <button
                      type="button"
                      onClick={() => { setSelectedListId('currently'); setAddToList(true); }}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 border-dashed border-gray-200 hover:border-purple-300 hover:bg-purple-50/50 transition-all group"
                      data-testid="add-to-list-btn"
                    >
                      <div className="w-8 h-8 rounded-lg bg-gray-100 group-hover:bg-purple-100 flex items-center justify-center transition-colors flex-shrink-0">
                        <Plus size={16} className="text-gray-400 group-hover:text-purple-500 transition-colors" />
                      </div>
                      <div className="text-left">
                        <p className="text-sm font-semibold text-gray-600 group-hover:text-purple-700 transition-colors">Save to a list</p>
                        <p className="text-xs text-gray-400">Finished · Want to · Favorites…</p>
                      </div>
                      <Plus size={16} className="text-gray-300 group-hover:text-purple-400 ml-auto transition-colors" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 px-4 py-3 rounded-xl border-2 border-purple-200 bg-purple-50">
                      <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center flex-shrink-0">
                        <Plus size={16} className="text-purple-600" />
                      </div>
                      <select
                        value={selectedListId}
                        onChange={(e) => { if (e.target.value === '') { setSelectedListId(null); setAddToList(false); } else { setSelectedListId(e.target.value); setAddToList(true); } }}
                        className="flex-1 text-sm bg-transparent text-purple-800 font-semibold focus:outline-none border-none"
                        data-testid="list-dropdown"
                      >
                        <option value="finished">✅ Finished</option>
                        <option value="currently">▶️ Currently</option>
                        <option value="queue">🔖 Want To</option>
                        <option value="favorites">⭐ Favorites</option>
                        <option value="dnf">❌ DNF</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => { setSelectedListId(null); setAddToList(false); }}
                        className="p-1.5 hover:bg-purple-200 rounded-full transition-colors flex-shrink-0"
                      >
                        <X size={14} className="text-purple-400" />
                      </button>
                    </div>
                  )}
                </div>

                <button onClick={() => setShowMoreOptions(!showMoreOptions)}
                  className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 py-1 mt-1"
                  data-testid="more-options-toggle">
                  <ChevronDown size={14} className={`transition-transform ${showMoreOptions ? 'rotate-180' : ''}`} />
                  {showMoreOptions ? 'Less options' : 'More options'}
                </button>

                {showMoreOptions && (
                  <div className="space-y-3 pt-2 border-t border-gray-100 mt-1">
                    <div className="flex items-center gap-2">
                      <Checkbox checked={rewatchCount > 1} onCheckedChange={(c) => setRewatchCount(c ? 2 : 1)} data-testid="rewatch-toggle" />
                      <span className="text-sm text-gray-600">Repeat?</span>
                      {rewatchCount > 1 && (
                        <input type="number" min="2" max="99" value={rewatchCount}
                          onChange={(e) => { const val = parseInt(e.target.value); if (!isNaN(val) && val >= 2) setRewatchCount(Math.min(99, val)); }}
                          className="w-12 px-2 py-1 text-sm border border-gray-200 rounded text-center"
                          data-testid="rewatch-count-input" />
                      )}
                    </div>
                    <div className="flex items-center gap-4 text-sm text-gray-600">
                      <label className="flex items-center gap-1.5">
                        <Checkbox checked={containsSpoilers} onCheckedChange={(c) => setContainsSpoilers(!!c)} />
                        Spoilers
                      </label>
                      <label className="flex items-center gap-1.5">
                        <Checkbox checked={privateMode} onCheckedChange={(c) => setPrivateMode(!!c)} />
                        Don't post to feed
                      </label>
                    </div>
                    {selectedMedia.type === 'tv' && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-gray-500 uppercase">Season & episode <span className="normal-case text-gray-400">(optional)</span></p>
                        {isLoadingSeasons ? (
                          <div className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="animate-spin" size={14} />Loading...</div>
                        ) : seasons.length > 0 ? (
                          <>
                            <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
                              <button type="button" onClick={() => setSelectedSeason(null)}
                                className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${selectedSeason === null ? "bg-purple-600 border-purple-600 text-white" : "bg-white border-gray-200 text-gray-600"}`}>
                                Whole series
                              </button>
                              {seasons.map((se: any) => {
                                const n = se.seasonNumber ?? se.season_number;
                                const label = formatSeasonLabel(n, se.name);
                                return (
                                  <button key={n} type="button" onClick={() => setSelectedSeason(selectedSeason === n ? null : n)}
                                    ref={(el) => {
                                      if (el && selectedSeason === n) {
                                        el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
                                      }
                                    }}
                                    title={label}
                                    className={`shrink-0 max-w-[200px] truncate px-3 py-1 rounded-full text-xs font-medium border transition-colors ${selectedSeason === n ? "bg-purple-600 border-purple-600 text-white" : "bg-white border-gray-200 text-gray-600"}`}>
                                    {label}
                                  </button>
                                );
                              })}
                            </div>
                            {selectedSeason !== null && (
                              <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
                                {isLoadingEpisodes ? (
                                  <div className="flex items-center gap-2 text-xs text-gray-400 py-1"><Loader2 className="animate-spin" size={12} /> Loading episodes…</div>
                                ) : (
                                  <>
                                    <button type="button" onClick={() => setSelectedEpisode(null)}
                                      className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${selectedEpisode === null ? "bg-purple-100 border-purple-300 text-purple-700" : "bg-white border-gray-200 text-gray-600"}`}>
                                      All episodes
                                    </button>
                                    {episodes.map((ep: any) => {
                                      const n = ep.episodeNumber ?? ep.episode_number;
                                      return (
                                        <button key={n} type="button" onClick={() => setSelectedEpisode(selectedEpisode === n ? null : n)}
                                          title={ep.name || undefined}
                                          className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${selectedEpisode === n ? "bg-purple-100 border-purple-300 text-purple-700" : "bg-white border-gray-200 text-gray-600"}`}>
                                          Ep {n}
                                        </button>
                                      );
                                    })}
                                  </>
                                )}
                              </div>
                            )}
                          </>
                        ) : null}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

        </div>
      );
    }
    
    if (selectedAction === "post") {
      return (
        <div className="space-y-4">
          {!selectedMedia && renderMediaTypeFilters("say-media-type-filters")}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tag a movie, show, book... (optional)"
              className="w-full pl-10 pr-4 py-2 border rounded-lg text-sm"
            />
          </div>
          
          {searchResults.length > 0 && (
            <div className="max-h-32 overflow-y-auto space-y-1 rounded-xl border border-gray-100 p-1">
              {searchResults.slice(0, 4).map((result, idx) => (
                <button
                  key={`${result.external_id}-${idx}`}
                  onClick={() => {
                    setSelectedMedia(result);
                    setSearchResults([]);
                    setSearchQuery("");
                  }}
                  className="w-full flex items-center gap-2 p-2 hover:bg-gray-100 rounded-xl text-left text-sm"
                >
                  {result.image && (
                    <img src={result.image} alt={result.title} className="w-8 h-10 object-cover rounded" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium line-clamp-2 leading-snug">{result.title}</p>
                    <p className="text-xs text-gray-500">{result.type}{result.creator && result.creator !== 'Unknown Author' ? ` • ${result.creator}` : ''}</p>
                    {result.type === 'book' && result.series && <span className="inline-block text-[10px] font-medium bg-purple-100 text-purple-600 border border-purple-200 px-1.5 py-0.5 rounded-full mt-0.5">📚 {result.series}</span>}
                  </div>
                </button>
              ))}
            </div>
          )}
          
          {selectedMedia && (
            <div className="flex items-center gap-2 p-2 bg-purple-50 rounded-lg">
              {selectedMedia.image && (
                <img src={selectedMedia.image} alt={selectedMedia.title} className="w-8 h-10 object-cover rounded" />
              )}
              <span className="flex-1 text-sm font-medium truncate">{selectedMedia.title}</span>
              <button onClick={() => setSelectedMedia(null)} className="p-1">
                <X size={16} className="text-gray-500" />
              </button>
            </div>
          )}
          
          <textarea
            value={contentText}
            onChange={(e) => setContentText(e.target.value)}
            placeholder="What's on your mind?"
            className="w-full px-3 py-3 border rounded-lg resize-none"
            rows={4}
            data-testid="post-content-input"
          />
          
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <Checkbox checked={containsSpoilers} onCheckedChange={(c) => setContainsSpoilers(!!c)} />
            Contains spoilers
          </label>
        </div>
      );
    }
    
    if (selectedAction === "prediction") {
      return (
        <div className="space-y-4">
          <textarea
            value={contentText}
            onChange={(e) => setContentText(e.target.value)}
            placeholder="What do you predict?"
            className="w-full px-3 py-3 border rounded-lg resize-none"
            rows={2}
          />
          
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700">Options</label>
            {pollOptions.map((option, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  type="text"
                  value={option}
                  onChange={(e) => {
                    const newOptions = [...pollOptions];
                    newOptions[idx] = e.target.value;
                    setPollOptions(newOptions);
                  }}
                  placeholder={`Option ${idx + 1}`}
                  className="flex-1 px-3 py-2 border rounded-lg"
                />
                {pollOptions.length > 2 && (
                  <button
                    onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== idx))}
                    className="p-2 text-gray-400 hover:text-red-500"
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
            ))}
          </div>
          
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <Checkbox checked={containsSpoilers} onCheckedChange={(c) => setContainsSpoilers(!!c)} />
            Contains spoilers
          </label>
        </div>
      );
    }
    
    if (selectedAction === "rank") {
      return (
        <div className="space-y-4">
          {userRanks.length === 0 ? (
            <div className="text-center py-8">
              <Trophy size={48} className="mx-auto text-amber-500" />
              <div className="mt-4">
                <h3 className="font-semibold text-lg">No Ranked Lists Yet</h3>
                <p className="text-gray-600 mt-2">
                  Create your first ranked list in Collections.
                </p>
              </div>
              <Button
                onClick={() => {
                  handleClose();
                  window.location.href = "/collections?tab=ranks";
                }}
                className="mt-4 bg-purple-600 hover:bg-purple-700 text-white"
              >
                Go to Collections
              </Button>
            </div>
          ) : (
            <>
              <div>
                <label className="text-sm font-medium text-gray-700 mb-2 block">Add to which rank?</label>
                <select
                  value={selectedRankId}
                  onChange={(e) => setSelectedRankId(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                  data-testid="select-rank"
                >
                  <option value="">Select a ranked list...</option>
                  {userRanks.map((rank: any) => (
                    <option key={rank.id} value={rank.id}>
                      {rank.title}
                    </option>
                  ))}
                </select>
              </div>
              
              {selectedRankId && (
                <>
                  {!selectedMedia && renderMediaTypeFilters("rank-media-type-filters")}
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search for media to add..."
                      className="w-full pl-10 pr-4 py-3 border rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      data-testid="rank-media-search"
                    />
                  </div>
                  
                  {isSearching && (
                    <div className="flex justify-center py-4">
                      <Loader2 className="animate-spin text-purple-500" size={24} />
                    </div>
                  )}
                  
                  {!selectedMedia && searchResults.length > 0 && (
                    <div className="max-h-48 overflow-y-auto space-y-1 rounded-xl border border-gray-100 p-1">
                      {searchResults.slice(0, 6).map((result, idx) => (
                        <button
                          key={`${result.external_id}-${idx}`}
                          onClick={() => {
                            setSelectedMedia(result);
                            setSearchResults([]);
                            setSearchQuery("");
                          }}
                          className="w-full flex items-center gap-3 p-2 hover:bg-gray-100 rounded-xl text-left"
                        >
                          {result.image && (
                            <img src={result.image} alt={result.title} className="w-10 h-14 object-cover rounded" />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-gray-900 line-clamp-2 leading-snug">{result.title}</p>
                            <p className="text-sm text-gray-500">{result.type === 'book_series' ? (result.series_count ? `${result.series_count}-book series` : 'book series') : result.type} {result.year && `• ${result.year}`}</p>
                            {result.creator && result.creator !== 'Unknown Author' && <p className="text-xs text-gray-400 truncate">{result.creator}</p>}
                            {result.type === 'book_series' && result.series_count > 0 && <span className="inline-block text-[10px] font-medium bg-purple-100 text-purple-600 border border-purple-200 px-1.5 py-0.5 rounded-full mt-0.5">📚 {result.series_count} books</span>}
                            {result.type === 'book' && (() => { const s = result.series || ((/^(.+?)\s+and\s+the\s+/i.exec(result.title) || [])[1] || '').trim(); return s ? <span className="inline-block text-[10px] font-medium bg-purple-100 text-purple-600 border border-purple-200 px-1.5 py-0.5 rounded-full mt-0.5">📚 {s}</span> : null; })()}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  
                  {selectedMedia && (
                    <div className="flex items-center gap-3 p-3 bg-amber-50 rounded-lg">
                      {selectedMedia.image && (
                        <img src={selectedMedia.image} alt={selectedMedia.title} className="w-12 h-16 object-cover rounded" />
                      )}
                      <div className="flex-1">
                        <p className="font-semibold text-gray-900">{selectedMedia.title}</p>
                        <p className="text-sm text-gray-600">{selectedMedia.type} {selectedMedia.year && `• ${selectedMedia.year}`}</p>
                      </div>
                      <button onClick={() => setSelectedMedia(null)} className="p-1 hover:bg-amber-100 rounded">
                        <X size={18} className="text-gray-500" />
                      </button>
                    </div>
                  )}
                </>
              )}
              
              <div className="pt-2 border-t">
                <button
                  onClick={() => {
                    handleClose();
                    window.location.href = "/collections?tab=ranks";
                  }}
                  className="text-sm text-purple-600 hover:text-purple-700 font-medium"
                >
                  Create new ranked list instead →
                </button>
              </div>
            </>
          )}
        </div>
      );
    }
    
    if (selectedAction === "challenge") {
      return (
        <div className="space-y-4">
          <div className="text-center py-6">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-pink-50 flex items-center justify-center">
              <Swords size={32} className="text-pink-500" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Challenge a Friend</h3>
            <p className="text-gray-500 text-sm">Create a custom challenge and invite friends to compete!</p>
          </div>
          
          <div className="space-y-3">
            <input
              type="text"
              placeholder="Challenge title (e.g., 'Best 90s Movie')"
              className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-pink-500 focus:border-transparent bg-white"
              data-testid="challenge-title-input"
            />
            
            <textarea
              placeholder="Describe your challenge..."
              className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-pink-500 focus:border-transparent bg-white resize-none"
              rows={3}
              data-testid="challenge-description-input"
            />
            
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="Search friends to challenge..."
                className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-pink-500 focus:border-transparent bg-white"
                data-testid="challenge-friend-search"
              />
            </div>
          </div>
          
          <p className="text-center text-xs text-gray-400 pt-2">
            Coming soon! Challenge functionality will be available shortly.
          </p>
        </div>
      );
    }
    
    return null;
  };

  const canPost = () => {
    if (selectedAction === "track") {
      if (roomId) return !!contentText.trim() || ratingValue > 0 || !!selectedMedia;
      if (trackPostType === 'thought')   return !!contentText.trim();
      if (trackPostType === 'hot_take')  return !!contentText.trim() && !!selectedMedia;
      if (trackPostType === 'question')  return !!contentText.trim();
      if (trackPostType === 'rank')      return !!selectedMedia && !!selectedRankId;
      return !!selectedMedia; // review / prediction
    }
    // Allow posting with just a rating OR just content (text is optional if rating is set)
    if (selectedAction === "post") return !!contentText.trim() || ratingValue > 0;
    if (selectedAction === "prediction") return !!contentText.trim() && pollOptions.filter(o => o.trim()).length >= 2;
    if (selectedAction === "rank") return !!selectedMedia && !!selectedRankId;
    if (selectedAction === "challenge") return false;
    return false;
  };

  const getSheetTitle = () => {
    if (!selectedIntent) return null;
    if (selectedIntent === "capture") return roomId ? "Share to Room" : "Add Media";
    if (selectedIntent === "say") return "Say something";
    if (selectedIntent === "play" && !selectedAction) return "Play";
    if (selectedAction) return actions.find(a => a.id === selectedAction)?.label;
    return null;
  };

  const renderPlayHub = () => {
    return (
      <div className="space-y-4 pb-4">
        <div className="grid grid-cols-1 gap-3">
          {playActions.map((action) => (
            <button
              key={action.id}
              onClick={() => handleActionSelect(action.id)}
              className="flex items-center gap-4 p-4 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors"
              data-testid={`play-action-${action.id}`}
            >
              <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
                <action.icon size={20} className="text-purple-600" />
              </div>
              <div className="text-left">
                <p className="font-semibold text-gray-900">{action.label}</p>
                <p className="text-sm text-gray-500">{action.desc}</p>
              </div>
            </button>
          ))}
        </div>
        
        <div className="pt-2 border-t border-gray-100">
          <p className="text-center text-xs text-gray-400 py-2">
            Or explore the Play page for trivia, predictions & more
          </p>
        </div>
      </div>
    );
  };

  const renderSayContent = () => {
    return (
      <div className="space-y-4">
        <div className="flex gap-2">
          <button
            onClick={() => { setSayMode("review"); setSelectedAction("post"); }}
            className={`flex-1 py-2.5 px-4 rounded-full text-sm font-medium transition-all ${
              sayMode === "review" 
                ? "bg-gray-100 text-gray-900 border border-gray-200" 
                : "bg-white text-gray-500 border border-gray-200 hover:bg-gray-50"
            }`}
            data-testid="say-mode-thought"
          >
            Thought
          </button>
        </div>
        
        <MentionTextarea
          value={contentText}
          onChange={setContentText}
          session={session}
          placeholder={
            "What's on your mind?"
          }
          className="min-h-[100px] bg-white text-gray-900 border border-gray-200 rounded-xl"
          testId="say-content-input"
        />
        
        {sayMode === "ask" && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-gray-700">Category (optional)</p>
            <div className="flex flex-wrap gap-2">
              {["Movies", "TV Shows", "Books", "Music", "Podcasts", "Games"].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setRecCategory(recCategory === cat ? "" : cat)}
                  className={`px-3 py-1.5 rounded-full text-sm transition-colors ${
                    recCategory === cat
                      ? "bg-purple-600 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                  data-testid={`rec-category-${cat.toLowerCase()}`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Tag Media Section */}
        {sayMode === "review" && (
          <div className="space-y-2">
            {!selectedMedia ? (
              <>
                {renderMediaTypeFilters("say-media-type-filters")}
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tag a movie, show, book... (optional)"
                    className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-xl bg-gray-50 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    data-testid="say-media-search"
                  />
                </div>
              </>
            ) : null}
            
            {isSearching && (
              <div className="flex justify-center py-2">
                <Loader2 className="animate-spin text-purple-500" size={20} />
              </div>
            )}
            
            {!selectedMedia && searchResults.length > 0 && (
              <div className="max-h-32 overflow-y-auto space-y-1 bg-gray-50 rounded-xl p-2">
                {searchResults.slice(0, 4).map((result, idx) => (
                  <button
                    key={`${result.external_id}-${idx}`}
                    onClick={() => {
                      setSelectedMedia(result);
                      setSearchResults([]);
                      setSearchQuery("");
                    }}
                    className="w-full flex items-center gap-2 p-2 hover:bg-gray-100 rounded-xl text-left"
                    data-testid={`say-search-result-${result.external_id}`}
                  >
                    {result.image && (
                      <img src={result.image} alt={result.title} className="w-8 h-10 object-cover rounded" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 line-clamp-2 leading-snug">{result.title}</p>
                      <p className="text-xs text-gray-500">{result.type}{getBookVolumeLabel(result) ? ` • ${getBookVolumeLabel(result)}` : ''}{result.creator && result.creator !== 'Unknown Author' ? ` • ${result.creator}` : ''}</p>
                      {result.type === 'book' && result.series && <span className="inline-block text-[10px] font-medium bg-purple-100 text-purple-600 border border-purple-200 px-1.5 py-0.5 rounded-full mt-0.5">📚 {result.series}</span>}
                    </div>
                  </button>
                ))}
              </div>
            )}
            
            {selectedMedia && (
              <div className="flex items-center gap-2 p-2 bg-purple-50 rounded-lg">
                {selectedMedia.image && (
                  <img src={selectedMedia.image} alt={selectedMedia.title} className="w-8 h-10 object-cover rounded" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{selectedMedia.title}</p>
                  <p className="text-xs text-gray-500 truncate">{selectedMedia.type}{getBookVolumeLabel(selectedMedia) ? ` • ${getBookVolumeLabel(selectedMedia)}` : ''}</p>
                </div>
                <button onClick={() => setSelectedMedia(null)} className="p-1 hover:bg-purple-100 rounded">
                  <X size={16} className="text-gray-500" />
                </button>
              </div>
            )}
          </div>
        )}
        
        <div className="flex items-center gap-2">
          <Checkbox
            id="spoilers"
            checked={containsSpoilers}
            onCheckedChange={(checked) => setContainsSpoilers(!!checked)}
          />
          <label htmlFor="spoilers" className="text-sm text-gray-600">
            Contains spoilers
          </label>
        </div>
      </div>
    );
  };

  return (
    <>
    <Sheet open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <SheetContent
        side="bottom"
        className="rounded-t-3xl !bg-white flex flex-col overflow-hidden p-0 !shadow-none !border-0 !outline-none"
        style={{
          backgroundColor: "white",
          height: "92svh",
          boxShadow: "none",
          border: "none",
        }}
      >
        {/* ── Drag handle ── */}
        <div className="flex-shrink-0 pt-3 pb-1 flex items-center justify-center">
          <div className="w-10 h-1 rounded-full bg-gray-200" />
        </div>

        {/* ── Scrollable body ── */}
        <div className="flex-1 overflow-y-auto px-4 pb-safe pt-2">
          {renderActionContent()}
        </div>
      </SheetContent>
    </Sheet>

    {/* ── Media search modal ── */}
    <Dialog open={isMediaModalOpen} onOpenChange={(open) => { setIsMediaModalOpen(open); if (!open) { setSearchQuery(""); setSearchResults([]); setMediaTypeFilter(undefined); } }}>
      <DialogContent
        className="rounded-2xl !bg-white w-[calc(100vw-2rem)] max-w-md flex flex-col min-h-0 overflow-hidden gap-3"
        style={{
          maxHeight: "80vh",
        }}
      >
        <DialogHeader className="pb-0">
          <DialogTitle className="text-base font-semibold text-gray-900">Add media</DialogTitle>
        </DialogHeader>

        {renderMediaTypeFilters("rate-media-type-filters")}

        {/* Search input */}
        <div className="relative flex-shrink-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={mediaTypeFilter ? `Search ${mediaTypeFilter}s…` : 'Search movies, shows, books…'}
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl bg-white text-sm focus:ring-2 focus:ring-purple-500 focus:border-transparent"
            autoFocus
            data-testid="quick-action-search"
          />
        </div>

        {/* Results */}
        {isSearching && (
          <div className="flex justify-center py-4">
            <Loader2 className="animate-spin text-purple-500" size={20} />
          </div>
        )}
        {correctedQuery && !isSearching && searchResults.length > 0 && (
          <p className="text-xs text-purple-600 px-1 pb-1">Showing results for "{correctedQuery}"</p>
        )}
        {searchResults.length > 0 && (
          <div
            className="overflow-y-auto overscroll-contain border border-gray-100 rounded-xl flex-1 min-h-0 [-webkit-overflow-scrolling:touch]"
            style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom, 0px))" }}
          >
            {(mediaTypeFilter
              ? searchResults.filter(r => r.type === mediaTypeFilter || (mediaTypeFilter === 'book' && r.type === 'book_series'))
              : searchResults
            ).slice(0, 8).map((result, idx) => (
              <button
                key={`${result.external_id}-${idx}`}
                onClick={() => { setSelectedMedia(result); setSearchResults([]); setSearchQuery(""); setMediaTypeFilter(undefined); setIsMediaModalOpen(false); }}
                className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-gray-50 rounded-xl text-left border-b border-gray-50 last:border-0"
                data-testid={`search-result-${result.external_id}`}
              >
                {result.image && <img src={result.image} alt={result.title} className="w-8 h-11 object-cover rounded flex-shrink-0" />}
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 text-sm line-clamp-1">{result.title}</p>
                  <p className="text-xs text-gray-500">{result.type === 'book_series' ? (result.series_count ? `${result.series_count}-book series` : 'book series') : result.type}{getBookVolumeLabel(result) ? ` • ${getBookVolumeLabel(result)}` : ''}{result.year && ` • ${result.year}`}</p>
                  {result.creator && result.creator !== 'Unknown Author' && <p className="text-xs text-gray-400 truncate">{result.creator}</p>}
                </div>
                <Plus size={16} className="text-purple-500 shrink-0" />
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>

    {/* List Selection Drawer */}
    <Drawer open={isListDrawerOpen} onOpenChange={setIsListDrawerOpen}>
      <DrawerContent className="bg-white rounded-t-2xl">
        <DrawerHeader className="text-center pb-2 border-b border-gray-100">
          <DrawerTitle className="text-lg font-semibold text-gray-900">Add to List</DrawerTitle>
          {selectedMedia && (
            <p className="text-sm text-gray-500 mt-1">{selectedMedia.title}{getBookVolumeLabel(selectedMedia) ? ` • ${getBookVolumeLabel(selectedMedia)}` : ''}</p>
          )}
        </DrawerHeader>
        <div className="px-4 py-4 max-h-[60vh] overflow-y-auto space-y-2">
          <button
            onClick={() => setIsListDrawerOpen(false)}
            className="w-full p-4 text-left rounded-lg hover:bg-gray-50 flex items-center gap-3 transition-colors"
          >
            <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
              <X className="text-gray-500" size={20} />
            </div>
            <div className="flex-1">
              <p className="font-medium text-gray-900">Cancel</p>
              <p className="text-sm text-gray-500">Go back</p>
            </div>
          </button>
          {userLists.filter((list: any) => {
            const lower = (list.title || '').toLowerCase();
            return list.is_default && (lower.includes('currently') || lower.includes('want') ||
              lower.includes('finished') || lower.includes('not finish') || lower.includes('favorite'));
          }).map((list: any) => {
            const getListStyle = (title: string) => {
              const lower = title.toLowerCase();
              if (lower.includes('currently') || lower.includes('watching') || lower.includes('reading')) {
                return { bg: 'bg-purple-100', icon: <Play className="text-purple-600" size={20} /> };
              }
              if (lower.includes('queue') || lower.includes('want')) {
                return { bg: 'bg-blue-100', icon: <Clock className="text-blue-600" size={20} /> };
              }
              if (lower.includes('finished') || lower.includes('complete')) {
                return { bg: 'bg-green-100', icon: <Check className="text-green-600" size={20} /> };
              }
              if (lower.includes('dnf') || lower.includes('not finish')) {
                return { bg: 'bg-red-100', icon: <Ban className="text-red-600" size={20} /> };
              }
              if (lower.includes('favorite')) {
                return { bg: 'bg-yellow-100', icon: <Heart className="text-yellow-600" size={20} /> };
              }
              return { bg: 'bg-purple-100', icon: <Folder className="text-purple-600" size={20} /> };
            };
            const style = getListStyle(list.title);
            const desc = list.title.toLowerCase().includes('currently') ? 'Currently consuming' :
                         list.title.toLowerCase().includes('queue') || list.title.toLowerCase().includes('want') ? 'Save for later' :
                         list.title.toLowerCase().includes('finished') ? 'Completed media' :
                         list.title.toLowerCase().includes('dnf') ? 'Stopped watching/reading' :
                         list.title.toLowerCase().includes('favorite') ? 'Your favorites' : 'Custom list';
            
            return (
              <button
                key={list.id}
                onClick={() => {
                  setSelectedListId(list.id);
                  setIsListDrawerOpen(false);
                }}
                className="w-full p-4 text-left rounded-lg hover:bg-gray-50 flex items-center gap-3 transition-colors"
              >
                <div className={`w-10 h-10 ${style.bg} rounded-full flex items-center justify-center`}>
                  {style.icon}
                </div>
                <div className="flex-1">
                  <p className="font-medium text-gray-900">{list.title}</p>
                  <p className="text-sm text-gray-500">{desc}</p>
                </div>
                {selectedListId === list.id && (
                  <Check size={20} className="text-purple-600" />
                )}
              </button>
            );
          })}
        </div>
      </DrawerContent>
    </Drawer>
    <Dialog open={showCreateRankDialog} onOpenChange={(open) => { setShowCreateRankDialog(open); if (!open) { setNewRankName(""); setNewRankVisibility("public"); } }}>
      <DialogContent className="rounded-2xl !bg-white w-[calc(100vw-2rem)] max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-gray-900">Create Rank</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1.5 block">Title</label>
            <Input
              className="bg-white text-gray-900 border-gray-300 placeholder:text-gray-400"
              placeholder="e.g. Best Movies of 2024"
              value={newRankName}
              onChange={(e) => setNewRankName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && newRankName.trim()) createRankMutation.mutate(); }}
              autoFocus
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1.5 block">Visibility</label>
            <div className="flex gap-2">
              {(['public', 'private'] as const).map(v => (
                <button
                  key={v}
                  onClick={() => setNewRankVisibility(v)}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                    newRankVisibility === v
                      ? 'bg-purple-600 border-purple-600 text-white'
                      : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
                  }`}
                >
                  {v === 'public' ? <Globe size={15} /> : <Lock size={15} />}
                  {v.charAt(0).toUpperCase() + v.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <Button
            className="w-full text-white rounded-xl"
            style={{ background: 'linear-gradient(135deg, #7c3aed, #db2777)' }}
            onClick={() => createRankMutation.mutate()}
            disabled={!newRankName.trim() || createRankMutation.isPending}
          >
            {createRankMutation.isPending ? (
              <><Loader2 size={16} className="mr-2 animate-spin" /> Creating...</>
            ) : (
              'Create & Add Items'
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
}
