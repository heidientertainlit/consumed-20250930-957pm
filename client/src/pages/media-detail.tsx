import { BookArtworkImage, isBookArtworkType } from "@/components/book-artwork-image";

import { useState, useEffect, useRef } from "react";
import { StarRater } from "@/components/star-rater";
import { StarRatingControl } from "@/components/star-rating-control";
import { RatingStar, RatingStars } from "@/components/rating-stars";
import { formatRating } from "@/lib/rating";
import { ArrowLeft, ArrowUp, ArrowDown, Forward, Share, Star, Bookmark, Calendar, Clock, ExternalLink, Plus, Trash2, ChevronDown, List, Target, MessageCircle, Send, Film, Tv, BookOpen, Music, Mic, Clapperboard, Youtube, Gamepad2, Loader2, TrendingUp, ListPlus, Flame, Lightbulb, Users, Dna, Heart, ThumbsUp, ThumbsDown, Check, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProgressSheetContent, ProgressSheetBody, ProgressSheetActions } from "@/components/progress-sheet-layout";
import Navigation from "@/components/navigation";
import RoomComposer, { DISCUSSION_TAGS, dbTagToDisplay } from "@/components/room-composer";
import { useRoute, useLocation, useSearch } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { GuestGate } from "@/components/guest-signup-gate";
import { SUPABASE_ANON_KEY } from "@/lib/supabase";
import MentionInput from "@/components/mention-input";
import { shareLink } from "@/lib/share";
import { MEDIA_MATCH_SCORER_VERSION } from "@/lib/media-match";
import { mediaTypeLabel } from "@/lib/media-type-label";
import { MediaDetailTabs, MediaTakesHeading, MediaTakeInput } from "@/components/media-detail-social-header";

const DETAIL_TYPE_ICONS: Record<string, typeof Film> = {
  book: BookOpen,
  book_series: BookOpen,
  movie: Clapperboard,
  tv: Tv,
  music: Music,
  podcast: Mic,
  youtube: Youtube,
  game: Gamepad2,
};
import { useToast } from "@/hooks/use-toast";
import { showMediaAdded } from "@/lib/media-added-confirmation";
import { useDnaArchetype } from "@/hooks/use-dna-archetype";
import { QuickAddModal } from "@/components/quick-add-modal";
import { QuickAddListSheet } from "@/components/quick-add-list-sheet";
import { ReportButton } from "@/components/report-button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { applyCommentVoteToTree, commentIndentStep, CommentVoteActions, ConversationStarterPrompts, fetchVisibleCommentTree, isCurrentCommentVisibility, isShortSingleSentenceTake, MEDIA_CONVERSATION_PROMPTS, nestedReplyCount, normalizeCommentTree, normalizeCommentVote, previewReplies, remainingReplyCount, requestCommentVote, splitTakeOpeningSentence, visibleReplySlice } from "@/components/media-detail-conversation";
import { isTerminalListConversationPilot } from "@/lib/media-conversation-pilot";

import { supabase, SUPABASE_URL } from "@/lib/supabase";
import { prepareBookArtwork } from "@/lib/book-artwork";
import { PollsCarousel } from "@/components/polls-carousel";
import MoreLikeThis, { type SimilarMediaItem } from "@/components/more-like-this";
import CommunityMediaPilot from "@/components/community-media-pilot";
import { useSimilarMedia } from "@/hooks/use-similar-media";
import { supportsMediaPairings, pairingTarget } from "@/lib/media-pairing-suggestions";
import { useBlockedUsers } from "@/hooks/use-blocked-users";
import { apiRequest } from "@/lib/queryClient";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

// Media-detail composer tags: "Rate" (default here) + shared conversation tags
// (Discussion, Take, Theory, Question). Rooms keep "Discussion" as their default.
const MEDIA_TAGS = [
  { label: "Rate", db: "rate", icon: Star, bg: "#fef9c3", fg: "#ca8a04" },
  ...DISCUSSION_TAGS,
];

export default function MediaDetail() {
  const [matchStandard, paramsStandard] = useRoute("/media/:type/:source/:id");
  const [matchPrefixed, paramsPrefixed] = useRoute("/media/:type/:source/:prefix/:id");
  const [matchOpenLibrary, paramsOpenLibrary] = useRoute(/^\/media\/book\/openlibrary\/\/works\/(?<id>[^/]+)\/?$/i);
  const [matchOpenLibraryAlias, paramsOpenLibraryAlias] = useRoute(/^\/media\/book\/open_library\/\/works\/(?<id>[^/]+)\/?$/i);
  const [, setLocation] = useLocation();
  
  // Existing links insert a leading-slash work key directly into the path.
  // Preserve that original ID; do not rewrite saved IDs or the working routes.
  const leadingSlashSource = matchOpenLibrary ? 'openlibrary' : matchOpenLibraryAlias ? 'open_library' : null;
  const leadingSlashParams = matchOpenLibrary ? paramsOpenLibrary : paramsOpenLibraryAlias;
  const params = leadingSlashSource && leadingSlashParams ? {
    type: 'book',
    source: leadingSlashSource,
    id: `/works/${leadingSlashParams.id}`
  } : matchPrefixed && paramsPrefixed ? {
    type: paramsPrefixed.type,
    source: paramsPrefixed.source,
    id: `${paramsPrefixed.prefix}/${paramsPrefixed.id}`
  } : paramsStandard;
  const isThreadPilot = isTerminalListConversationPilot({
    type: params?.type,
    source: params?.source,
    id: params?.id,
  });
  const isUniversalPilot = !isThreadPilot;
  const { session, user } = useAuth();
  const blockedUsers = useBlockedUsers(user?.id);
  const { archetypeKey } = useDnaArchetype();
  const [showAbout, setShowAbout] = useState(false);
  const [showAllPlatforms, setShowAllPlatforms] = useState(false);
  // Dormant: the full reviews list (Activity Section) is gated on showReviews, whose only
  // trigger was the hero "Hot Takes" stat. That stat row is hidden for now, so this stays
  // false. Kept in place (not removed) so it can be re-enabled with the stat row later.
  const [showReviews, setShowReviews] = useState(false);
  const [mediaTab, setMediaTab] = useState<'takes' | 'play'>('takes');
  const didScrollToTakesRef = useRef(false);
  const scrolledTargetPostRef = useRef<string | null>(null);
  const searchString = useSearch();
  const targetPostId = new URLSearchParams(searchString).get('post');
  useEffect(() => {
    scrolledTargetPostRef.current = null;
  }, [targetPostId, params?.type, params?.source, params?.id]);
  useEffect(() => {
    const tabParam = new URLSearchParams(searchString).get('tab');
    if (tabParam === 'takes' && !targetPostId) {
      setMediaTab('takes');
      if (!didScrollToTakesRef.current) {
        didScrollToTakesRef.current = true;
        const timer = window.setTimeout(() => {
          composeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 250);
        return () => window.clearTimeout(timer);
      }
    }
  }, [params?.type, params?.source, params?.id, searchString, targetPostId]);
  const [showConversations, setShowConversations] = useState(false);
  const [isTrackModalOpen, setIsTrackModalOpen] = useState(false);
  const [likedPosts, setLikedPosts] = useState<Set<string>>(new Set());
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState("");
  const [replyingToComment, setReplyingToComment] = useState<number | null>(null);
  const [commentReplyContent, setCommentReplyContent] = useState("");
  const [expandedTake, setExpandedTake] = useState<string | null>(null);
  const [disagreedTakes, setDisagreedTakes] = useState<Set<string>>(new Set());
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddMedia, setQuickAddMedia] = useState<any>(null);
  const [quickAddPostType, setQuickAddPostType] = useState<"predict" | "review">("review");
  const [expandedComments, setExpandedComments] = useState<Record<string, any[]>>({});
  const [previewComments, setPreviewComments] = useState<Record<string, any[]>>({});
  const previewActiveRequests = useRef(0);
  const previewPumpRef = useRef<() => void>(() => {});
  const [loadingPreviews, setLoadingPreviews] = useState<Set<string>>(new Set());
  const [failedPreviews, setFailedPreviews] = useState<Set<string>>(new Set());
  const [loadingComments, setLoadingComments] = useState<Set<string>>(new Set());
  const [failedComments, setFailedComments] = useState<Set<string>>(new Set());
  const [commentVotes, setCommentVotes] = useState<Map<string, "up" | "down" | null>>(new Map());
  const [pendingCommentVotes, setPendingCommentVotes] = useState<Set<string>>(new Set());
  const [expandedReplyCounts, setExpandedReplyCounts] = useState<Record<string, number>>({});
  const [commentPrompt, setCommentPrompt] = useState("");
  const [composeRating, setComposeRating] = useState(0);
  const [composeContainsSpoilers, setComposeContainsSpoilers] = useState(false);
  const [revealedSpoilerTakes, setRevealedSpoilerTakes] = useState<Set<string>>(new Set());
  const [composeHoverRating, setComposeHoverRating] = useState(0);
  const [composeSelectedList, setComposeSelectedList] = useState<{ name: string; isCustom: boolean; id?: string } | null>(null);
  const [isComposePosting, setIsComposePosting] = useState(false);
  const composePostingRef = useRef(false);
  const [composePredictionOptions, setComposePredictionOptions] = useState<string[]>(["", ""]);
  const [composerOpen, setComposerOpen] = useState(false);
  const [commentPromptVersion, setCommentPromptVersion] = useState(0);
  const composeSectionRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: takeAuthor } = useQuery({
    queryKey: ['media-take-author', user?.id],
    enabled: !!session && !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('public_user_profiles')
        .select('avatar, first_name')
        .eq('id', user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    staleTime: 60_000,
  });
  // Routes deliberately remain provider based. Resolve their durable identity when
  // available, but treat resolver failures as a legacy-route fallback.
  const { data: canonicalMediaId = null } = useQuery({
    queryKey: ['canonical-media-id', params?.source, params?.id],
    queryFn: async () => {
      if (!params?.source || !params?.id) return null;
      const { data, error } = await supabase.rpc('resolve_media_canonical_id', {
        p_external_source: params.source,
        p_external_id: params.id,
      });
      if (error) return null;
      return typeof data === 'string' ? data : data?.canonical_media_id || data?.canonicalMediaId || null;
    },
    enabled: !!params?.source && !!params?.id,
    retry: false,
  });
  const preferredMediaRows = async (table: 'media_ratings' | 'social_posts' | 'list_items', select: string, userOnly = false) => {
    const legacyColumn = table === 'social_posts' ? 'media_external_id' : 'external_id';
    const legacySourceColumn = table === 'social_posts' ? 'media_external_source' : 'external_source';
    // media_ratings retains its historical media_external_* names.
    const idColumn = table === 'media_ratings' ? 'media_external_id' : legacyColumn;
    const sourceColumn = table === 'media_ratings' ? 'media_external_source' : legacySourceColumn;
    let legacy = supabase.from(table).select(select).eq(idColumn, params?.id).eq(sourceColumn, params?.source);
    let canonical = canonicalMediaId ? supabase.from(table).select(select).eq('canonical_media_id', canonicalMediaId) : null;
    if (userOnly && user?.id) {
      legacy = legacy.eq('user_id', user.id);
      canonical = canonical?.eq('user_id', user.id) || null;
    }
    const [canonicalResult, legacyResult] = await Promise.all([canonical, legacy]);
    const deduped = new Map<string, any>();
    const rowKey = (row: any) => table === 'media_ratings' ? row.user_id : (row.id || row.user_id);
    (legacyResult.data || []).forEach((row: any) => deduped.set(rowKey(row), row));
    (canonicalResult?.data || []).forEach((row: any) => deduped.set(rowKey(row), row));
    return Array.from(deduped.values());
  };

  // Progress sheet state
  const [isProgressSheetOpen, setIsProgressSheetOpen] = useState(false);
  const [isListSheetOpen, setIsListSheetOpen] = useState(false);
  const [recommendationToAdd, setRecommendationToAdd] = useState<SimilarMediaItem | null>(null);
  const [editProgress, setEditProgress] = useState(0);
  const [editTotal, setEditTotal] = useState(0);
  const [editMode, setEditMode] = useState<'percent' | 'page' | 'episode' | 'minutes'>('percent');
  const blockSignature = [...(blockedUsers.data || [])].sort().join(",");
  const commentVisibilityKey = `${user?.id}|${params?.id}|${params?.source}|${blockSignature}|${blockedUsers.status}`;
  const commentVisibilityRef = useRef(commentVisibilityKey);
  commentVisibilityRef.current = commentVisibilityKey;

  useEffect(() => {
    setCommentVotes(new Map());
    setPendingCommentVotes(new Set());
    setExpandedReplyCounts({});
    setPreviewComments({});
    setLoadingPreviews(new Set());
    setFailedPreviews(new Set());
    setLoadingComments(new Set());
  }, [commentVisibilityKey]);

  // Scroll to top when page loads (unless deep-linking to a specific conversation)
  useEffect(() => {
    if (!targetPostId) window.scrollTo(0, 0);
    setExpandedComments({});
  }, [params?.id, params?.type, params?.source, targetPostId]);

  // Fetch comments for a post
  const fetchComments = async (postId: string, force = false) => {
    const requestVisibilityKey = commentVisibilityRef.current;
    if (!force && expandedComments[postId]) {
      // Already loaded, just toggle visibility
      return;
    }
    setLoadingComments(prev => new Set(prev).add(postId));
    try {
      const tree = await fetchVisibleCommentTree(postId, session?.access_token || SUPABASE_ANON_KEY, requestVisibilityKey, () => commentVisibilityRef.current);
      if (tree && isCurrentCommentVisibility(requestVisibilityKey, commentVisibilityRef.current)) {
        setExpandedComments(prev => ({ ...prev, [postId]: tree }));
        setFailedComments(prev => { const next = new Set(prev); next.delete(postId); return next; });
      } else {
        if (tree === null) return;
        if (isCurrentCommentVisibility(requestVisibilityKey, commentVisibilityRef.current)) {
          setFailedComments(prev => new Set(prev).add(postId));
          setExpandedComments(prev => ({ ...prev, [postId]: [] }));
        }
      }
    } catch (error) {
      if (isCurrentCommentVisibility(requestVisibilityKey, commentVisibilityRef.current)) {
        setFailedComments(prev => new Set(prev).add(postId));
        setExpandedComments(prev => ({ ...prev, [postId]: [] }));
      }
      console.error('Failed to fetch comments:', error);
    } finally {
      if (isCurrentCommentVisibility(requestVisibilityKey, commentVisibilityRef.current)) {
        setLoadingComments(prev => {
          const newSet = new Set(prev);
          newSet.delete(postId);
          return newSet;
        });
      }
    }
  };

  const fetchPreviewComments = async (postId: string, force = false) => {
    if (!force && (previewComments[postId] || loadingPreviews.has(postId))) return;
    const requestVisibilityKey = commentVisibilityRef.current;
    setLoadingPreviews((previous) => new Set(previous).add(postId));
    try {
      const tree = await fetchVisibleCommentTree(postId, session?.access_token || SUPABASE_ANON_KEY, requestVisibilityKey, () => commentVisibilityRef.current);
      if (tree === null) return;
      if (isCurrentCommentVisibility(requestVisibilityKey, commentVisibilityRef.current)) {
        setPreviewComments((previous) => ({ ...previous, [postId]: tree }));
        setFailedPreviews((previous) => { const next = new Set(previous); next.delete(postId); return next; });
      }
    } catch {
      if (isCurrentCommentVisibility(requestVisibilityKey, commentVisibilityRef.current)) {
        setFailedPreviews((previous) => new Set(previous).add(postId));
      }
    } finally {
      if (isCurrentCommentVisibility(requestVisibilityKey, commentVisibilityRef.current)) {
        setLoadingPreviews((previous) => { const next = new Set(previous); next.delete(postId); return next; });
      }
    }
  };

  const currentlyExpandedPostId = expandedTake?.split(":").slice(1).join(":");
  const openCommentIds = currentlyExpandedPostId && expandedComments[currentlyExpandedPostId] ? currentlyExpandedPostId : "";
  useEffect(() => {
    if (!openCommentIds || !session?.access_token || !blockedUsers.isSuccess) return;
    const requestVisibilityKey = commentVisibilityRef.current;
    let stopped = false;
    const controller = new AbortController();
    const refreshOpenComments = async () => {
      await Promise.all(openCommentIds.split(",").map(async postId => {
        try {
          const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co'}/functions/v1/social-feed-comments?post_id=${postId}&include=meta`, {
            headers: { Authorization: `Bearer ${session.access_token}` }, signal: controller.signal,
          });
          const data = response.ok ? await response.json() : { comments: [] };
          if (!stopped && isCurrentCommentVisibility(requestVisibilityKey, commentVisibilityRef.current)) {
            if (response.ok) setExpandedComments(prev => ({ ...prev, [postId]: normalizeCommentTree(data.comments || []) }));
            else setFailedComments(prev => new Set(prev).add(postId));
          }
        } catch {
          if (!stopped && isCurrentCommentVisibility(requestVisibilityKey, commentVisibilityRef.current)) setFailedComments(prev => new Set(prev).add(postId));
        }
      }));
    };
    // A changed block set must invalidate cached descendants immediately.
    setExpandedComments(prev => Object.fromEntries(Object.entries(prev).map(([id]) => [id, []])));
    void refreshOpenComments();
    const timer = window.setInterval(() => void refreshOpenComments(), 30000);
    return () => { stopped = true; controller.abort(); window.clearInterval(timer); };
  }, [openCommentIds, session?.access_token, commentVisibilityKey]);

  const toggleComments = (postId: string) => {
    if (expandedComments[postId]) {
      // Hide comments
      setExpandedComments(prev => {
        const newState = { ...prev };
        delete newState[postId];
        return newState;
      });
      setReplyingTo(null);
    } else {
      // Show comments and fetch them
      fetchComments(postId);
      setReplyingTo(postId);
    }
  };

  // Like mutation - uses social-feed-like edge function
  const likeMutation = useMutation({
    mutationFn: async (postId: string) => {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co'}/functions/v1/social-feed-like`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session?.access_token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ post_id: postId })
        }
      );
      const data = await response.json();
      if (!response.ok) {
        // If already liked, try to unlike
        if (data.error === 'Already liked') {
          const unlikeResponse = await fetch(
            `${import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co'}/functions/v1/social-feed-like`,
            {
              method: 'DELETE',
              headers: {
                'Authorization': `Bearer ${session?.access_token}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({ post_id: postId })
            }
          );
          if (!unlikeResponse.ok) throw new Error('Failed to unlike');
          return { liked: false };
        }
        throw new Error(data.error || 'Failed to like');
      }
      return { liked: true };
    },
    onSuccess: (data, postId) => {
      setLikedPosts(prev => {
        const newSet = new Set(prev);
        if (data.liked) {
          newSet.add(postId);
        } else {
          newSet.delete(postId);
        }
        return newSet;
      });
      queryClient.invalidateQueries({ queryKey: ['media-detail'] });
      queryClient.invalidateQueries({ queryKey: ['media-social-activity'] });
      queryClient.invalidateQueries({ queryKey: ['social-feed'] });
    }
  });

  // Reply mutation - uses social-feed-comments edge function
  const replyMutation = useMutation({
    mutationFn: async ({ postId, content, parentCommentId }: { postId: string; content: string; parentCommentId?: number }) => {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co'}/functions/v1/social-feed-comments`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session?.access_token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ post_id: postId, content, parent_comment_id: parentCommentId })
        }
      );
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to add reply');
      }
      return response.json();
    },
    onSuccess: (_, variables) => {
      setReplyContent("");
      setCommentReplyContent("");
      setReplyingToComment(null);
      // Force a fresh fetch so the new comment/reply shows without a page refresh.
      fetchComments(variables.postId, true);
      if (previewComments[variables.postId]) {
        setPreviewComments((current) => {
          const next = { ...current };
          delete next[variables.postId];
          return next;
        });
        fetchPreviewComments(variables.postId, true);
      }
      queryClient.invalidateQueries({ queryKey: ['media-detail'] });
      queryClient.invalidateQueries({ queryKey: ['media-social-activity'] });
      queryClient.invalidateQueries({ queryKey: ['post-comments', variables.postId] });
      queryClient.invalidateQueries({ queryKey: ['social-feed'] });
    }
  });

  const handleLike = (postId: string) => {
    if (!session?.access_token) {
      toast({ title: "Please sign in to like posts", variant: "destructive" });
      return;
    }
    likeMutation.mutate(postId);
  };

  const handleAgree = async (postId: string) => {
    if (!user?.id) {
      toast({ title: "Please sign in to react", variant: "destructive" });
      return;
    }
    if (disagreedTakes.has(postId)) {
      setDisagreedTakes(prev => {
        const next = new Set(prev);
        next.delete(postId);
        return next;
      });
      await supabase.from('post_reactions').delete()
        .eq('social_post_id', postId)
        .eq('user_id', user.id);
    }
    handleLike(postId);
  };

  const handleDisagree = async (postId: string) => {
    if (!user?.id) {
      toast({ title: "Please sign in to react", variant: "destructive" });
      return;
    }
    const wasDisagreed = disagreedTakes.has(postId);
    setDisagreedTakes(prev => {
      const next = new Set(prev);
      if (wasDisagreed) next.delete(postId);
      else next.add(postId);
      return next;
    });
    if (likedPosts.has(postId)) handleLike(postId);
    if (wasDisagreed) {
      await supabase.from('post_reactions').delete()
        .eq('social_post_id', postId)
        .eq('user_id', user.id);
    } else {
      await supabase.from('post_reactions').upsert(
        { social_post_id: postId, user_id: user.id, reaction: 'disagree' },
        { onConflict: 'social_post_id,user_id' },
      );
    }
  };

  const handleReply = (postId: string) => {
    if (!replyContent.trim()) return;
    replyMutation.mutate({ postId, content: replyContent });
  };

  const handleCommentReply = (postId: string, parentCommentId: number) => {
    if (!commentReplyContent.trim()) return;
    replyMutation.mutate({ postId, content: commentReplyContent, parentCommentId });
  };

  const handleCommentVote = async (comment: any, postId: string, direction: "up" | "down") => {
    const requestVisibilityKey = commentVisibilityRef.current;
    if (!session?.access_token) {
      toast({ title: "Please sign in to react", variant: "destructive" });
      return;
    }
    const id = String(comment.id);
    if (pendingCommentVotes.has(id)) return;
    const previous = commentVotes.has(id)
      ? commentVotes.get(id) ?? null
      : normalizeCommentVote(comment.currentUserVote ?? comment.current_user_vote ?? comment.userVote ?? comment.user_vote);
    const next = previous === direction ? null : direction;
    setCommentVotes((current) => {
      const updated = new Map(current);
      updated.set(id, next);
      return updated;
    });
    setPendingCommentVotes((current) => new Set(current).add(id));
    try {
      const result = await requestCommentVote(session.access_token, id, direction, previous);
      if (!isCurrentCommentVisibility(requestVisibilityKey, commentVisibilityRef.current)) return;
      if (isCurrentCommentVisibility(requestVisibilityKey, commentVisibilityRef.current)) {
        setCommentVotes((current) => new Map(current).set(id, result.userVote));
      }
      setExpandedComments((current) => Object.fromEntries(
        Object.entries(current).map(([threadId, comments]) => [
          threadId,
          applyCommentVoteToTree(comments, id, result),
        ]),
      ));
      setPreviewComments((current) => current[postId]
        ? { ...current, [postId]: applyCommentVoteToTree(current[postId], id, result) }
        : current);
    } catch {
      if (!isCurrentCommentVisibility(requestVisibilityKey, commentVisibilityRef.current)) return;
      setCommentVotes((current) => {
        const updated = new Map(current);
        updated.set(id, previous);
        return updated;
      });
      toast({ title: "Couldn't save your reaction", description: "Please try again.", variant: "destructive" });
    } finally {
      if (isCurrentCommentVisibility(requestVisibilityKey, commentVisibilityRef.current)) setPendingCommentVotes((current) => {
        const updated = new Set(current);
        updated.delete(id);
        return updated;
      });
    }
  };

  // Recursive renderer for a comment and its nested reply thread.
  const renderComment = (comment: any, postId: string, depth = 0, previewOnly = false): JSX.Element => {
    const cRaw = comment.users?.display_name || comment.display_name || comment.users?.user_name || comment.username || '';
    const cName = cRaw.includes('+') ? (cRaw.split('+').pop() || cRaw) : (cRaw || 'Someone');
    const isReplying = replyingToComment === comment.id;
    const childReplies = Array.isArray(comment.replies) ? comment.replies : [];
    const childLimit = expandedReplyCounts[String(comment.id)] ?? 10;
    const visibleChildren = visibleReplySlice(childReplies, childLimit);
    const boundedDepth = Math.min(depth, 3);
    const commentId = String(comment.id);
    const resolvedVote = commentVotes.has(commentId)
      ? commentVotes.get(commentId) ?? null
      : normalizeCommentVote(comment.currentUserVote ?? comment.current_user_vote ?? comment.userVote ?? comment.user_vote);
    return (
      <div key={comment.id} className={`${depth > 0 ? "relative before:absolute before:-left-3 before:top-3 before:h-px before:w-3 before:bg-violet-200" : "relative"} ${isThreadPilot ? "thread-comment" : ""}`}>
        <div className="flex items-start gap-2.5">
          <div className={`${isThreadPilot ? "w-9 h-9" : "w-7 h-7"} rounded-full bg-violet-100 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-white`}>
            {(comment.users?.avatar || comment.avatar) ? <img src={comment.users?.avatar || comment.avatar} className="w-full h-full object-cover" alt="" /> : <span className="text-violet-700 text-[10px] font-semibold">{(cName[0] || '?').toUpperCase()}</span>}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className={`${isThreadPilot ? "text-[14px]" : "text-[12px]"} font-semibold text-slate-800`}>{(() => {
                const parts = (cName || '').trim().split(/\s+/);
                return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : (parts[0] || 'Someone');
              })()}</span>
              {comment.created_at && <span className={`${isThreadPilot ? "text-[12px]" : "text-[11px]"} text-slate-400`}>{takeTimeAgo(comment.created_at)}</span>}
              <div className="ml-auto flex items-center gap-1">
                <ReportButton
                  contentType="comment"
                  contentId={String(comment.id)}
                  trigger={isUniversalPilot ? "dots" : "flag"}
                  className={isUniversalPilot ? "" : `${isThreadPilot ? "text-slate-500" : "text-gray-200"} hover:text-red-500 [&_svg]:w-3 [&_svg]:h-3`}
                />
              </div>
            </div>
            {Number(comment.rating) > 0 && <div className="mt-1 flex items-center gap-1 text-amber-500" aria-label={`Rated ${comment.rating} out of 5`}>
              {[1, 2, 3, 4, 5].map((star) => {
                if (!isThreadPilot) return <RatingStar key={star} value={Number(comment.rating)} star={star} size={11} />;
                const fillPercent = Math.max(0, Math.min(100, (Number(comment.rating) - star + 1) * 100));
                return <span key={star} className="relative inline-flex" style={{ width: 13, height: 13 }}>
                  <Star size={13} className="absolute inset-0 text-slate-200" />
                  {fillPercent > 0 && <span className="absolute inset-0 overflow-hidden" style={{ width: `${fillPercent}%` }}><Star size={13} className="max-w-none fill-amber-400 text-amber-400" /></span>}
                </span>;
              })}
              {isThreadPilot && <span className="ml-1 text-[12px] font-medium text-amber-700">{formatRating(Number(comment.rating))}</span>}
            </div>}
            <p className={`${isThreadPilot ? "mt-1.5 text-[16px]" : "mt-1 text-[14px]"} leading-relaxed text-slate-800`}>{comment.content}</p>
            <div className={`${isThreadPilot ? "flex flex-wrap items-center gap-2.5 mt-2" : "flex items-center gap-3 mt-1"}`}>
              <CommentVoteActions
                comment={comment}
                vote={resolvedVote}
                disabled={pendingCommentVotes.has(commentId)}
                variant={isUniversalPilot ? "heart" : "thumbs"}
                onVote={(direction) => { void handleCommentVote(comment, postId, direction); }}
              />
              <button
                onClick={() => { setReplyingToComment(isReplying ? null : comment.id); setCommentReplyContent(''); }}
                className={`inline-flex items-center gap-1 ${isThreadPilot ? "text-[13px]" : "text-[11px]"} font-semibold transition-colors ${isReplying ? 'text-violet-600' : 'text-slate-500 hover:text-violet-500'}`}
                data-testid={`comment-reply-${comment.id}`}
              >
                {isThreadPilot && <MessageCircle size={15} />}
                Reply
              </button>
              {isThreadPilot && (
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-slate-500 transition-colors hover:text-violet-500"
                  data-testid={`comment-share-${comment.id}`}
                >
                  <Share size={15} />
                  Share
                </button>
              )}
            </div>
            {isReplying && (
              <div className="flex items-center gap-2 mt-1.5">
                <MentionInput
                  autoFocus
                  value={commentReplyContent}
                  onChange={setCommentReplyContent}
                  session={session}
                  onSubmit={() => handleCommentReply(postId, comment.id)}
                  placeholder={`Reply to ${cName}...`}
                  className="flex-1 h-auto bg-gray-50 border border-gray-200 rounded-full px-3 py-1.5 text-sm shadow-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-0"
                  testId={`comment-reply-input-${comment.id}`}
                />
                <button
                  onClick={() => handleCommentReply(postId, comment.id)}
                  disabled={!commentReplyContent.trim() || replyMutation.isPending}
                  className="text-sm font-semibold text-purple-600 disabled:text-gray-300"
                  data-testid={`comment-reply-send-${comment.id}`}
                >
                  Post
                </button>
              </div>
            )}
          </div>
        </div>
        {!previewOnly && childReplies.length > 0 && (
          <div
            className={`relative mt-2 space-y-3 ${depth < 3 ? "border-l border-violet-200 pl-3 before:absolute before:-left-px before:top-[-1rem] before:h-4 before:w-px before:bg-violet-200" : ""}`}
            style={{ marginLeft: `${isThreadPilot ? (depth < 3 ? 12 : 0) : commentIndentStep(boundedDepth)}px` }}
          >
            {visibleChildren.map((reply: any) => renderComment(reply, postId, depth + 1))}
            {remainingReplyCount(childReplies, childLimit) > 0 && (
                <button
                type="button"
                data-guest-allowed
                onClick={() => setExpandedReplyCounts((current) => ({ ...current, [commentId]: childLimit + 10 }))}
                  className={isThreadPilot ? "inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1.5 text-[12px] font-semibold text-violet-800 hover:bg-violet-200" : "py-1 text-[11px] font-semibold text-violet-700 hover:text-violet-900"}
                data-testid={`thread-more-${commentId}`}
              >
                {isThreadPilot && <ChevronDown size={15} />}
                View more replies ({remainingReplyCount(childReplies, childLimit)})
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  // Delete comment mutation
  const deleteCommentMutation = useMutation({
    mutationFn: async ({ commentId, postId }: { commentId: string; postId: string }) => {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co'}/functions/v1/delete-comment`,
        {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${session?.access_token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ comment_id: commentId })
        }
      );
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to delete comment');
      }
      return { postId };
    },
    onSuccess: (data) => {
      // Force a fresh fetch so the deletion is reflected without a page refresh.
      fetchComments(data.postId, true);
      if (previewComments[data.postId]) {
        setPreviewComments((current) => {
          const next = { ...current };
          delete next[data.postId];
          return next;
        });
        fetchPreviewComments(data.postId, true);
      }
      queryClient.invalidateQueries({ queryKey: ['media-social-activity'] });
      queryClient.invalidateQueries({ queryKey: ['post-comments', data.postId] });
      queryClient.invalidateQueries({ queryKey: ['social-feed'] });
      toast({ title: "Comment deleted" });
    }
  });

  const handleDeleteComment = (commentId: string, postId: string) => {
    deleteCommentMutation.mutate({ commentId, postId });
  };

  const handleTrackConsumption = () => {
    setIsTrackModalOpen(true);
  };

  const handleShare = async () => {
    try {
      const result = await shareLink({
        kind: 'media',
        obj: {
          type: params?.type,
          source: params?.source,
          id: params?.id
        },
        title: mediaData?.title || 'Check this out on Consumed'
      });
      // Native share sheet opened — no toast needed. Only confirm when we
      // silently copied to the clipboard (desktop fallback).
      if (result === 'copied') {
        toast({ title: "Link copied!" });
      }
    } catch (err) {
      console.error('Failed to share link:', err);
    }
  };

  // Fetch media details from edge function with fallback to cached data
  const { data: mediaItem, isLoading } = useQuery({
    queryKey: ['media-detail', params?.type, params?.source, params?.id],
    gcTime: 0,
    queryFn: async () => {
      // First try the main API
      const response = await fetch(
        `https://mahpgcogwpawvviapqza.supabase.co/functions/v1/get-media-details?source=${params?.source}&external_id=${params?.id}&media_type=${params?.type}`,
        {
          headers: {
            'Authorization': `Bearer ${session?.access_token || SUPABASE_ANON_KEY}`,
            'apikey': SUPABASE_ANON_KEY,
            'Content-Type': 'application/json'
          }
        }
      );
      if (response.ok) {
        return response.json();
      }
      
      // Fallback: Try to get cached info from list_items table
      console.log('API failed, trying fallback from cached media data...');
      const { data: cachedMedia } = await supabase
        .from('list_items')
        .select('title, media_type, creator, image_url, external_id, external_source')
        .eq('external_id', params?.id)
        .eq('external_source', params?.source)
        .limit(1)
        .single();
      
      if (cachedMedia) {
        return {
          title: cachedMedia.title,
          media_type: cachedMedia.media_type || params?.type,
          creator: cachedMedia.creator,
          image_url: cachedMedia.image_url,
          external_id: cachedMedia.external_id,
          external_source: cachedMedia.external_source,
          fromCache: true
        };
      }
      
      // Second fallback: Try to get info from social_posts
      const { data: postMedia } = await supabase
        .from('social_posts')
        .select('media_title, media_type, media_creator, image_url, media_external_id, media_external_source')
        .eq('media_external_id', params?.id)
        .eq('media_external_source', params?.source)
        .not('media_title', 'is', null)
        .limit(1)
        .single();
      
      if (postMedia) {
        return {
          title: postMedia.media_title,
          media_type: postMedia.media_type || params?.type,
          creator: postMedia.media_creator,
          image_url: postMedia.image_url,
          external_id: postMedia.media_external_id,
          external_source: postMedia.media_external_source,
          fromCache: true
        };
      }
      
      console.error('Failed to fetch media details and no cached data found');
      throw new Error('Media not found');
    },
    enabled: !!params?.source && !!params?.id,
    retry: false
  });

  // Fetch user's own rating from media_ratings table (includes private ratings)
  const { data: userRating, isFetched: userRatingFetched } = useQuery({
    queryKey: ['user-media-rating', canonicalMediaId, params?.source, params?.id],
    queryFn: async () => {
      const rows = await preferredMediaRows('media_ratings', 'id, user_id, rating, created_at', true);
      return rows[0] || null;
    },
    enabled: !!params?.source && !!params?.id && !!user?.id
  });

  // Fetch ALL social activity for this specific media
  const { data: socialActivityRows = [] } = useQuery({
    queryKey: ['media-social-activity', canonicalMediaId, params?.source, params?.id],
    queryFn: async () => {
      const data = await preferredMediaRows('social_posts', `
          id,
          user_id,
          post_type,
          persona_conversation_id,
          visibility,
          rating,
          content,
          image_url,
          contains_spoilers,
          created_at,
          likes_count,
          comments_count,
          prediction_pool_id,
          users:public_user_profiles!social_posts_user_id_fkey (
            display_name,
            user_name
          )
        `);
      data.sort((a: any, b: any) => +new Date(b.created_at) - +new Date(a.created_at));

      // Fetch prediction pool details separately for posts that have them
      const postsWithPools = data?.filter(p => p.prediction_pool_id) || [];
      if (postsWithPools.length > 0) {
        const poolIds = postsWithPools.map(p => p.prediction_pool_id);
        const { data: pools } = await supabase
          .from('prediction_pools')
          .select('id, type, title, options, total_participants')
          .in('id', poolIds);

        // Attach pool data to posts
        if (pools) {
          const poolMap = new Map(pools.map(p => [p.id, p]));
          data?.forEach((post: any) => {
            if (post.prediction_pool_id) {
              post.prediction_pools = poolMap.get(post.prediction_pool_id);
            }
          });
        }
      }

      return data || [];
    },
    enabled: !!params?.source && !!params?.id,
    refetchInterval: 30000,
  });
  const socialActivity = (!user?.id || blockedUsers.isSuccess) ? socialActivityRows.filter((post: any) =>
    !(blockedUsers.data || []).includes(post.user_id) &&
    (!post.visibility || post.visibility === 'public' || post.user_id === user?.id)) : [];

  // Previews are fetched only when a take scrolls near the viewport. Each
  // observer batch has two workers and no preview enters the full-thread
  // polling cache, so collapsed takes never trigger a polling loop.
  useEffect(() => {
    const blockFilterReady = !user?.id || blockedUsers.isSuccess;
    if (!blockFilterReady || typeof IntersectionObserver === "undefined") return;
    const requested = new Set<string>();
    const queue: string[] = [];
    let disposed = false;
    const enqueueCard = (card: HTMLElement) => {
      const postId = card.dataset.testid?.replace("take-card-", "");
      if (!postId || !socialActivityRows.some((post: any) => String(post.id) === postId && Number(post.comments_count) > 0)) return;
      if (requested.size >= 5) return;
      if (requested.has(postId) || previewComments[postId] || loadingPreviews.has(postId)) return;
      requested.add(postId);
      queue.push(postId);
      pump();
    };
    const pump = () => {
      while (!disposed && previewActiveRequests.current < 2 && queue.length) {
        const postId = queue.shift()!;
        previewActiveRequests.current += 1;
        void fetchPreviewComments(postId).finally(() => {
          previewActiveRequests.current -= 1;
          previewPumpRef.current();
        });
      }
    };
    previewPumpRef.current = pump;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        enqueueCard(entry.target as HTMLElement);
      }
    }, { rootMargin: "180px 0px" });
    const scanVisibleCards = () => {
      document.querySelectorAll<HTMLElement>('[data-testid^="take-card-"]').forEach((card) => {
        const rect = card.getBoundingClientRect();
        if (rect.bottom >= -180 && rect.top <= window.innerHeight + 180) enqueueCard(card);
      });
    };
    const observeCards = () => {
      document.querySelectorAll<HTMLElement>('[data-testid^="take-card-"]').forEach((card) => observer.observe(card));
      scanVisibleCards();
    };
    observeCards();
    const mutationObserver = new MutationObserver(observeCards);
    mutationObserver.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("scroll", scanVisibleCards, { passive: true });
    return () => {
      disposed = true;
      observer.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener("scroll", scanVisibleCards);
      queue.length = 0;
      if (previewPumpRef.current === pump) previewPumpRef.current = () => {};
    };
  }, [socialActivityRows, commentVisibilityKey, session?.access_token, user?.id, blockedUsers.isSuccess]);

  // Fetch ALL ratings for this media so every rater shows up in the conversation,
  // even users whose rating never produced a social post.
  const { data: allRatings = [] } = useQuery({
    queryKey: ['media-all-ratings', canonicalMediaId, params?.source, params?.id],
    queryFn: async () => {
      const rows = await preferredMediaRows('media_ratings', 'id, user_id, rating, created_at');
      rows.sort((a: any, b: any) => +new Date(b.created_at) - +new Date(a.created_at));
      const userIds = Array.from(new Set(rows.map((r: any) => r.user_id).filter(Boolean)));
      if (userIds.length === 0) return rows.map((r: any) => ({ ...r, users: null }));
      const { data: userRows } = await supabase
        .from('public_user_profiles')
        .select('id, display_name, user_name')
        .in('id', userIds);
      const userMap = new Map((userRows || []).map((u: any) => [u.id, u]));
      return rows.map((r: any) => ({ ...r, users: userMap.get(r.user_id) || null }));
    },
    enabled: !!params?.source && !!params?.id
  });

  // Historical conversations are discoverable by an exact media title/type pair.
  // Exact equality avoids broad title fragments accidentally surfacing unrelated takes.
  const { data: mediaConversations = [] } = useQuery({
    queryKey: ['media-conversations', mediaItem?.title, mediaItem?.media_type, params?.type],
    queryFn: async () => {
      if (!mediaItem?.title) return [];
      const mediaType = mediaItem.media_type || mediaItem.type || params?.type;
      let query = supabase.from('room_takes')
        .select('id, title, body, reply_count, upvotes, media_title, media_type, users:public_user_profiles(display_name, user_name)')
        .eq('media_title', mediaItem.title)
        .order('created_at', { ascending: false })
        .limit(6);
      if (mediaType) query = query.eq('media_type', mediaType);
      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    },
    enabled: !!mediaItem?.title && !!session?.access_token,
    staleTime: 5 * 60 * 1000,
  });

  // Separate reviews from other activity
  const reviews = socialActivity.filter((post: any) => post.rating);
  // Posts shown in the expanded list — rated reviews AND text takes (so text takes are respondable)
  const discussionPosts = socialActivity.filter((post: any) => post.rating || (post.content && post.content.trim()));
  const avgRating = reviews.length > 0
    ? (reviews.reduce((sum: number, r: any) => sum + Number(r.rating), 0) / reviews.length).toFixed(1)
    : null;
  const predictions = socialActivity.filter((post: any) => post.prediction_pool_id && post.prediction_pools?.type === 'predict');
  const polls = socialActivity.filter((post: any) => post.prediction_pool_id && post.prediction_pools?.type === 'vote');
  const conversations = socialActivity.filter((post: any) => !post.rating && !post.prediction_pool_id && post.content && post.content.trim());

  // --- Hero stats (REAL data only; no fabricated numbers) ---
  const takes = socialActivity.filter((post: any) => post.rating || (post.content && post.content.trim() && !post.prediction_pool_id));
  // Collapse ALL of a user's activity for this title into ONE card. The app
  // inserts a new "rate-review" post every time someone rates, so a single user
  // can have several rating posts plus an "added to <list>" post. We pick one
  // representative card per user (a written take first, then the "added to"
  // post, then a bare rating) and fold in that user's most recent rating, so
  // the rating is never shown as its own separate row.
  const mergedTakes = (() => {
    const groups = new Map<string, any[]>();
    const order: string[] = [];
    for (const post of takes as any[]) {
      if (post.persona_conversation_id) continue;
      const uid = post.user_id || post.id;
      if (!groups.has(uid)) { groups.set(uid, []); order.push(uid); }
      groups.get(uid)!.push(post);
    }
    // Preserve each shared thread, without borrowing another post's rating.
    const result: any[] = takes.filter((post: any) => post.persona_conversation_id);
    for (const uid of order) {
      // posts are newest-first (socialActivity is ordered created_at desc)
      const posts = groups.get(uid)!;
      const freeform = posts.filter((p) => p.content && p.content.trim() && p.post_type !== 'added_to_list');
      const listAdds = posts.filter((p) => p.content && p.content.trim() && p.post_type === 'added_to_list');
      const ratingOnly = posts.filter((p) => !(p.content && p.content.trim()));
      const base = freeform[0] || listAdds[0] || ratingOnly[0];
      if (!base) continue;
      // posts are newest-first, so the first rated post is the user's latest rating.
      const latestRating = posts.find((p) => p.rating != null)?.rating ?? null;
      result.push({ ...base, rating: latestRating ?? base.rating });
    }
    // Fold in users from media_ratings who have NO social post for this title —
    // their rating still deserves a card in the conversation.
    const seenUsers = new Set(result.map((p) => p.user_id).filter(Boolean));
    for (const r of allRatings as any[]) {
      if (!r.user_id || seenUsers.has(r.user_id)) continue;
      seenUsers.add(r.user_id);
      result.push({
        id: `rating-${r.id}`,
        user_id: r.user_id,
        users: r.users,
        rating: r.rating,
        content: '',
        created_at: r.created_at,
        likes_count: 0,
        comments_count: 0,
        post_type: 'rate-review',
        _ratingOnly: true,
      });
    }
    return result;
  })();

  // When arriving from a notification or Trending Chatter (?post=<id>), open Takes,
  // expand that exact thread, and land directly on it without choppy multi-jumps.
  const hasMatchedTargetPost = Boolean(
    targetPostId && (mergedTakes as any[]).some((t: any) => String(t.id) === targetPostId)
  );
  useEffect(() => {
    if (!targetPostId || isLoading || !hasMatchedTargetPost) return;
    if (scrolledTargetPostRef.current === targetPostId) return;

    setMediaTab('takes');
    const matched = (mergedTakes as any[]).find((t: any) => String(t.id) === targetPostId);
    if (matched && !matched._ratingOnly) {
      setExpandedTake(`trending:${matched.id}`);
      void fetchComments(String(matched.id));
    }

    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const cardEl = document.querySelector<HTMLElement>(`[data-testid="take-card-${CSS.escape(targetPostId)}"]`);
        if (!cardEl) return;
        scrolledTargetPostRef.current = targetPostId;
        cardEl.scrollIntoView({ behavior: 'auto', block: 'start' });
        cardEl.style.transition = 'background-color 0.6s ease';
        cardEl.style.backgroundColor = 'rgba(139, 92, 246, 0.08)';
        cardEl.style.borderRadius = '12px';
        window.setTimeout(() => {
          cardEl.style.backgroundColor = 'transparent';
        }, 1600);
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [targetPostId, isLoading, hasMatchedTargetPost]);
  const distinctFanIds = Array.from(new Set((socialActivity as any[]).map((p: any) => p.user_id).filter(Boolean)));
  const fansCount = distinctFanIds.length;
  // Theories feature has no backend yet — real count is 0 until built.
  const theoriesCount = 0;
  const formatCount = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}K` : `${n}`);

  const similarMediaState = useSimilarMedia({
    userId: user?.id,
    accessToken: session?.access_token,
    source: params?.source,
    externalId: params?.id,
    title: mediaItem?.title,
    type: mediaItem?.type || mediaItem?.media_type || params?.type,
  });

  // Query to find which lists contain this media item
  const { data: listsContainingMedia = [] } = useQuery({
    queryKey: ['lists-containing-media', canonicalMediaId, params?.source, params?.id],
    queryFn: async () => {
      if (!user?.id || !params?.id || !params?.source) return [];
      
      const data = await preferredMediaRows('list_items', `
          id,
          list_id,
          title,
          lists!inner (
            id,
            title,
            is_default
          )
        `, true);
      return data;
    },
    enabled: !!user?.id && !!params?.id && !!params?.source,
  });

  // On-demand DNA match: scores THIS title against your taste profile (server-cached)
  const { data: dnaRecMatch } = useQuery({
    queryKey: ['dna-match-score', user?.id, canonicalMediaId, params?.source, params?.id],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;
      const res = await fetch(
        `https://mahpgcogwpawvviapqza.supabase.co/functions/v1/score-media-match`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
             scorer_version: MEDIA_MATCH_SCORER_VERSION,
            external_source: params?.source,
            external_id: params?.id,
             canonical_media_id: canonicalMediaId,
            media_type: params?.type,
            title: (mediaItem as any)?.title,
            creator: (mediaItem as any)?.creator,
            genres: (mediaItem as any)?.genres || [],
            description: (mediaItem as any)?.description,
          }),
        }
      );
      if (!res.ok) return null;
      const json = await res.json();
      // Keep the pending marker so we can poll until the score is ready
      return (typeof json.score === 'number' || json.pending) ? json : null;
    },
    enabled: !!user?.id && !!params?.id && !!params?.source && !!(mediaItem as any)?.title,
    staleTime: 30 * 60 * 1000,
    // v5: callback receives the Query object — poll while the score is still generating
    refetchInterval: (query) => (query.state.data as any)?.pending ? 8000 : false,
    retry: false,
  });

  // Small hero pill: which of the user's system lists holds this item
  const LIST_STATUS_PRIORITY = ["Currently", "Want To", "Finished", "Did Not Finish", "Favorites"];
  const systemListTitles = (listsContainingMedia as any[])
    .map((item: any) => item.lists)
    .filter((l: any) => l?.is_default)
    .map((l: any) => l.title);
  const onListStatus = LIST_STATUS_PRIORITY.find(t => systemListTitles.includes(t)) || null;

  // Query: is this media in the user's "Currently" list?
  // Uses the same edge function as my-library (handles user ID resolution server-side)
  const { data: currentlyItem, refetch: refetchCurrentlyItem } = useQuery({
    queryKey: ['currently-item', canonicalMediaId, params?.source, params?.id, user?.id],
    queryFn: async () => {
      if (!user?.id || !session?.access_token || !params?.id || !params?.source) return null;
      const res = await fetch(
        `https://mahpgcogwpawvviapqza.supabase.co/functions/v1/get-user-lists-with-media?user_id=${user.id}`,
        { headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' } }
      );
      if (!res.ok) return null;
      const data = await res.json();
      const currentlyList = (data.lists || []).find((l: any) => l.title === 'Currently');
      if (!currentlyList?.items) return null;
      const match = currentlyList.items.find(
        (item: any) => (canonicalMediaId && (item.canonical_media_id === canonicalMediaId || item.canonicalMediaId === canonicalMediaId)) ||
          (item.external_id === params.id && item.external_source === params.source)
      );
      return match || null;
    },
    enabled: !!user?.id && !!session?.access_token && !!params?.id && !!params?.source,
    staleTime: 0,
  });

  // Sync sheet state when currently item loads
  useEffect(() => {
    if (currentlyItem) {
      const t = currentlyItem.progress_total ?? currentlyItem.total ?? 0;
      const p = currentlyItem.progress ?? 0;
      const m = currentlyItem.progress_mode || (params?.type === 'book' ? 'page' : 'percent');
      setEditProgress(p);
      setEditTotal(t);
      setEditMode(m as any);
    }
  }, [currentlyItem?.id, currentlyItem?.progress, currentlyItem?.total]);

  // Update progress mutation (for media detail page)
  const updateProgressMutation = useMutation({
    mutationFn: async ({ progress, total, mode }: { progress: number; total: number; mode: string }) => {
      if (!currentlyItem?.id || !session?.access_token) throw new Error('Not available');
      const res = await fetch('https://mahpgcogwpawvviapqza.supabase.co/functions/v1/update-item-progress', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: currentlyItem.id, progress, total, progress_mode: mode, client_event_id: crypto.randomUUID() }),
      });
      if (!res.ok) throw new Error('Failed to update progress');
      return res.json();
    },
    onSuccess: () => {
      setIsProgressSheetOpen(false);
      refetchCurrentlyItem();
      toast({ title: 'Progress updated' });
    },
  });

  // Delete list item mutation
  const deleteListItemMutation = useMutation({
    mutationFn: async (itemId: string) => {
      if (!session?.access_token) {
        throw new Error('Authentication required');
      }

      const response = await fetch("https://mahpgcogwpawvviapqza.supabase.co/functions/v1/delete-list-item", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ itemId }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to remove item: ${errorText}`);
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-lists-with-media'] });
      queryClient.invalidateQueries({ queryKey: ['lists-containing-media', params?.source, params?.id] });
      queryClient.invalidateQueries({ queryKey: ['user-lists'] });
      toast({
        title: "Removed from list",
        description: "Item has been removed from your list",
      });
    },
    onError: (error) => {
      toast({
        title: "Failed to remove",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleRemoveFromList = (itemId: string, listTitle: string) => {
    if (confirm(`Remove from "${listTitle}"?`)) {
      deleteListItemMutation.mutate(itemId);
    }
  };

  // Delete review mutation
  const deleteReviewMutation = useMutation({
    mutationFn: async (postId: string) => {
      if (!user?.id) throw new Error('Not authenticated');
      
      // Delete using Supabase client directly
      const { error } = await supabase
        .from('social_posts')
        .delete()
        .eq('id', postId)
        .eq('user_id', user.id); // Ensure user can only delete their own posts

      if (error) {
        console.error('Delete error:', error);
        throw new Error('Failed to delete review');
      }

      return { success: true };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['social-feed'] });
      queryClient.invalidateQueries({ queryKey: ['media-reviews'] });
      queryClient.invalidateQueries({ queryKey: ['media-social-activity', canonicalMediaId, params?.source, params?.id] });
      queryClient.invalidateQueries({ queryKey: ['user-media-rating', params?.source, params?.id] });
      toast({
        title: "Review deleted",
        description: "Your review has been removed",
      });
    },
  });

  const handleDeleteReview = async (postId: string) => {
    if (confirm('Are you sure you want to delete this review?')) {
      await deleteReviewMutation.mutateAsync(postId);
    }
  };


  // Mutation for adding current media to lists
  // What the save card needs to know about this title.
  const savedCardMedia = () => ({
    ...mediaItem, type: mediaItem?.type || params?.type,
    external_id: params?.id, external_source: params?.source, image: resolvedImageUrl || "",
  });

  const addMediaToListMutation = useMutation({
    mutationFn: async ({ listType, skipSocialPost }: { listType: string; skipSocialPost?: boolean; rating?: number }) => {
      if (!session?.access_token || !mediaItem) {
        throw new Error("Authentication required");
      }

      const response = await fetch("https://mahpgcogwpawvviapqza.supabase.co/functions/v1/track-media", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          media: {
            title: mediaItem.title,
            mediaType: mediaItem.type || params?.type,
            creator: mediaItem.creator,
            imageUrl: resolvedImageUrl,
            externalId: params?.id,
            externalSource: params?.source,
            canonical_media_id: canonicalMediaId,
            description: mediaItem.description || null
          },
          rating: null,
          review: null,
          listType,
          skip_social_post: skipSocialPost ?? false
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to add media to list');
      }

      return response.json();
    },
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: ['user-lists-with-media'], exact: true });
      queryClient.invalidateQueries({ queryKey: ['lists-containing-media'] });
      showMediaAdded({ title: mediaItem?.title, listName: variables.listType, media: savedCardMedia(), rating: variables.rating });
      setTimeout(() => queryClient.refetchQueries({ queryKey: ['social-feed'] }), 800);
    },
    onError: (error) => {
      toast({
        title: "Failed to add to list",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleComposePost = async ({ title, body, tag }: { title: string; body: string; tag: string }): Promise<boolean> => {
    if (!session?.access_token || !mediaItem || composePostingRef.current) return false;
    const text = [title, body].map((s) => s.trim()).filter(Boolean).join("\n\n");
    composePostingRef.current = true;
    setIsComposePosting(true);
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) throw new Error('Not authenticated');

      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co';

      if (tag === 'predict') {
        const filledOptions = composePredictionOptions.filter(opt => opt.trim());
        const question = title.trim() || body.trim();
        if (!question || filledOptions.length < 2) {
          toast({ title: "Add a question and at least 2 options", variant: "destructive" });
          setIsComposePosting(false);
          return false;
        }
        const predResponse = await fetch(`${supabaseUrl}/functions/v1/create-prediction`, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            question,
            options: filledOptions,
            type: "predict",
            media_external_id: params?.id || null,
            media_external_source: params?.source || null,
            canonical_media_id: canonicalMediaId,
            media_title: mediaItem?.title || null,
            media_type: (mediaItem?.type || params?.type || null),
          }),
        });
        if (!predResponse.ok) throw new Error("Failed to create prediction");
      } else {
        const rating = tag === 'rate' && composeRating > 0 ? composeRating : null;
        if (!text && !rating) {
          setIsComposePosting(false);
          return false;
        }
        const artworkMedia = await prepareBookArtwork({
          ...mediaItem, type: mediaItem.type || params?.type,
          external_source: params?.source, external_id: params?.id, image: resolvedImageUrl || "",
        }, { supabaseUrl: SUPABASE_URL, accessToken: session.access_token });
        const { error: postError } = await supabase.from('social_posts').insert({
          user_id: authUser.id,
          content: text || null,
          post_type: rating ? 'rate-review' : (tag && tag !== 'rate' ? tag : 'thought'),
          rating,
          contains_spoilers: composeContainsSpoilers,
          visibility: 'public',
          media_title: mediaItem.title,
          media_type: (mediaItem.type || params?.type || 'movie').toLowerCase(),
          media_external_id: params?.id,
          media_external_source: params?.source || 'tmdb',
          canonical_media_id: canonicalMediaId,
          image_url: artworkMedia.image || '',
          fire_votes: 0,
          ice_votes: 0,
        });
        if (postError) throw postError;
        if (rating) {
          const { error: ratingErr } = await supabase.from('media_ratings').upsert({
            user_id: authUser.id,
            media_external_id: params?.id,
            media_external_source: params?.source || 'tmdb',
            canonical_media_id: canonicalMediaId,
            media_title: mediaItem.title,
            media_type: (mediaItem.type || params?.type || 'movie').toLowerCase(),
            rating,
          }, { onConflict: 'user_id,media_external_id,media_external_source' });
          if (ratingErr) console.error('Failed to save rating:', ratingErr);
        }
      }

      const postedRating = tag === 'rate' && composeRating > 0 ? composeRating : undefined;
      if (composeSelectedList) {
        // The list save shows the card, so there is only ever one.
        addMediaToListMutation.mutate({ 
          rating: postedRating,
          listType: composeSelectedList.name,
          skipSocialPost: true  // compose handler already created its own social post above
        });
      }

      setComposeRating(0);
      setComposeContainsSpoilers(false);
      setComposeHoverRating(0);
      setComposeSelectedList(null);
      setComposePredictionOptions(["", ""]);
      queryClient.invalidateQueries({ queryKey: ['social-feed'] });
      queryClient.invalidateQueries({ queryKey: ['media-reviews'] });
      queryClient.invalidateQueries({ queryKey: ['media-social-activity', canonicalMediaId, params?.source, params?.id] });
      queryClient.invalidateQueries({ queryKey: ['user-media-rating', params?.source, params?.id] });
      queryClient.invalidateQueries({ queryKey: ['user-lists-with-media'] });
      if (!composeSelectedList) {
        showMediaAdded({ title: mediaItem?.title, listName: "Posted", media: savedCardMedia(), rating: postedRating });
      }
      setIsComposePosting(false);
      setComposerOpen(false);
      setCommentPrompt("");
      return true;
    } catch (error) {
      console.error('Compose post error:', error);
      toast({ title: "Couldn't post", description: "Please try again.", variant: "destructive" });
      setIsComposePosting(false);
      return false;
    } finally {
      composePostingRef.current = false;
      setIsComposePosting(false);
    }
  };

  const handleAddMediaToList = (listType: string) => {
    addMediaToListMutation.mutate({ listType });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#fbf8f5] pb-20">
        <Navigation onTrackConsumption={handleTrackConsumption} />
        <div className="max-w-6xl mx-auto px-4 py-8">
          <div className="text-center">Loading...</div>
        </div>
      </div>
    );
  }

  if (!mediaItem) {
    return (
      <div className="min-h-screen bg-[#fbf8f5] pb-20">
        <Navigation onTrackConsumption={handleTrackConsumption} />
        <div className="max-w-6xl mx-auto px-4 py-8">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              // Use wouter navigation for reliable routing - fallback to activity feed
              setLocation('/');
            }}
            className="mb-4 text-gray-600 hover:text-gray-900 hover:bg-gray-100"
            data-testid="button-back"
          >
            <ArrowLeft size={24} className="text-gray-600" />
          </Button>

          <div className="max-w-md mx-auto mt-16">
            <div className="bg-white rounded-2xl p-8 shadow-sm text-center">
              <div className="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <ExternalLink className="text-purple-600" size={32} />
              </div>
              <h2 className="text-2xl font-bold text-gray-800 mb-2">
                Media Not Available
              </h2>
              <p className="text-gray-600 mb-6">
                We couldn't find detailed information for this item. It might be unavailable or not yet in our database.
              </p>
              <div className="space-y-3">
                <Button
                  onClick={() => setLocation('/track')}
                  className="w-full bg-purple-600 hover:bg-purple-700 text-white"
                  data-testid="button-browse-media"
                >
                  Browse Your Media
                </Button>
                <Button
                  onClick={() => setLocation('/')}
                  variant="outline"
                  className="w-full border-gray-300 text-gray-700 hover:bg-gray-100"
                  data-testid="button-go-back"
                >
                  Go to Feed
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Use fetched data or fallback to mock data structure
  const resolvedImageUrl = (() => {
    const src = params?.source || mediaItem?.external_source;
    const eid = params?.id || mediaItem?.external_id;
    const apiArtwork = mediaItem?.artwork || mediaItem?.image_url || mediaItem?.poster_url || '';
    const isGoogleBooksUrl = (url: string) => /books\.google\.com/i.test(url);
    const savedPostArtwork = (socialActivity as any[])
      .map((p: any) => (typeof p?.image_url === 'string' ? p.image_url.trim() : ''))
      .find((url: string) => /^https?:\/\//i.test(url) && !isGoogleBooksUrl(url))
      || (socialActivity as any[])
        .map((p: any) => (typeof p?.image_url === 'string' ? p.image_url.trim() : ''))
        .find((url: string) => /^https?:\/\//i.test(url))
      || '';
    // Keep the media detail page aligned with Chatter & share links when we already
    // have a non-Google-Books cover saved on a post (e.g. NYT Bestsellers final cover)
    // and the live lookup returned a Google Books image (which can be a pre-release placeholder).
    if (
      savedPostArtwork
      && isBookArtworkType(params?.type || mediaItem?.type)
      && !isGoogleBooksUrl(savedPostArtwork)
      && (!apiArtwork || isGoogleBooksUrl(apiArtwork))
    ) {
      return savedPostArtwork;
    }
    if (apiArtwork) return apiArtwork;
    if (savedPostArtwork) return savedPostArtwork;
    // A verified empty result must not fall through to a rejected/constructed image.
    if (mediaItem?.artwork_resolution_version === 1) return '';
    // Google volume IDs alone never prove that cover artwork exists.
    if (src === 'googlebooks' || src === 'google_books') return '';
    return '';
  })();

  const mediaData = mediaItem || {
    id: "spotify_0Yzd0g8NYmn27k2HFNplv7",
    title: "SmartLess",
    creator: "Jason Bateman, Sean Hayes, Will Arnett",
    type: "Podcast",
    provider: "Spotify",
    artwork: "https://images.unsplash.com/photo-1478737270239-2f02b77fc618?w=400&h=400&fit=crop",
    description: "Jason Bateman, Sean Hayes, and Will Arnett invite their favorite people for uninformed conversations.",
    rating: 4.8,
    totalEpisodes: 245,
    subscribers: "2.1M",
    category: "Comedy",
    language: "English",
    releaseDate: "2020-07-20",
    lastEpisode: "2024-01-15",
    averageLength: "45 min"
  };

  const detailMediaType = String(params?.type || mediaItem?.media_type || mediaItem?.type || '').toLowerCase();
  const DetailTypeIcon = DETAIL_TYPE_ICONS[detailMediaType] || List;
  const isPodcastArtwork = detailMediaType.includes('podcast');

  // Find user's own rating
  const userReview = reviews.find((review: any) => review.user_id === user?.id);

  // Reusable take card (used by both Trending Takes and Join the Conversation).
  // Room-style helpers for the threaded conversation look
  const takeTimeAgo = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'now';
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d`;
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  // sectionKey scopes which card is expanded so the same post shown in two
  // sections doesn't expand in both at once.
  const renderTakeCard = (post: any, sectionKey: string) => {
    const cardId = `${sectionKey}:${post.id}`;
    const rawName = post.users?.display_name || post.users?.user_name || '';
    const fullName = rawName.includes('+') ? (rawName.split('+').pop() || rawName) : (rawName || 'Someone');
    // Display as "First L." so it reads as the commenter, not the media's creator
    const name = (() => {
      const parts = fullName.trim().split(/\s+/);
      return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : (parts[0] || 'Someone');
    })();
    const initial = (name[0] || '?').toUpperCase();
    const isExpanded = expandedTake === cardId;
    const isLiked = likedPosts.has(post.id);
    const isDisagreed = disagreedTakes.has(post.id);
    const hasText = !!(post.content && post.content.trim());
    const ratingVal = Number(post.rating) || 0;
    const fullTreeIsCurrent = Array.isArray(expandedComments[post.id]) &&
      !loadingComments.has(post.id) && !failedComments.has(post.id);
    const displayReplyTree = fullTreeIsCurrent ? expandedComments[post.id] : (previewComments[post.id] || []);
    const commentCount = fullTreeIsCurrent || previewComments[post.id]
      ? displayReplyTree.length + nestedReplyCount(displayReplyTree)
      : Number(post.comments_count) || 0;
    const rootComments = expandedComments[post.id] || [];
    const takePreviews = previewReplies(displayReplyTree, 2);
    const previewTotal = displayReplyTree.length + nestedReplyCount(displayReplyTree);
    const previewRemainder = Math.max(0, previewTotal - takePreviews.length);
    const rootVisibleLimit = expandedReplyCounts[`root:${post.id}`] ?? 20;
    // "Just a rating" rows: synthetic media_ratings rows, or posts whose only
    // content is the auto "Added X to <list>" text. Render them as one compact
    // line (name + star left, agree/disagree right) instead of a full card.
    const isAutoListText = hasText && /^added .+ to .+/i.test(post.content.trim());
    const isCompactRating = ratingVal > 0 && (post._ratingOnly || !hasText || isAutoListText);
    const avatarUrl = post.users?.avatar || post.users?.profile_image || "";
    const toggleExpand = () => {
      if (post._ratingOnly) return;
      const next = isExpanded ? null : cardId;
      setExpandedTake(next);
      setReplyContent('');
      if (next) { setReplyingTo(post.id); fetchComments(post.id); }
      else { setReplyingTo(null); }
    };
    if (isCompactRating) {
      return (
        <div key={cardId} className={`scroll-mt-24 py-3 ${isThreadPilot || isUniversalPilot ? "border-b border-[#e9e3e9]" : ""}`} data-testid={`take-card-${post.id}`} data-thread-pilot={isThreadPilot ? "true" : undefined} data-universal-conversation-pilot={isUniversalPilot ? "true" : undefined}>
          {isUniversalPilot ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 text-xs flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#eee7f5] font-semibold text-[#7950a8] ring-1 ring-[#e7dfed]">
                {avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : initial}
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-[14px] font-bold text-[#1f1c2c] truncate">{name}</span>
                {post.created_at && <span className="text-[12px] text-[#8a8292] shrink-0">{takeTimeAgo(post.created_at)}</span>}
                <span className="inline-flex items-center gap-[2px] shrink-0" aria-label={`Rated ${ratingVal} out of 5`}>
                  {[1, 2, 3, 4, 5].map((n) => {
                    const fillPercent = Math.max(0, Math.min(100, (ratingVal - n + 1) * 100));
                    return (
                      <span key={n} className="relative inline-flex h-[14px] w-[14px]">
                        <Star size={14} className="absolute inset-0 text-[#d8d6dd]" strokeWidth={1.8} />
                        {fillPercent > 0 && (
                          <span className="absolute inset-0 overflow-hidden" style={{ width: `${fillPercent}%` }}>
                            <Star size={14} className="max-w-none fill-[#eebc38] text-[#eebc38]" strokeWidth={1.8} />
                          </span>
                        )}
                      </span>
                    );
                  })}
                </span>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-0.5 mb-1">
                {[1, 2, 3, 4, 5].map((n) => {
                  if (!isThreadPilot) return <RatingStar key={n} value={ratingVal} star={n} size={16} />;
                  const fillPercent = Math.max(0, Math.min(100, (ratingVal - n + 1) * 100));
                  return <span key={n} className="relative inline-flex" style={{ width: 16, height: 16 }}>
                    <Star size={16} className="absolute inset-0 text-slate-200" />
                    {fillPercent > 0 && <span className="absolute inset-0 overflow-hidden" style={{ width: `${fillPercent}%` }}><Star size={16} className="max-w-none fill-amber-400 text-amber-400" /></span>}
                  </span>;
                })}
              </div>
              <div className={`${isThreadPilot ? "flex flex-wrap" : "flex"} items-center gap-2 min-w-0`}>
                <span className="text-[12px] text-gray-500 truncate">{name}</span>
                {post.created_at && <span className="text-gray-400 text-[12px] shrink-0">· {takeTimeAgo(post.created_at)}</span>}
                {!post._ratingOnly && (
                  <div className="ml-auto flex items-center shrink-0">
                    <button
                      onClick={() => handleAgree(post.id)}
                      className="flex items-center gap-1.5 pl-3 pr-2 py-1.5 active:scale-95 transition-transform"
                      aria-label="Like"
                      data-testid={`take-agree-${post.id}`}
                    >
                      <ThumbsUp size={15} className={isLiked ? 'text-gray-900 fill-gray-900' : 'text-gray-600'} strokeWidth={1.75} />
                      {(Number(post.likes_count) || 0) > 0 && (
                        <span className="text-[12px] font-medium text-gray-600">{Number(post.likes_count)}</span>
                      )}
                    </button>
                    <div className="w-px h-4 bg-gray-300" />
                    <button
                      onClick={() => handleDisagree(post.id)}
                      className="flex items-center pl-2.5 pr-3 py-1.5 active:scale-95 transition-transform"
                      aria-label="Dislike"
                      data-testid={`take-disagree-${post.id}`}
                    >
                      <ThumbsDown size={15} className={`translate-y-[1px] ${isDisagreed ? 'text-gray-900 fill-gray-900' : 'text-gray-600'}`} strokeWidth={1.75} />
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      );
    }
    // YouTube-style: byline on top, take as body, actions row underneath.
    return (
      <article key={cardId} className={`scroll-mt-24 py-4 ${isThreadPilot || isUniversalPilot ? "border-b border-[#efeaf2] last:border-b-0 py-4" : ""}`} data-testid={`take-card-${post.id}`} data-thread-pilot={isThreadPilot ? "true" : undefined} data-universal-conversation-pilot={isUniversalPilot ? "true" : undefined}>
        <div className="flex items-center gap-2 min-w-0">
          <div className={`${isThreadPilot ? "h-10 w-10 text-sm" : isUniversalPilot ? "h-9 w-9 text-xs bg-[#eee7f5] text-[#7950a8] ring-[#e7dfed]" : "h-8 w-8 text-xs"} flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-100 font-semibold text-violet-700 ring-1 ring-violet-100`}>
            {avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : initial}
          </div>
          <span className={`${isThreadPilot ? "text-[15px]" : isUniversalPilot ? "text-[14px] font-bold text-[#1f1c2c]" : "text-[13px] font-semibold text-gray-800"} truncate`}>{name}</span>
          {post.created_at && <span className={`${isThreadPilot ? "text-[13px]" : "text-[12px]"} text-gray-400 shrink-0`}>{takeTimeAgo(post.created_at)}</span>}
          {ratingVal > 0 && (
            <span className="flex items-center gap-0.5 shrink-0" aria-label={`Rated ${ratingVal} out of 5`}>
              {[1, 2, 3, 4, 5].map((n) => {
                if (!isThreadPilot && !isUniversalPilot) return <RatingStar key={n} value={ratingVal} star={n} size={14} />;
                const fillPercent = Math.max(0, Math.min(100, (ratingVal - n + 1) * 100));
                const starSize = isUniversalPilot ? 14 : 15;
                return <span key={n} className="relative inline-flex" style={{ width: starSize, height: starSize }}>
                  <Star size={starSize} className="absolute inset-0 text-[#d8d6dd]" strokeWidth={1.8} />
                  {fillPercent > 0 && <span className="absolute inset-0 overflow-hidden" style={{ width: `${fillPercent}%` }}><Star size={starSize} className="max-w-none fill-[#eebc38] text-[#eebc38]" strokeWidth={1.8} /></span>}
                </span>;
              })}
              {isThreadPilot && <span className="ml-1 text-[12px] font-semibold text-amber-700">{formatRating(ratingVal)}</span>}
              {!isThreadPilot && !isUniversalPilot && ratingVal % 1 !== 0 && <span className="ml-1 text-[11px] font-medium text-amber-700">{formatRating(ratingVal)}</span>}
            </span>
          )}
          {(() => {
            const tag = dbTagToDisplay(post.post_type);
            if (!tag) return null;
            return (
              <span
                className="px-1.5 py-0.5 text-[9px] font-bold tracking-wide uppercase rounded-sm shrink-0"
                style={{ backgroundColor: tag.bg, color: tag.fg }}
                data-testid={`take-tag-${post.id}`}
              >
                {tag.label}
              </span>
            );
          })()}
          {!post._ratingOnly && isUniversalPilot && (
            <div className="ml-auto flex shrink-0 items-center">
              <ReportButton contentType="post" contentId={String(post.id)} trigger="dots" />
            </div>
          )}
        </div>
        {(() => {
          const isSpoilerHidden = Boolean(
            post.contains_spoilers &&
            hasText &&
            !(typeof revealedSpoilerTakes !== "undefined" && revealedSpoilerTakes.has(String(post.id)))
          );
          if (isSpoilerHidden) {
            return (
              <div className={`relative overflow-hidden rounded-xl ${isThreadPilot ? "mt-3" : isUniversalPilot ? "mt-2" : "mt-1"}`}>
                <p className={`${isThreadPilot ? "text-[17px]" : "text-[15px]"} leading-relaxed text-gray-700 blur-[5px] select-none pointer-events-none line-clamp-3`} aria-hidden="true">
                  {post.content}
                </p>
                <button
                  type="button"
                  onClick={() => setRevealedSpoilerTakes((prev) => new Set(prev).add(String(post.id)))}
                  data-testid={`reveal-spoiler-${post.id}`}
                  className="absolute inset-0 flex items-center justify-center bg-white/45 backdrop-blur-[1px] transition-colors hover:bg-white/30"
                >
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50/95 px-3 py-1 text-[12px] font-semibold text-amber-900 shadow-sm">
                    <EyeOff size={13} aria-hidden="true" />
                    Spoiler · Tap to reveal
                  </span>
                </button>
              </div>
            );
          }
          return (
            <button onClick={toggleExpand} className={`block w-full text-left ${isThreadPilot ? "mt-3" : isUniversalPilot ? "mt-2" : "mt-1"}`} data-testid={`take-toggle-${post.id}`}>
              {(() => {
                const split = hasText ? splitTakeOpeningSentence(post.content) : null;
                const shortTake = hasText && !split && isShortSingleSentenceTake(post.content);
                return (
                  <p className={`${isThreadPilot ? "text-[17px]" : "text-[15px]"} leading-relaxed ${hasText ? (isUniversalPilot ? 'text-[#1f1c2c]' : 'text-gray-900') : 'text-gray-400 italic'} ${isExpanded ? '' : 'line-clamp-4'}`} data-testid={`take-content-${post.id}`}>
                    {isThreadPilot || isUniversalPilot ? (hasText ? post.content : 'Rated it — no take yet') : split ? <><span className="font-semibold text-gray-800">{split.opening}</span><span className="font-normal text-gray-600">{split.remainder}</span></> : shortTake ? <span className="font-semibold text-gray-800">{post.content}</span> : (hasText ? post.content : 'Rated it — no take yet')}
                  </p>
                );
              })()}
            </button>
          );
        })()}

        {/* Universal conversation pilot actions row — matches Chatter feed actions before vertical reply thread. */}
        {!post._ratingOnly && isUniversalPilot && (
          <div className="mt-2.5 flex items-center gap-4 text-[#89909D]">
            <button
              onClick={() => handleAgree(post.id)}
              className="inline-flex items-center gap-1.5 py-1 text-[13px] active:scale-95 transition-transform hover:text-rose-500"
              aria-label="Like"
              data-testid={`take-agree-${post.id}`}
            >
              <Heart size={16} className={isLiked ? 'fill-rose-500 text-rose-500' : 'text-[#89909D]'} strokeWidth={1.75} />
              {(Number(post.likes_count) || 0) > 0 && (
                <span className="font-medium tabular-nums">{Number(post.likes_count)}</span>
              )}
            </button>
            <button
              onClick={toggleExpand}
              className="inline-flex items-center gap-1.5 py-1 text-[13px] hover:text-[#7950a8]"
              data-testid={`take-reply-${post.id}`}
              data-guest-allowed
            >
              <MessageCircle size={16} strokeWidth={1.75} />
              {commentCount > 0 && <span className="font-medium tabular-nums">{commentCount}</span>}
            </button>
            <button
              onClick={handleShare}
              className="ml-auto inline-flex items-center py-1 text-[13px] hover:text-[#7950a8]"
              aria-label="Share"
              data-testid={`take-share-${post.id}`}
              data-guest-allowed
            >
              <Forward size={17} strokeWidth={1.75} />
            </button>
          </div>
        )}

        {/* Pilot conversation actions precede the reply preview, as in the reference. */}
        {!post._ratingOnly && isThreadPilot && (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
              <div className="flex items-center">
                <button onClick={() => handleAgree(post.id)} className="inline-flex items-center gap-1.5 py-2 pr-2 text-[14px] active:scale-95 transition-transform" aria-label="Like" data-testid={`take-agree-${post.id}`}>
                  <ThumbsUp size={18} className={isLiked ? 'text-violet-700 fill-violet-100' : 'text-slate-600'} strokeWidth={1.8} />
                  {(Number(post.likes_count) || 0) > 0 && <span className="font-medium">{Number(post.likes_count)}</span>}
                </button>
                <div className="mx-1 h-5 w-px bg-slate-300" />
                <button onClick={() => handleDisagree(post.id)} className="inline-flex items-center py-2 pl-1 text-[14px] active:scale-95 transition-transform" aria-label="Dislike" data-testid={`take-disagree-${post.id}`}>
                  <ThumbsDown size={18} className={isDisagreed ? 'text-violet-700 fill-violet-100' : 'text-slate-600'} strokeWidth={1.8} />
                </button>
              </div>
              <button onClick={() => { if (!isExpanded) toggleExpand(); else setReplyingTo(post.id); }} className="inline-flex items-center gap-1.5 py-2 text-[14px] font-medium hover:text-violet-700" data-testid={`take-reply-${post.id}`}>
                <MessageCircle size={18} strokeWidth={1.8} /> Reply
              </button>
              <button onClick={handleShare} className="inline-flex items-center gap-1.5 py-2 text-[14px] font-medium hover:text-violet-700" data-testid={`take-share-${post.id}`}>
                <Share size={18} strokeWidth={1.8} /> Share
              </button>
              <ReportButton contentType="post" contentId={String(post.id)} className="ml-auto inline-flex min-h-9 items-center justify-center text-slate-500 hover:text-red-500 [&_svg]:h-4 [&_svg]:w-4" />
            </div>
            {commentCount > 0 && <button type="button" data-guest-allowed onClick={toggleExpand} className="mt-1 inline-flex items-center gap-2 rounded-full bg-violet-100 px-4 py-2 text-[14px] font-semibold text-violet-800 transition-colors hover:bg-violet-200" data-testid={`take-thread-toggle-${post.id}`}>
              <ChevronDown size={18} className={`transition-transform ${isExpanded ? "rotate-180" : ""}`} />
              {commentCount} {commentCount === 1 ? "reply" : "replies"}
            </button>}
          </>
        )}

        {!post._ratingOnly && !isExpanded && takePreviews.length > 0 && (
          <div className="mt-2 ml-2 space-y-2 border-l border-violet-200 pl-3" data-testid={`take-previews-${post.id}`}>
            {takePreviews.map((comment: any) => (
              <div key={comment.id} className="relative before:absolute before:-left-3 before:top-3 before:h-px before:w-3 before:bg-violet-200" data-testid={`take-preview-${comment.id}`}>
                {renderComment(comment, post.id, 0, true)}
              </div>
            ))}
            {previewRemainder > 0 && (
              <button type="button" data-guest-allowed onClick={toggleExpand} className={isThreadPilot ? "inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1.5 text-[12px] font-semibold text-violet-800 hover:bg-violet-200" : "text-[11px] font-semibold text-violet-700 hover:text-violet-900"} data-testid={`preview-more-${post.id}`}>
                {isThreadPilot && <ChevronDown size={15} />}
                View {previewRemainder} more {previewRemainder === 1 ? "reply" : "replies"}
              </button>
            )}
          </div>
        )}
        {!post._ratingOnly && !isExpanded && loadingPreviews.has(post.id) && !previewComments[post.id] && (
          <div className="mt-2 ml-2 space-y-2 border-l border-violet-200 pl-3" role="status" aria-label="Loading reply previews">
            <div className="h-3 w-2/5 animate-pulse rounded bg-violet-100" />
            <div className="h-3 w-3/5 animate-pulse rounded bg-violet-100/70" />
          </div>
        )}
        {!post._ratingOnly && !isExpanded && failedPreviews.has(post.id) && (
          <div className="mt-2 ml-2 border-l border-violet-200 pl-3 text-[11px] text-slate-500" role="alert">
            Reply previews couldn’t load.
            <button type="button" data-guest-allowed onClick={() => fetchPreviewComments(post.id, true)} className="ml-2 font-semibold text-violet-700 underline" data-testid={`preview-retry-${post.id}`}>Try again</button>
          </div>
        )}

        {/* Actions row — YouTube-style, left aligned */}
        {!post._ratingOnly && !isThreadPilot && !isUniversalPilot && (
          <div className="flex items-center gap-5 mt-2 text-gray-500">
            <div className="flex items-center">
              <button
                onClick={() => handleAgree(post.id)}
                className="flex items-center gap-1.5 pr-2 py-1.5 active:scale-95 transition-transform"
                aria-label="Like"
                data-testid={`take-agree-${post.id}`}
              >
                <ThumbsUp size={15} className={isLiked ? 'text-gray-900 fill-gray-900' : 'text-gray-600'} strokeWidth={1.75} />
                {(Number(post.likes_count) || 0) > 0 && (
                  <span className="text-[12px] font-medium text-gray-600">{Number(post.likes_count)}</span>
                )}
              </button>
              <div className="w-px h-4 bg-gray-300" />
              <button
                onClick={() => handleDisagree(post.id)}
                className="flex items-center pl-2.5 py-1.5 active:scale-95 transition-transform"
                aria-label="Dislike"
                data-testid={`take-disagree-${post.id}`}
              >
                <ThumbsDown size={15} className={`translate-y-[1px] ${isDisagreed ? 'text-gray-900 fill-gray-900' : 'text-gray-600'}`} strokeWidth={1.75} />
              </button>
            </div>
            <button
              onClick={toggleExpand}
              className="text-[12px] font-semibold active:text-purple-600"
              data-testid={`take-reply-${post.id}`}
              data-guest-allowed
            >
              Reply{commentCount > 0 ? ` · ${commentCount}` : ''}
            </button>
            <button
              onClick={handleShare}
              className="text-[12px] font-semibold active:text-purple-600"
              data-testid={`take-share-${post.id}`}
              data-guest-allowed
            >
              Share
            </button>
            <ReportButton contentType="post" contentId={String(post.id)} className="ml-auto text-gray-300 hover:text-red-500 [&_svg]:w-3.5 [&_svg]:h-3.5" />
          </div>
        )}

        <div className="min-w-0">
          {/* Expanded thread — comments + reply input */}
          {!post._ratingOnly && isExpanded && (
            <div className="mt-1.5">
              {loadingComments.has(post.id) && (
                <div className="mb-3 ml-3 space-y-2" role="status" aria-label="Loading replies">
                  <div className="h-3 w-2/5 animate-pulse rounded bg-violet-100" />
                  <div className="h-3 w-3/5 animate-pulse rounded bg-violet-100/70" />
                </div>
              )}
              {failedComments.has(post.id) && !loadingComments.has(post.id) && (
                <div className="mb-3 rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs text-rose-800" role="alert">
                  Couldn’t load this thread.
                  <button type="button" data-guest-allowed onClick={() => fetchComments(post.id, true)} className="ml-2 font-semibold underline">Try again</button>
                </div>
              )}
              {rootComments.length > 0 && (
                <div className="mb-3 ml-2 space-y-4 border-l border-violet-200 pl-3">
                  {visibleReplySlice(rootComments, rootVisibleLimit).map((comment: any) => renderComment(comment, post.id))}
                  {remainingReplyCount(rootComments, rootVisibleLimit) > 0 && (
                    <button
                      type="button"
                      data-guest-allowed
                      onClick={() => setExpandedReplyCounts((current) => ({
                        ...current,
                        [`root:${post.id}`]: rootVisibleLimit + 20,
                      }))}
                      className={isThreadPilot ? "inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1.5 text-[12px] font-semibold text-violet-800 hover:bg-violet-200" : "py-1 text-[11px] font-semibold text-violet-700 hover:text-violet-900"}
                      data-testid={`thread-more-root-${post.id}`}
                    >
                      {isThreadPilot && <ChevronDown size={15} />}
                      View more replies ({remainingReplyCount(rootComments, rootVisibleLimit)})
                    </button>
                  )}
                </div>
              )}
              {!loadingComments.has(post.id) && !failedComments.has(post.id) && expandedComments[post.id]?.length === 0 && (
                <p className="mb-3 pl-3 text-xs text-slate-400" role="status">No replies yet. Start the thread.</p>
              )}
              <div className="flex items-center gap-2">
                <div
                  className="flex-1 min-w-0"
                  onFocus={() => { setReplyingTo(post.id); fetchComments(post.id); }}
                >
                  <MentionInput
                    value={replyingTo === post.id ? replyContent : ''}
                    onChange={(v) => { setReplyingTo(post.id); setReplyContent(v); }}
                    session={session}
                    onSubmit={() => handleReply(post.id)}
                    placeholder="Write a reply…"
                    className="flex-1 h-auto bg-gray-50 border border-gray-200 rounded-full px-4 py-1.5 text-sm shadow-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-0"
                    testId={`take-input-${post.id}`}
                  />
                </div>
                {replyingTo === post.id && !!replyContent.trim() && (
                  <button
                    onClick={() => handleReply(post.id)}
                    disabled={replyMutation.isPending}
                    className="text-sm font-semibold text-purple-600 disabled:text-gray-300"
                    data-testid={`take-send-${post.id}`}
                  >
                    Post
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <GuestGate enabled={!session}>
    <div className="min-h-screen bg-[#fbf8f5] pb-20">
      <Navigation onTrackConsumption={handleTrackConsumption} />

      {/* Full-bleed purple hero */}
      <div className="bg-gradient-to-r from-[#0a0a0f] via-[#12121f] to-[#2d1f4e] text-white" data-testid="media-detail-hero">
        <div className="max-w-6xl mx-auto px-4 pt-3 pb-4">
          {/* Back button inline with content */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setLocation('/', { replace: true })}
            className="mb-3 -ml-2 text-gray-300 hover:text-white hover:bg-white/10 h-8"
            data-testid="button-back"
            data-guest-allowed
          >
            <ArrowLeft size={18} className="text-gray-300" />
            <span className="ml-1 text-sm">Back</span>
          </Button>

          {/* Side-by-side layout on all screen sizes */}
          <div className="flex min-w-0 gap-4">
            {/* Poster - smaller and fixed width */}
            <div className="relative flex-shrink-0 self-start">
              <div
                data-testid="media-detail-artwork"
                className={`w-32 md:w-40 ${isPodcastArtwork ? 'h-32 md:h-40' : 'h-48 md:h-60'} rounded-xl overflow-hidden shadow-lg ring-1 ring-white/10`}
              >
                <BookArtworkImage
                  src={resolvedImageUrl} 
                  alt={mediaItem.title}
                  coverAuthor={mediaItem.creator}
                  fallbackWhenMissing={isBookArtworkType(params?.type || mediaItem.media_type || mediaItem.type)}
                  className={`w-full h-full ${isPodcastArtwork ? 'object-contain' : 'object-cover'}`}
                />
              </div>
              {session && (
                <button
                  onClick={() => setIsListSheetOpen(true)}
                  className="absolute top-2 right-2 z-10 w-8 h-8 rounded-full bg-black/50 backdrop-blur-md hover:bg-black/70 text-white shadow-lg flex items-center justify-center ring-1 ring-white/40 transition-colors"
                  data-testid="button-quick-add"
                >
                  <Plus size={16} />
                </button>
              )}
              {session && (Number(userRating?.rating || userReview?.rating) >= 4.5 ? (
                <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 whitespace-nowrap rounded-full bg-[#6d4fc2] ring-1 ring-purple-400/30 shadow-lg px-2.5 py-1" data-testid="card-dna-match">
                  <Star className="w-3 h-3 text-purple-300 fill-purple-300" />
                  <span className="text-[11px] font-medium text-purple-200">You loved this</span>
                </span>
              ) : typeof dnaRecMatch?.score === 'number' ? (
                <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 whitespace-nowrap rounded-full bg-[#6d4fc2] ring-1 ring-purple-400/30 shadow-lg px-2.5 py-1" data-testid="card-dna-match">
                  <Dna className="w-3 h-3 text-purple-300" />
                  <span className="text-[11px] font-medium text-purple-200">{dnaRecMatch.score}% match</span>
                </span>
              ) : null)}
            </div>
            
            {/* Info column */}
            <div className="flex-1 min-w-0" data-testid="media-detail-info">
              <div className="flex items-start justify-between gap-2">
                <h1 className="min-w-0 flex-1 break-words text-lg md:text-2xl font-semibold text-white leading-tight mb-1">{mediaData.title}</h1>
                <button
                  onClick={handleShare}
                  className="flex-shrink-0 p-1.5 -mr-1 text-gray-400 hover:text-white hover:bg-white/10 rounded-full transition-colors"
                  data-testid="button-share"
                  aria-label="Share"
                  data-guest-allowed
                >
                  <Forward size={18} strokeWidth={1.75} />
                </button>
              </div>
              {(() => {
                const runtimeLabel = (() => {
                  const raw = String(mediaItem.averageLength || '').trim();
                  if (!raw) return null;
                  const hm = raw.match(/(\d+)\s*h(?:\s*(\d+)\s*m)?/i);
                  if (hm) return `${hm[1]}h${hm[2] ? ` ${hm[2]}m` : ''}`;
                  const minMatch = raw.match(/(\d+)/);
                  const m = minMatch ? parseInt(minMatch[1], 10) : NaN;
                  if (!m || isNaN(m)) return null;
                  return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m} min`;
                })();
                const metaParts: string[] = [mediaTypeLabel(detailMediaType)];
                if (mediaData.creator) metaParts.push(mediaData.creator);
                if (mediaItem.type === 'tv' && mediaItem.totalSeasons > 0) {
                  metaParts.push(`${mediaItem.totalSeasons} ${mediaItem.totalSeasons === 1 ? 'season' : 'seasons'}`);
                } else if ((mediaItem.type === 'tv' || mediaItem.type === 'Podcast') && mediaItem.totalEpisodes > 1) {
                  metaParts.push(`${mediaItem.totalEpisodes} eps`);
                } else if (runtimeLabel && mediaItem.type !== 'tv') {
                  metaParts.push(runtimeLabel);
                } else if (mediaItem.releaseDate) {
                  const yr = new Date(mediaItem.releaseDate).getFullYear();
                  if (!isNaN(yr)) metaParts.push(String(yr));
                }

                const communityScore = avgRating
                  ? { value: formatRating(Number(avgRating)), label: 'Community rating' }
                  : mediaItem.google_books_rating
                    ? { value: formatRating(Number(mediaItem.google_books_rating)), label: 'Community rating' }
                    : mediaItem.tmdb_score
                      ? { value: Number(mediaItem.tmdb_score).toFixed(1), label: 'IMDb rating' }
                      : null;

                return (
                  <>
                    <p
                      data-testid="media-type-badge"
                      className="text-sm text-gray-300/90 leading-snug mb-2.5 truncate"
                    >
                      {metaParts.join(' · ')}
                    </p>
                    {communityScore && (
                      <div className="mb-2.5 flex items-center gap-1.5 text-sm" data-testid="media-hero-community-rating">
                        <Star className="w-4 h-4 text-amber-400 fill-current shrink-0" />
                        <span className="font-semibold text-amber-300">{communityScore.value}</span>
                        <span className="text-gray-300/80">{communityScore.label}</span>
                      </div>
                    )}
                  </>
                );
              })()}

              {/* Available on — direct provider chips */}
              {mediaItem.platforms && mediaItem.platforms.length > 0 && (
                <div className="-ml-1.5 flex flex-wrap items-center gap-1.5" data-testid="media-providers">
                  {(() => {
                    const baseName = (n: string) => {
                      let v = (n || '').replace(/\s+(standard\s+)?with ads.*$/i, '').replace(/\s+(premium|basic|standard)$/i, '').trim();
                      if (/amazon\s+channel$/i.test(v)) return 'Amazon';
                      if (/apple\s*tv\s+channel$/i.test(v)) return 'Apple TV';
                      if (/roku(\s+premium)?\s+channel$/i.test(v)) return 'Roku';
                      return v;
                    };
                    const seen = new Set<string>();
                    const sorted = [...(mediaItem.platforms as any[])].sort((a: any, b: any) => (a.name || '').length - (b.name || '').length);
                    const unique = sorted.filter((pf: any) => {
                      const b = baseName(pf.name).toLowerCase();
                      if (!b || seen.has(b)) return false;
                      seen.add(b);
                      return true;
                    });
                    if (unique.length === 0) return null;
                    const MAX_VISIBLE = 1;
                    const visible = showAllPlatforms ? unique : unique.slice(0, MAX_VISIBLE);
                    const hiddenCount = unique.length - MAX_VISIBLE;
                    return (
                      <>
                        {visible.map((platform: any, index: number) => {
                          const label = baseName(platform.name);
                          const providerKey = label.toLowerCase();
                          const fallbackMark = providerKey.includes('google books') ? (
                            <BookOpen className="w-3 h-3 text-blue-600" strokeWidth={2.5} />
                          ) : providerKey.includes('amazon') ? (
                            <span className="text-[12px] font-bold leading-none text-[#ff9900]">a</span>
                          ) : (
                            <span className="text-[9px] font-bold leading-none text-gray-700">{label.charAt(0).toUpperCase()}</span>
                          );
                          const inner = (
                            <>
                              <span className="relative flex w-4 h-4 shrink-0 items-center justify-center overflow-hidden rounded-[3px] bg-white">
                                {fallbackMark}
                                {platform.logo && (
                                  <img
                                    src={platform.logo}
                                    alt=""
                                    className="absolute inset-0 w-full h-full bg-white object-contain"
                                    onError={(event) => { event.currentTarget.style.display = 'none'; }}
                                  />
                                )}
                              </span>
                              <span className="text-sm text-white">{label}</span>
                            </>
                          );
                          return platform.url ? (
                            <a key={index} href={platform.url} target="_blank" rel="noopener noreferrer" data-guest-allowed className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-md hover:bg-white/10 transition-colors">
                              {inner}
                            </a>
                          ) : (
                            <div key={index} className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-md">
                              {inner}
                            </div>
                          );
                        })}
                        {hiddenCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowAllPlatforms(v => !v)}
                            data-guest-allowed
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-sm text-violet-300 hover:bg-white/10 transition-colors"
                          >
                            <span>{showAllPlatforms ? 'less' : `+${hiddenCount} more`}</span>
                            <ChevronDown size={13} className={`transition-transform ${showAllPlatforms ? 'rotate-180' : ''}`} />
                          </button>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}

              {session && (() => {
                const ownHeroRating = Number(userRating?.rating || userReview?.rating) || 0;
                const openRatingComposer = () => {
                  setMediaTab("takes");
                  setComposeRating(ownHeroRating);
                  setComposerOpen(true);
                  setTimeout(() => composeSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
                };
                return (
                  <div
                    className="mt-3 flex flex-wrap items-center gap-2"
                    data-testid="media-hero-actions"
                  >
                    <button
                      type="button"
                      onClick={() => setIsListSheetOpen(true)}
                      className="inline-flex h-8 items-center justify-center gap-1 rounded-full border border-violet-300/25 bg-violet-400/20 px-2.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-violet-400/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#171323]"
                      data-testid="button-hero-add-to-list"
                    >
                      {onListStatus ? (
                        <>
                          <Check size={13} className="shrink-0 text-violet-100" />
                          <span>{onListStatus}</span>
                          <ChevronDown size={12} className="shrink-0 text-violet-200/80" />
                        </>
                      ) : (
                        <>
                          <Plus size={13} className="shrink-0" />
                          <span>Add to list</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={openRatingComposer}
                      className="inline-flex h-8 items-center justify-center gap-1 rounded-full border border-white/20 bg-white/[0.04] px-2.5 text-xs font-medium text-violet-100 whitespace-nowrap transition-colors hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#171323]"
                      data-testid="button-hero-rate"
                    >
                      {ownHeroRating > 0 ? (
                        <>
                          <Star size={12} className="shrink-0 text-amber-400 fill-current" />
                          <span data-testid="media-hero-user-rating">
                            You: <span className="font-semibold text-white">{formatRating(ownHeroRating)}</span>
                          </span>
                        </>
                      ) : (
                        <>
                          <Star size={12} className="shrink-0 text-violet-200/80" />
                          <span>Rate</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Description — starts open, clamped, with Read more */}
          {mediaItem.description && (
            <div className="mt-5 mb-1" data-testid="media-detail-description">
              <p className={`text-sm text-gray-300 leading-relaxed ${showAbout ? '' : 'line-clamp-1'}`}>
                {mediaItem.genres?.length > 0 && (
                  <span className="italic text-gray-400" data-testid="text-genres">{mediaItem.genres.slice(0, 2).join(', ')} — </span>
                )}
                {mediaItem.description}
              </p>
              <button
                onClick={() => setShowAbout(!showAbout)}
                className="mt-0.5 text-sm text-purple-300 hover:text-purple-200 transition-colors"
                data-testid="button-toggle-description"
                data-guest-allowed
              >
                {showAbout ? 'Show less' : 'Read more'}
              </button>
            </div>
          )}

          {/* Stat row — hidden for now until there's more engagement (flip false → true to restore) */}
          {false && (
          <div className="grid grid-cols-4 gap-2 mt-4 pt-4 border-t border-white/10">
            <button onClick={() => setShowReviews(true)} className="flex flex-col items-center gap-1 py-1" data-testid="stat-hot-takes">
              <Flame className="w-5 h-5 text-orange-400" />
              <span className="text-base font-bold text-white">{formatCount(takes.length)}</span>
              <span className="text-[11px] text-gray-400">Hot Takes</span>
            </button>
            <div className="flex flex-col items-center gap-1 py-1" data-testid="stat-theories">
              <Lightbulb className="w-5 h-5 text-purple-300" />
              <span className="text-base font-bold text-white">{formatCount(theoriesCount)}</span>
              <span className="text-[11px] text-gray-400">Theories</span>
            </div>
            <div className="flex flex-col items-center gap-1 py-1" data-testid="stat-predictions">
              <Target className="w-5 h-5 text-pink-400" />
              <span className="text-base font-bold text-white">{formatCount(predictions.length)}</span>
              <span className="text-[11px] text-gray-400">Predictions</span>
            </div>
            <div className="flex flex-col items-center gap-1 py-1" data-testid="stat-fans">
              <Users className="w-5 h-5 text-blue-300" />
              <span className="text-base font-bold text-white">{formatCount(fansCount)}</span>
              <span className="text-[11px] text-gray-400">Fans Here</span>
            </div>
          </div>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 pt-5 pb-8">
          {session?.access_token && (
            <div className="mb-5">
              {supportsMediaPairings({
                source: params?.source || "",
                externalId: params?.id || "",
                type: params?.type || "",
              }) ? (
                <CommunityMediaPilot
                  key={`${params?.type}:${params?.source}:${params?.id}`}
                  source={pairingTarget({ source: params?.source || "", externalId: params?.id || "", type: params?.type || "" })}
                  appearance="default"
                  {...similarMediaState}
                  onAdd={(item) => {
                    setRecommendationToAdd(item);
                    setIsListSheetOpen(true);
                  }}
                />
              ) : (
                <MoreLikeThis
                  {...similarMediaState}
                  appearance="default"
                  onAdd={(item) => {
                    setRecommendationToAdd(item);
                    setIsListSheetOpen(true);
                  }}
                />
              )}
            </div>
          )}

          {/* Match card + tap-to-rate + add to list — only for titles you haven't rated */}
          {false && session && (() => {
            const ownRating = Number(userRating?.rating || userReview?.rating) || 0;
            const isRated = ownRating > 0;
            // Big tappable star with half-star support (left half = .5, right half = full)
            const heroStar = (n: number, current: number, interactive: boolean) => {
              const isFull = current >= n;
              const isHalf = !isFull && current >= n - 0.5;
              return (
                <div key={n} className="relative w-11 h-11">
                  <Star className="absolute inset-0 w-11 h-11 text-purple-400/60" strokeWidth={1.5} fill="none" />
                  {(isFull || isHalf) && (
                    <div className="absolute inset-0 overflow-hidden pointer-events-none" style={{ width: isFull ? '100%' : '50%' }}>
                      <Star className="w-11 h-11 text-purple-400 fill-purple-400" strokeWidth={1.5} />
                    </div>
                  )}
                  {interactive && (
                    <>
                      <button
                        type="button"
                        aria-label={`Rate ${n - 0.5} stars`}
                        className="absolute inset-y-0 left-0 w-1/2 z-10"
                        onClick={() => quickRate(n - 0.5)}
                        data-testid={`button-quick-rate-${n - 0.5}`}
                      />
                      <button
                        type="button"
                        aria-label={`Rate ${n} stars`}
                        className="absolute inset-y-0 right-0 w-1/2 z-10"
                        onClick={() => quickRate(n)}
                        data-testid={`button-quick-rate-${n}`}
                      />
                    </>
                  )}
                </div>
              );
            };
            const quickRate = (val: number) => {
              setComposeRating(val);
              setComposerOpen(true);
              setTimeout(() => composeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
            };
            if (isRated) {
              // Compact one-row summary once rated: stars · "Your rating: X" | list status
              return (
              <div className="mb-6">
                <div className="rounded-2xl border border-gray-200 bg-white shadow-sm px-4 py-3 flex items-center justify-center gap-3" data-testid="card-rate-title">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((n) => {
                      const isFull = ownRating >= n;
                      const isHalf = !isFull && ownRating >= n - 0.5;
                      return (
                        <div key={n} className="relative">
                          <Star className={`w-5 h-5 ${isFull ? 'text-purple-500 fill-purple-500' : 'text-gray-200 fill-gray-200'}`} strokeWidth={1.5} />
                          {isHalf && (
                            <div className="absolute inset-0 overflow-hidden pointer-events-none" style={{ width: '50%' }}>
                              <Star className="w-5 h-5 text-purple-500 fill-purple-500" strokeWidth={1.5} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <span className="text-[14px] text-gray-500">Your rating: {formatRating(ownRating)}</span>
                  <div className="h-6 w-px bg-gray-200" />
                  <button
                    type="button"
                    onClick={() => setIsListSheetOpen(true)}
                    className="flex items-center gap-1 text-[14px] font-semibold text-gray-800 hover:text-gray-900 transition-colors"
                    data-testid="button-hero-add-to-list"
                  >
                    {onListStatus ? (
                      <><Check className="w-4 h-4" strokeWidth={2.5} /> {onListStatus === 'Want To' ? 'Want To' : onListStatus} <ChevronDown className="w-4 h-4 text-gray-400" /></>
                    ) : (
                      <><Plus className="w-4 h-4" /> Add to list</>
                    )}
                  </button>
                </div>
              </div>
              );
            }
            return (
            <div className="mb-6">
              <div className="rounded-2xl border border-gray-200 bg-white shadow-sm px-4 py-4" data-testid="card-rate-title">
                <p className="text-center text-[11px] font-semibold tracking-widest uppercase text-gray-500">{isRated ? 'Your rating' : 'Rate this title'}</p>
                <div className="mt-3 flex items-center justify-center gap-3">
                  <StarRatingControl value={composeRating} onChange={quickRate} allowClear={false} size={36} />
                </div>
                {!isRated ? (
                  <p className="mt-2 text-center text-xs text-gray-500">Tap or drag to rate · use − / + to adjust</p>
                ) : (
                  <p className="mt-2 text-center text-xs text-gray-500">You rated this {formatRating(ownRating)} out of 5</p>
                )}
                <div className="mt-4 -mx-4 border-t border-gray-200" />
                <button
                  type="button"
                  onClick={() => setIsListSheetOpen(true)}
                  className={`w-full flex items-center justify-center gap-1.5 text-[15px] font-semibold pt-4 pb-1 transition-colors ${onListStatus
                    ? 'text-gray-500 hover:text-gray-600'
                    : 'text-purple-600 hover:text-purple-700'}`}
                  data-testid="button-hero-add-to-list"
                >
                  {onListStatus ? (
                    <>On your {onListStatus === 'Want To' ? 'Want To' : onListStatus} list <ChevronDown className="w-4 h-4" /></>
                  ) : (
                    <><Plus className="w-4 h-4" /> Add to my list</>
                  )}
                </button>
              </div>
            </div>
            );
          })()}

          <div
            id="media-panel-takes"
            className="rounded-[24px] border border-[#efe8f5] bg-white px-4 pt-5 pb-3 shadow-[0_2px_12px_rgba(31,18,54,0.06)]"
          >
          <section ref={composeSectionRef} className="mb-4 space-y-5" aria-labelledby="media-takes-heading">
            <MediaTakesHeading count={mergedTakes.length} />
            {!composerOpen && (
              <MediaTakeInput
                value={commentPrompt}
                onChange={setCommentPrompt}
                onSubmit={() => handleComposePost({ title: "", body: commentPrompt, tag: "rate" })}
                posting={isComposePosting}
                avatarUrl={takeAuthor?.avatar || undefined}
                avatarLabel={takeAuthor?.first_name || user?.user_metadata?.first_name || "You"}
                canPost={!!session?.access_token}
                onRequireSignIn={() => setLocation('/login')}
                containsSpoilers={composeContainsSpoilers}
                onToggleSpoilers={() => setComposeContainsSpoilers((v) => !v)}
              />
            )}
            {session && composerOpen && (
            <div className="space-y-3">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  disabled={isComposePosting}
                  className="text-xs font-medium text-gray-500 hover:text-violet-700 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
              <ConversationStarterPrompts
                onSelect={(prompt) => {
                  if (commentPrompt.trim()) return;
                  setCommentPrompt(prompt);
                  setCommentPromptVersion((version) => version + 1);
                }}
              />
              <RoomComposer
                tags={MEDIA_TAGS}
                defaultTag="rate"
                compactTags
                hideTitle
                hideTags
                bodyRows={6}
                posting={isComposePosting}
                bodyPlaceholder="Add your take…"
                prefillBody={commentPrompt}
                prefillKey={commentPromptVersion}
                onBodyChange={setCommentPrompt}
                onSubmit={handleComposePost}
                canSubmit={({ title, body }) => {
                  const hasText = !!(title.trim() || body.trim());
                  return hasText || composeRating > 0;
                }}
                footerExtra={<StarRater value={composeRating} onChange={setComposeRating} />}
              />
            </div>
            )}
          </section>

          {/* What People Are Saying — all takes by likes, click a card to respond */}
          {!showReviews && (() => {
            const communityTakes = (mergedTakes as any[])
              .slice()
              .sort((a, b) => {
                // Likes first, written takes above rating-only cards, then newest
                const likeDiff = (Number(b.likes_count) || 0) - (Number(a.likes_count) || 0);
                if (likeDiff !== 0) return likeDiff;
                const aText = a.content && a.content.trim() ? 1 : 0;
                const bText = b.content && b.content.trim() ? 1 : 0;
                if (bText !== aText) return bText - aText;
                return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
              });
            const mediaPollFilter = {
              externalId: params?.id,
              externalSource: params?.source,
              mediaTitle: mediaItem?.title || mediaData?.title,
            };
            if (communityTakes.length === 0) {
              return (
                <div className="mb-4 space-y-4">
                  <div className="py-6 text-center">
                    <p className="text-sm text-gray-500 mb-2">Quiet in here so far. Someone has to go first —</p>
                    <button
                      onClick={() => { setComposerOpen(true); setTimeout(() => composeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); }}
                      className="text-sm font-semibold text-purple-600"
                      data-testid="button-first-take"
                    >
                      Share the first take
                    </button>
                  </div>
                  <PollsCarousel mediaFilter={mediaPollFilter} />
                </div>
              );
            }
            return (
              <div className="mb-1">
                <div className={isThreadPilot || isUniversalPilot ? "" : "divide-y divide-[#efeaf2]"}>
                  {communityTakes.map((post: any, idx: number) => (
                    <div key={`take-slot-${post.id}`}>
                      {renderTakeCard(post, 'trending')}
                      {(idx + 1) % 2 === 0 && (
                        <div className="my-3">
                          <PollsCarousel
                            mediaFilter={mediaPollFilter}
                            pollIndex={Math.floor(idx / 2)}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                {communityTakes.length < 2 && (
                  <div className="mt-3">
                    <PollsCarousel mediaFilter={mediaPollFilter} />
                  </div>
                )}
              </div>
            );
          })()}

          {/* Activity Section — full reviews list (opened via the Hot Takes stat) */}
          {showReviews && (
          <div className="bg-white rounded-2xl p-4 shadow-sm mb-4">

            {showReviews && (
              <>
                {/* Your Rating - always show at top if user has rated */}
                {(userReview || userRating) && (
                  <div className="bg-purple-50 rounded-xl p-4 mt-3 border border-purple-100">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-semibold text-purple-700">Your Rating</span>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1">
                          <Star className="w-4 h-4 text-yellow-500 fill-current" />
                          <span className="font-bold text-gray-900">{userReview?.rating || userRating?.rating}</span>
                        </div>
                        <button
                          onClick={async () => {
                            if (!confirm('Delete your rating and review for this media?')) return;
                            try {
                              if (userReview) {
                                await supabase.from('social_posts').delete().eq('id', userReview.id).eq('user_id', user?.id);
                              }
                              let deleted = canonicalMediaId
                                ? await supabase.from('media_ratings').delete().eq('canonical_media_id', canonicalMediaId).eq('user_id', user?.id).select('id')
                                : { data: [] as any[] };
                              if (!canonicalMediaId || !deleted.data?.length) {
                                deleted = await supabase.from('media_ratings').delete().eq('media_external_id', params?.id).eq('media_external_source', params?.source).eq('user_id', user?.id).select('id');
                              }
                              if ((deleted as any).error) throw (deleted as any).error;
                              queryClient.invalidateQueries({ queryKey: ['media-social-activity', params?.source, params?.id] });
                              queryClient.invalidateQueries({ queryKey: ['user-media-rating', params?.source, params?.id] });
                              queryClient.invalidateQueries({ queryKey: ['social-feed'] });
                              toast({ title: "Rating deleted", description: "Your rating has been removed" });
                            } catch (err) {
                              toast({ title: "Error", description: "Failed to delete rating", variant: "destructive" });
                            }
                          }}
                          className="text-gray-400 hover:text-red-500 transition-colors"
                          title="Delete your rating"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    {userReview?.content && (
                      <p className="text-gray-700 text-sm leading-relaxed mt-2">{userReview.content}</p>
                    )}
                    <p className="text-xs text-purple-500 mt-2">
                      Rated on {new Date(userReview?.created_at || userRating?.created_at).toLocaleDateString('en-US', { 
                        month: 'short', 
                        day: 'numeric', 
                        year: 'numeric' 
                      })}
                    </p>
                  </div>
                )}

                {/* Other Reviews */}
                {discussionPosts.filter((r: any) => r.user_id !== user?.id).length > 0 ? (
              <div className="space-y-4 mt-3">
                  {discussionPosts.filter((r: any) => r.user_id !== user?.id).map((review: any) => (
                    <div key={review.id} className="border-b border-gray-100 pb-4 last:border-0 last:pb-0">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex items-center gap-2 flex-1">
                          <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0">
                            <span className="text-purple-600 text-sm font-medium">
                              {review.users?.display_name?.[0]?.toUpperCase() || review.users?.user_name?.[0]?.toUpperCase() || '?'}
                            </span>
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-gray-900">
                              {review.users?.user_name || review.users?.display_name || 'Anonymous'}
                            </p>
                            <p className="text-xs text-gray-500">
                              {new Date(review.created_at).toLocaleDateString('en-US', { 
                                month: 'short', 
                                day: 'numeric', 
                                year: 'numeric' 
                              })}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {review.rating && (
                            <div className="flex items-center gap-1">
                              <Star className="w-4 h-4 text-yellow-500 fill-current" />
                              <span className="font-medium text-gray-900">{review.rating}</span>
                            </div>
                          )}
                          {user?.id === review.user_id && (
                            <button
                              onClick={() => handleDeleteReview(review.id)}
                              className="text-gray-400 hover:text-red-500 transition-colors"
                              data-testid={`button-delete-review-${review.id}`}
                              title="Delete review"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </div>
                      {review.content && (
                        <p className="text-gray-700 text-sm leading-relaxed">{review.content}</p>
                      )}
                      {/* Like and Reply Actions */}
                      <div className="flex items-center gap-4 mt-3 pt-2 border-t border-gray-50">
                        <button
                          onClick={() => handleLike(review.id)}
                          className={`flex items-center gap-1 text-xs transition-colors ${
                            likedPosts.has(review.id) ? 'text-red-500' : 'text-gray-400 hover:text-red-500'
                          }`}
                          data-testid={`button-like-review-${review.id}`}
                        >
                          <ThumbsUp size={14} className={likedPosts.has(review.id) ? 'fill-current' : ''} />
                          <span>{review.likes_count || 0}</span>
                        </button>
                        <button
                          onClick={() => toggleComments(review.id)}
                          className={`flex items-center gap-1 text-xs transition-colors ${
                            expandedComments[review.id] ? 'text-purple-600' : 'text-gray-400 hover:text-purple-600'
                          }`}
                          data-testid={`button-reply-review-${review.id}`}
                        >
                          <MessageCircle size={14} />
                          <span>{review.comments_count || 0}</span>
                        </button>
                      </div>
                      
                      {/* Comments Section */}
                      {(expandedComments[review.id] || replyingTo === review.id) && (
                        <div className="mt-3 space-y-3">
                          {/* Loading state */}
                          {loadingComments.has(review.id) && (
                            <p className="text-xs text-gray-400">Loading replies...</p>
                          )}
                          
                          {/* Existing comments */}
                          {expandedComments[review.id]?.length > 0 && (
                            <div className="space-y-2 pl-4 border-l-2 border-gray-100">
                              {expandedComments[review.id].map((comment: any) => (
                                <div key={comment.id} className="text-sm group">
                                  <div className="flex items-start justify-between">
                                    <div>
                                      <span className="font-medium text-gray-900">{comment.username || 'User'}</span>
                                      <p className="text-gray-700">{comment.content}</p>
                                      <span className="text-xs text-gray-400">
                                        {new Date(comment.created_at).toLocaleDateString()}
                                      </span>
                                    </div>
                                    {user?.id === comment.user_id && (
                                      <button
                                        onClick={() => handleDeleteComment(comment.id, review.id)}
                                        className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 transition-all p-1"
                                        data-testid={`button-delete-comment-${comment.id}`}
                                        title="Delete your comment"
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                          
                          {/* Reply Input */}
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={replyContent}
                              onChange={(e) => setReplyContent(e.target.value)}
                              placeholder="Write a reply..."
                              className="flex-1 text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
                              onKeyDown={(e) => e.key === 'Enter' && handleReply(review.id)}
                            />
                            <Button
                              size="sm"
                              onClick={() => handleReply(review.id)}
                              disabled={!replyContent.trim() || replyMutation.isPending}
                              className="bg-purple-600 hover:bg-purple-700"
                            >
                              <Send size={14} />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : !userRating && (
                <div className="text-center py-6 mt-4 border border-dashed border-gray-200 rounded-xl">
                  <Star className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-gray-500 text-sm mb-1">No reviews yet</p>
                  <p className="text-gray-400 text-xs">Add your rating using the reaction composer above</p>
                </div>
              )}
              </>
            )}
          </div>
          )}

        {mediaConversations.length > 0 && (
          <section className="mb-4 rounded-2xl border border-violet-100 bg-violet-50/60 p-4">
            <h2 className="text-sm font-bold text-violet-950">Conversations about {mediaItem.title}</h2>
            <div className="mt-2 space-y-2">
              {mediaConversations.map((conversation: any) => (
                <button key={conversation.id} onClick={() => setLocation(`/conversation/${conversation.id}`)} className="w-full rounded-xl bg-white px-3 py-2 text-left shadow-sm hover:bg-violet-50">
                  <p className="line-clamp-1 text-sm font-semibold text-slate-800">{conversation.title || conversation.body}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{conversation.reply_count || 0} replies · {conversation.upvotes || 0} votes</p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Content sections */}
        <div className="space-y-4">
            {/* Predictions */}
            {predictions.length > 0 && (
              <div className="bg-white rounded-2xl p-6 shadow-sm">
                <h2 className="text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <Target className="w-5 h-5 text-purple-500" />
                  Predictions ({predictions.length})
                </h2>
                <div className="space-y-4">
                  {predictions.map((pred: any) => (
                    <div key={pred.id} className="border-b border-gray-100 pb-4 last:border-0 last:pb-0">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0">
                          <span className="text-purple-600 text-sm font-medium">
                            {pred.users?.display_name?.[0]?.toUpperCase() || pred.users?.user_name?.[0]?.toUpperCase() || '?'}
                          </span>
                        </div>
                        <div className="flex-1">
                          <p className="font-medium text-gray-900 mb-1">
                            {pred.prediction_pools?.title || pred.content}
                          </p>
                          <p className="text-sm text-gray-600">
                            {pred.prediction_pools?.total_participants || 0} participants
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Polls */}
            {polls.length > 0 && (
              <div className="bg-white rounded-2xl p-6 shadow-sm">
                <h2 className="text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <MessageCircle className="w-5 h-5 text-blue-500" />
                  Polls ({polls.length})
                </h2>
                <div className="space-y-4">
                  {polls.map((poll: any) => (
                    <div key={poll.id} className="border-b border-gray-100 pb-4 last:border-0 last:pb-0">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                          <span className="text-blue-600 text-sm font-medium">
                            {poll.users?.display_name?.[0]?.toUpperCase() || poll.users?.user_name?.[0]?.toUpperCase() || '?'}
                          </span>
                        </div>
                        <div className="flex-1">
                          <p className="font-medium text-gray-900 mb-1">
                            {poll.prediction_pools?.title || poll.content}
                          </p>
                          <p className="text-sm text-gray-600">
                            {poll.prediction_pools?.total_participants || 0} votes
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>{/* end takes-tab content */}



        </div>
      </div>
      
      <QuickAddModal
        isOpen={isQuickAddOpen}
        onClose={() => {
          setIsQuickAddOpen(false);
          setQuickAddMedia(null);
          setQuickAddPostType("review");
        }}
        preSelectedMedia={quickAddMedia}
        initialPostType={quickAddPostType}
      />

      {/* Update Progress Sheet */}
      <Sheet open={isProgressSheetOpen} onOpenChange={setIsProgressSheetOpen}>
        <ProgressSheetContent>
          <div className="flex shrink-0 items-center justify-center px-4 py-4 border-b border-gray-100">
            <SheetTitle className="text-lg font-semibold text-gray-900">Update Progress</SheetTitle>
          </div>
          <ProgressSheetBody>
            {/* Mode tabs */}
            {editMode !== 'percent' && (
              <div className="flex gap-2 bg-gray-100 p-1 rounded-xl">
                {(['page', 'percent'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setEditMode(m)}
                    className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all capitalize ${
                      editMode === m ? 'bg-white text-purple-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {m === 'page' ? 'Page' : 'Percent'}
                  </button>
                ))}
              </div>
            )}

            {editMode === 'page' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700">Current Page</label>
                    <Input
                      type="number"
                      min={0}
                      value={editProgress}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setEditProgress(Math.max(0, parseInt(e.target.value.replace(/^0+/, '')) || 0))}
                      className="text-center text-lg font-semibold bg-white text-gray-900 border-gray-200 focus:border-purple-400 focus:ring-purple-400"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700">Total Pages</label>
                    <Input
                      type="number"
                      min={0}
                      value={editTotal}
                      onChange={(e) => setEditTotal(Math.max(0, parseInt(e.target.value) || 0))}
                      className="text-center text-lg font-semibold bg-white text-gray-900 border-gray-200 focus:border-purple-400 focus:ring-purple-400 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  {[10, 25, 50].map((pages) => (
                    <button
                      key={pages}
                      onClick={() => setEditProgress(Math.min(editProgress + pages, editTotal || 9999))}
                      className="flex-1 py-2 rounded-lg text-sm font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors"
                    >
                      +{pages} pages
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="text-sm font-medium text-gray-700">Percentage Complete</label>
                <div className="relative flex-1">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={editProgress}
                    onChange={(e) => setEditProgress(Math.min(100, Math.max(0, parseInt(e.target.value) || 0)))}
                    className="text-center text-lg font-semibold pr-8 bg-white text-gray-900 border-gray-200 focus:border-purple-400 focus:ring-purple-400"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 font-medium">%</span>
                </div>
                <div className="flex gap-2">
                  {[25, 50, 75, 100].map((pct) => (
                    <button
                      key={pct}
                      onClick={() => setEditProgress(pct)}
                      className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${
                        editProgress === pct ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            )}

          </ProgressSheetBody>
          <ProgressSheetActions>
            <Button
              className="w-full bg-purple-600 hover:bg-purple-700 text-white rounded-xl py-3 font-semibold"
              disabled={updateProgressMutation.isPending}
              onClick={() => updateProgressMutation.mutate({ progress: editProgress, total: editTotal, mode: editMode })}
            >
              {updateProgressMutation.isPending ? 'Saving...' : 'Update Progress'}
            </Button>
          </ProgressSheetActions>
        </ProgressSheetContent>
      </Sheet>

      <QuickAddListSheet
        isOpen={isListSheetOpen}
        onClose={() => {
          setIsListSheetOpen(false);
          setRecommendationToAdd(null);
        }}
        media={recommendationToAdd ? {
          title: recommendationToAdd.title,
          mediaType: recommendationToAdd.type,
          imageUrl: recommendationToAdd.poster_url,
          externalId: recommendationToAdd.external_id,
          externalSource: recommendationToAdd.external_source,
        } : mediaItem || mediaData ? {
          title: mediaItem?.title || mediaData.title,
          mediaType: (() => {
            const raw = (mediaItem?.type || mediaData.type || params?.type || '').toLowerCase();
            if (raw === 'tv' || raw.includes('show') || raw === 'tv_show') return 'tv';
            if (raw.includes('podcast')) return 'podcast';
            if (raw === 'movie') return 'movie';
            return raw;
          })(),
          imageUrl: resolvedImageUrl || mediaData.artwork,
          externalId: params?.id,
          externalSource: params?.source,
        } : null}
      />

    </div>
    </GuestGate>
  );
}
