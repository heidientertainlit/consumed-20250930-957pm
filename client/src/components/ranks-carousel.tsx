import { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/hooks/use-toast';
import { queryClient } from '@/lib/queryClient';
import { trackEvent } from '@/lib/posthog';
import { BarChart3, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Loader2, Plus, X, MessageCircle, Send, Heart, Flag, GripVertical, Check } from 'lucide-react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { ReportSheet } from '@/components/report-sheet';
import { formatFeedName } from '@/lib/feed-name';
import { useBlockedUsers } from '@/hooks/use-blocked-users';
import { blockedUsersSignature } from '@/lib/block-user';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://mahpgcogwpawvviapqza.supabase.co';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

interface RankItem {
  id: string;
  position: number;
  title: string;
  media_type: string;
  image_url?: string;
  up_vote_count: number;
  down_vote_count: number;
}

interface RankData {
  id: string;
  title: string;
  description?: string;
  category: string;
  user_id?: string | null;
  origin_type?: string | null;
  creatorName: string;
  items: RankItem[];
  socialPostId?: string | null;
  likesCount?: number;
}

interface PublicCreatorProfile {
  id: string;
  display_name?: string | null;
  user_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
}

function VoteCount({ upCount, downCount }: { upCount: number; downCount: number }) {
  const total = upCount + downCount;
  if (total === 0) {
    return (
      <div className="flex flex-col items-end gap-0.5 flex-shrink-0">
        <span className="text-[11px] text-gray-200 leading-none font-medium">↑</span>
        <span className="text-[11px] text-gray-200 leading-none font-medium">↓</span>
      </div>
    );
  }
  const upPct = Math.round(upCount / total * 100);
  return (
    <div className="flex flex-col items-end gap-0.5 flex-shrink-0">
      <span className="text-[11px] text-emerald-500 leading-none font-semibold">↑ {upPct}%</span>
      <span className="text-[11px] text-rose-400 leading-none font-semibold">↓ {100 - upPct}%</span>
    </div>
  );
}

interface RankComment {
  id: string;
  user_id: string;
  content: string;
  created_at: string;
  user?: {
    display_name: string;
    user_name: string;
    avatar: string;
  };
}

interface RanksCarouselProps {
  expanded?: boolean;
  offset?: number;
  rankIndex?: number; // fetch a single specific rank (0-based); if set, ignores offset batching
}

export function RanksCarousel({ expanded = false, offset = 0, rankIndex }: RanksCarouselProps) {
  const { session, user, loading: authLoading } = useAuth();
  const viewerId = user?.id || session?.user?.id;
  const blocks = useBlockedUsers(viewerId);
  const blockedIds = blocks.data || [];
  const blocksReady = !authLoading && (!viewerId || blocks.isSuccess);
  const { toast } = useToast();
  const scrollRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [containerHeight, setContainerHeight] = useState<number | undefined>(undefined);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [expandedRanks, setExpandedRanks] = useState<Record<string, boolean>>({});
  const [localRankings, setLocalRankings] = useState<Record<string, RankItem[]>>({});
  const [addingToRank, setAddingToRank] = useState<string | null>(null);
  const [customAddInput, setCustomAddInput] = useState('');
  const [expandedVoting, setExpandedVoting] = useState<Record<string, boolean>>({});
  const [submittedRankIds, setSubmittedRankIds] = useState<Set<string>>(new Set());
  const [showComments, setShowComments] = useState<Record<string, boolean>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [rankComments, setRankComments] = useState<Record<string, RankComment[]>>({});
  // Like state — keyed by social_posts.id
  const [likedPosts, setLikedPosts] = useState<Set<string>>(new Set());
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const rankToSocialPost = useRef<Record<string, string>>({});
  const likedInitialized = useRef(false);
  const [reportCommentTarget, setReportCommentTarget] = useState<{id: string; userId: string; userName: string} | null>(null);

  const { data: ranks, isLoading } = useQuery({
    queryKey: ['consumed-ranks-carousel', rankIndex ?? `offset-${offset}`, viewerId ?? 'guest', blockedUsersSignature(blockedIds)],
    queryFn: async () => {
      const from = rankIndex !== undefined ? rankIndex : offset * 3;
      const to   = rankIndex !== undefined ? rankIndex : (offset * 3) + 2;
      let ranksQuery = supabase
        .from('ranks')
        .select('*')
        .eq('visibility', 'public');
      // Apply exclusions on the server before pagination, preserving ownerless ranks.
      if (blockedIds.length > 0) {
        ranksQuery = ranksQuery.or(`user_id.is.null,user_id.not.in.(${blockedIds.join(',')})`);
      }
      const { data: ranksData, error: ranksError } = await ranksQuery
        .order('created_at', { ascending: false })
        .range(from, to);
      
      if (ranksError) throw ranksError;
      if (!ranksData || ranksData.length === 0) return [];

      const rankIds = ranksData.map(r => r.id);
      const userOriginIds = Array.from(new Set(
        ranksData
          .filter(rank => rank.origin_type !== 'consumed')
          .map(rank => rank.user_id)
          .filter((id): id is string => typeof id === 'string' && id.length > 0)
      ));

      const [itemsResults, socialPostsResult, creatorProfilesResult] = await Promise.all([
        Promise.all(ranksData.map(rank =>
          supabase
            .from('rank_items')
            .select('*')
            .eq('rank_id', rank.id)
            .order('position', { ascending: true })
        )),
        supabase
          .from('social_posts')
          .select('id, rank_id, likes_count')
          .in('rank_id', rankIds)
          .eq('post_type', 'rank_share'),
        userOriginIds.length > 0
          ? supabase
              .from('public_user_profiles')
              .select('id, display_name, user_name, first_name, last_name')
              .in('id', userOriginIds)
              .limit(userOriginIds.length)
          : Promise.resolve({ data: [] as PublicCreatorProfile[], error: null }),
      ]);

      // Build rankId → socialPostId map
      const newMap: Record<string, string> = {};
      const newLikeCounts: Record<string, number> = {};
      (socialPostsResult.data || []).forEach((sp: any) => {
        newMap[sp.rank_id] = sp.id;
        newLikeCounts[sp.rank_id] = sp.likes_count || 0;
      });
      rankToSocialPost.current = newMap;
      setLikeCounts(newLikeCounts);

      // Fetch current user's likes for these social posts
      if (socialPostsResult.data && socialPostsResult.data.length > 0 && user?.id) {
        const spIds = socialPostsResult.data.map((sp: any) => sp.id);
        const { data: likeData } = await supabase
          .from('post_likes')
          .select('post_id')
          .in('post_id', spIds)
          .eq('user_id', user.id);
        if (!likedInitialized.current && likeData && likeData.length > 0) {
          setLikedPosts(new Set(likeData.map((l: any) => l.post_id)));
          likedInitialized.current = true;
        }
      }

      const postByRank = new Map((socialPostsResult.data || []).map((sp: any) => [sp.rank_id, sp]));
      const profileById = new Map<string, PublicCreatorProfile>(
        ((creatorProfilesResult.data || []) as PublicCreatorProfile[]).map(profile => [profile.id, profile])
      );

      return ranksData.map((rank, i) => {
        const sp = postByRank.get(rank.id);
        const creatorProfile = rank.origin_type === 'consumed'
          ? undefined
          : profileById.get(rank.user_id);
        return {
          id: rank.id,
          title: rank.title,
          description: rank.description,
          category: rank.category,
          user_id: rank.user_id,
          origin_type: rank.origin_type,
          creatorName: rank.origin_type === 'consumed'
            ? 'Consumed'
            : formatFeedName(
                creatorProfile?.display_name,
                creatorProfile?.user_name,
                creatorProfile?.first_name,
                creatorProfile?.last_name,
              ),
          items: itemsResults[i].data || [],
          socialPostId: sp?.id || null,
          likesCount: sp?.likes_count || 0,
        } as RankData;
      });
    },
    enabled: !!session?.access_token && blocksReady
  });

  useEffect(() => {
    if (ranks && Object.keys(localRankings).length === 0) {
      const initial: Record<string, RankItem[]> = {};
      ranks.forEach(rank => {
        initial[rank.id] = [...rank.items];
      });
      setLocalRankings(initial);
    }
  }, [ranks]);

  const submitMutation = useMutation({
    mutationFn: async ({ rankId, items }: { rankId: string; items: RankItem[] }) => {
      if (!session?.access_token) throw new Error('Must be logged in');
      const item_positions = items.map((item, index) => ({
        rank_item_id: item.id,
        position: index + 1,
      }));
      const response = await fetch(`${SUPABASE_URL}/functions/v1/save-rank-ordering`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
          'apikey': SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ rank_id: rankId, item_positions }),
      });
      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Failed to save ranking');
      }
      const data = await response.json();
      return { rankId, updatedItems: data.items || [] };
    },
    onSuccess: ({ rankId, updatedItems }) => {
      setSubmittedRankIds(prev => new Set([...prev, rankId]));
      // Update local item counts with fresh server data
      if (updatedItems.length > 0) {
        setLocalRankings(prev => ({
          ...prev,
          [rankId]: (prev[rankId] || []).map(item => {
            const updated = updatedItems.find((i: any) => i.id === item.id);
            return updated ? { ...item, up_vote_count: updated.up_vote_count, down_vote_count: updated.down_vote_count } : item;
          }),
        }));
      }
      queryClient.invalidateQueries({ queryKey: ['consumed-ranks-carousel'] });
      trackEvent('rank_submitted', { rank_id: rankId });
    },
    onError: (error: Error) => {
      toast({ title: 'Failed to save ranking', description: error.message, variant: 'destructive' });
    },
  });

  const handleDragEnd = (rankId: string, result: DropResult) => {
    if (!result.destination) return;
    setLocalRankings(prev => {
      const items = Array.from(prev[rankId] || []);
      const [moved] = items.splice(result.source.index, 1);
      items.splice(result.destination!.index, 0, moved);
      return { ...prev, [rankId]: items };
    });
  };

  const fetchComments = async (rankId: string) => {
    const { data, error } = await supabase
      .from('rank_comments')
      .select(`
        id,
        user_id,
        content,
        created_at,
        users:public_user_profiles (display_name, user_name, avatar)
      `)
      .eq('rank_id', rankId)
      .order('created_at', { ascending: false })
      .limit(10);
    
    if (!error && data) {
      const formattedComments = data.map((c: any) => ({
        id: c.id,
        user_id: c.user_id,
        content: c.content,
        created_at: c.created_at,
        user: c.users
      }));
      setRankComments(prev => ({ ...prev, [rankId]: formattedComments }));
    }
  };

  const toggleComments = (rankId: string) => {
    const newState = !showComments[rankId];
    setShowComments(prev => ({ ...prev, [rankId]: newState }));
    if (newState && !rankComments[rankId]) {
      fetchComments(rankId);
    }
  };

  const commentMutation = useMutation({
    mutationFn: async ({ rankId, content }: { rankId: string; content: string }) => {
      if (!user?.id) throw new Error('Must be logged in');
      
      console.log('💬 Posting comment:', { rankId, userId: user.id, content: content.trim() });
      
      const { data, error } = await supabase
        .from('rank_comments')
        .insert({
          rank_id: rankId,
          user_id: user.id,
          content: content.trim()
        })
        .select()
        .single();
      
      if (error) {
        console.error('💬 Comment error:', error);
        throw error;
      }
      console.log('💬 Comment posted:', data);
      return { rankId, comment: data };
    },
    onSuccess: ({ rankId }) => {
      setCommentInputs(prev => ({ ...prev, [rankId]: '' }));
      fetchComments(rankId);
      trackEvent('rank_comment_posted', { rank_id: rankId });
      toast({ title: 'Comment posted!' });
    },
    onError: (error: any) => {
      console.error('💬 Comment mutation error:', error);
      toast({ title: 'Failed to post comment', description: error?.message || 'Please try again', variant: 'destructive' });
    }
  });

  const handlePostComment = (rankId: string) => {
    const content = commentInputs[rankId]?.trim();
    if (!content) return;
    commentMutation.mutate({ rankId, content });
  };

  // ── Like handler ─────────────────────────────────────────────────────────────
  const handleLike = async (rankId: string) => {
    if (!session?.access_token) {
      toast({ title: 'Sign in to like', variant: 'destructive' });
      return;
    }
    const socialPostId = rankToSocialPost.current[rankId];
    if (!socialPostId) {
      toast({ title: 'Likes not available yet', description: 'This rank has no feed post yet.', variant: 'destructive' });
      return;
    }
    const wasLiked = likedPosts.has(socialPostId);
    // Optimistic update
    setLikedPosts(prev => {
      const next = new Set(prev);
      wasLiked ? next.delete(socialPostId) : next.add(socialPostId);
      return next;
    });
    setLikeCounts(prev => ({
      ...prev,
      [rankId]: Math.max(0, (prev[rankId] || 0) + (wasLiked ? -1 : 1)),
    }));
    try {
      await fetch(`${SUPABASE_URL}/functions/v1/social-feed-like`, {
        method: wasLiked ? 'DELETE' : 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
          'apikey': SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ post_id: socialPostId }),
      });
    } catch {
      // Rollback on error
      setLikedPosts(prev => {
        const next = new Set(prev);
        wasLiked ? next.add(socialPostId) : next.delete(socialPostId);
        return next;
      });
      setLikeCounts(prev => ({
        ...prev,
        [rankId]: Math.max(0, (prev[rankId] || 0) + (wasLiked ? 1 : -1)),
      }));
    }
  };

  const formatTimeAgo = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d`;
  };

  const addCustomItemMutation = useMutation({
    mutationFn: async ({ rankId, title }: { rankId: string; title: string }) => {
      if (!user?.id) throw new Error('Must be logged in');
      
      const { data: maxPos } = await supabase
        .from('rank_items')
        .select('position')
        .eq('rank_id', rankId)
        .order('position', { ascending: false })
        .limit(1)
        .single();
      
      const newPosition = (maxPos?.position || 0) + 1;
      
      const { error } = await supabase.from('rank_items').insert({
        rank_id: rankId,
        user_id: user.id,
        title: title.trim(),
        position: newPosition,
        custom_add_user_id: user.id,
        up_vote_count: 0,
        down_vote_count: 0
      });
      
      if (error) throw error;
      return { rankId };
    },
    onSuccess: () => {
      setAddingToRank(null);
      setCustomAddInput('');
      queryClient.invalidateQueries({ queryKey: ['consumed-ranks-carousel'] });
      trackEvent('rank_custom_add', { rank_id: addingToRank });
      toast({ title: 'Added!', description: 'Your pick has been added to the list.' });
    },
    onError: () => {
      toast({ title: 'Failed to add', variant: 'destructive' });
    }
  });

  const scrollToNext = () => {
    if (scrollRef.current && ranks && currentIndex < ranks.length - 1) {
      const cardWidth = scrollRef.current.children[0]?.clientWidth || 280;
      scrollRef.current.scrollBy({ left: cardWidth + 12, behavior: 'smooth' });
      setCurrentIndex(prev => Math.min(prev + 1, ranks.length - 1));
    }
  };

  const scrollToPrev = () => {
    if (scrollRef.current && currentIndex > 0) {
      const cardWidth = scrollRef.current.children[0]?.clientWidth || 280;
      scrollRef.current.scrollBy({ left: -(cardWidth + 12), behavior: 'smooth' });
      setCurrentIndex(prev => Math.max(prev - 1, 0));
    }
  };

  const handleScroll = () => {
    if (scrollRef.current && ranks) {
      const cardWidth = scrollRef.current.children[0]?.clientWidth || 280;
      const scrollLeft = scrollRef.current.scrollLeft;
      const newIndex = Math.round(scrollLeft / (cardWidth + 12));
      setCurrentIndex(Math.min(Math.max(newIndex, 0), ranks.length - 1));
    }
  };

  const toggleExpanded = (rankId: string) => {
    setExpandedRanks(prev => ({
      ...prev,
      [rankId]: !prev[rankId]
    }));
  };

  useEffect(() => {
    const updateHeight = () => {
      const el = slideRefs.current[currentIndex];
      if (el) setContainerHeight(el.offsetHeight);
    };
    updateHeight();
    const el = slideRefs.current[currentIndex];
    if (!el) return;
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [currentIndex, ranks, expandedRanks, showComments, submittedRankIds, addingToRank]);

  if (isLoading) {
    return (
      <div className="bg-white border border-gray-100 shadow rounded-2xl p-5">
        <div className="flex items-center justify-center py-6">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
        </div>
      </div>
    );
  }

  if (!blocksReady || !ranks || ranks.length === 0) {
    return null;
  }

  return (
    <>
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 overflow-hidden relative">
        {/* Carousel header: matches Cast Your Vote */}
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600">
              <BarChart3 className="h-4 w-4 text-white" />
            </div>
            <p className="text-sm font-semibold text-gray-900">Debate the Rank</p>
          </div>

          {ranks.length > 1 && (
            <div className="flex items-center gap-1.5">
              {currentIndex > 0 && (
                <button
                  type="button"
                  onClick={scrollToPrev}
                  aria-label="Previous rank"
                  className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200"
                >
                  <ChevronLeft className="w-4 h-4 text-gray-600" />
                </button>
              )}
              <span className="text-xs text-gray-400 font-medium tabular-nums">
                {currentIndex + 1}/{ranks.length}
              </span>
              {currentIndex < ranks.length - 1 && (
                <button
                  type="button"
                  onClick={scrollToNext}
                  aria-label="Next rank"
                  className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200"
                >
                  <ChevronRight className="w-4 h-4 text-gray-600" />
                </button>
              )}
            </div>
          )}
        </div>

        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex items-start gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide snap-x snap-mandatory -mx-1 px-1 transition-[height] duration-200"
          style={containerHeight ? { height: `${containerHeight}px` } : undefined}
        >
      {ranks.map((rank, slideIdx) => {
        const isVotingExpanded = expandedVoting[rank.id];
        const isExpanded = expandedRanks[rank.id];
        const currentItems = localRankings[rank.id] || rank.items;
        const displayItems = isExpanded ? currentItems : currentItems.slice(0, 5);
        const previewItems = currentItems.slice(0, 2);
        const hiddenCount = currentItems.length - previewItems.length;

        return (
          <div
            key={rank.id}
            ref={(el) => { slideRefs.current[slideIdx] = el; }}
            className="flex-shrink-0 w-full snap-center"
          >
            <div>
              <h3 className="mb-1 text-[18px] font-semibold leading-snug text-gray-900">{rank.title}</h3>
              <p className="mb-3 text-[11px] font-medium text-gray-400">By {rank.creatorName}</p>
            </div>

              {/* ── DRAG & RANK VIEW ── always visible */}
              <div className="mb-2">
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50 rounded-lg px-2.5 py-1.5 mb-3">
                  <GripVertical size={11} />
                  Drag to reorder — saves automatically
                </div>
                <DragDropContext onDragEnd={(result) => handleDragEnd(rank.id, result)}>
                  <Droppable droppableId={`carousel-rank-${rank.id}`}>
                    {(provided) => (
                      <div {...provided.droppableProps} ref={provided.innerRef} className="space-y-1.5">
                        {displayItems.map((item, index) => (
                          <Draggable key={item.id} draggableId={`${rank.id}-${item.id}`} index={index}>
                            {(provided, snapshot) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                className={`flex items-center gap-2.5 py-2 px-2 rounded-xl border transition-colors ${
                                  snapshot.isDragging
                                    ? 'bg-emerald-50 border-emerald-200 shadow-md'
                                    : 'bg-gray-50 border-transparent'
                                }`}
                              >
                                <div {...provided.dragHandleProps} className="text-gray-300 hover:text-emerald-500 cursor-grab active:cursor-grabbing flex-shrink-0">
                                  <GripVertical size={14} />
                                </div>
                                <span className={`w-6 h-6 flex items-center justify-center text-[11px] font-bold text-white rounded flex-shrink-0 ${
                                  index === 0 ? 'bg-emerald-700' :
                                  index === 1 ? 'bg-emerald-600' :
                                  index === 2 ? 'bg-emerald-500' :
                                  'bg-emerald-400'
                                }`}>{index + 1}</span>
                                {item.image_url && (
                                  <img src={item.image_url} alt={item.title} className="w-8 h-11 rounded object-cover flex-shrink-0" />
                                )}
                                <span className="text-gray-900 font-medium text-sm truncate flex-1">{item.title}</span>
                                <VoteCount upCount={item.up_vote_count || 0} downCount={item.down_vote_count || 0} />
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </DragDropContext>

                {/* See all / See less */}
                {currentItems.length > 5 && (
                  <button
                    onClick={() => setExpandedRanks(prev => ({ ...prev, [rank.id]: !prev[rank.id] }))}
                    className="w-full text-center text-sm text-emerald-700 font-medium py-2.5 mt-1"
                  >
                    {isExpanded ? '↑ Show less' : `See all ${currentItems.length} →`}
                  </button>
                )}

                {/* Submit */}
                <div className="pt-2 pb-1">
                  <button
                    onClick={() => submitMutation.mutate({ rankId: rank.id, items: currentItems })}
                    disabled={submitMutation.isPending}
                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 transition-colors font-medium disabled:opacity-60"
                  >
                    {submitMutation.isPending ? (
                      <><Loader2 size={11} className="animate-spin" /> Saving...</>
                    ) : submittedRankIds.has(rank.id) ? (
                      <><Check size={11} /> Re-submit Ranking</>
                    ) : (
                      <><Check size={11} /> Submit My Ranking</>
                    )}
                  </button>
                </div>
              </div>

              {/* Always-visible footer: like + debate + rank pill */}
              <div className="pt-2.5 border-t border-gray-100 flex items-center gap-4">
                {(() => {
                  const socialPostId = rankToSocialPost.current[rank.id];
                  const isLiked = socialPostId ? likedPosts.has(socialPostId) : false;
                  const count = likeCounts[rank.id] ?? (rank.likesCount || 0);
                  return (
                    <button
                      onClick={() => handleLike(rank.id)}
                      className="flex items-center gap-1.5 text-gray-400 hover:text-red-400 transition-colors"
                    >
                      <Heart size={15} className={isLiked ? 'text-red-400 fill-red-400' : ''} />
                      <span className="text-xs font-medium text-gray-500">{count}</span>
                    </button>
                  );
                })()}
                <button
                  onClick={() => toggleComments(rank.id)}
                  className="flex items-center gap-1.5 text-gray-400 hover:text-emerald-600 transition-colors"
                >
                  <MessageCircle size={15} />
                  <span className="text-xs font-medium text-gray-500">
                    {showComments[rank.id] ? 'Hide' : 'Debate'}
                    {(rankComments[rank.id]?.length || 0) > 0 ? ` · ${rankComments[rank.id].length}` : ''}
                  </span>
                </button>
                <div className="ml-auto">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-100 text-emerald-700 text-[10px] font-semibold rounded-full uppercase tracking-wide">
                    <BarChart3 size={9} />
                    Rank
                  </span>
                </div>
              </div>

              {/* Comments */}
              {showComments[rank.id] && (
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <div className="flex items-center gap-2 mb-3">
                    <Input
                      placeholder="Share your take..."
                      value={commentInputs[rank.id] || ''}
                      onChange={(e) => setCommentInputs(prev => ({ ...prev, [rank.id]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handlePostComment(rank.id);
                        }
                      }}
                      className="flex-1 h-8 text-sm rounded-full bg-gray-50 border-gray-200 text-gray-900"
                    />
                    <Button
                      size="sm"
                      onClick={() => handlePostComment(rank.id)}
                      disabled={!commentInputs[rank.id]?.trim() || commentMutation.isPending}
                      className="h-8 w-8 p-0 rounded-full bg-teal-500 hover:bg-teal-600"
                    >
                      <Send size={14} />
                    </Button>
                  </div>
                  
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {(rankComments[rank.id] || []).length === 0 ? (
                      <p className="text-gray-400 text-xs text-center py-2">No comments yet. Be the first to debate!</p>
                    ) : (
                      (rankComments[rank.id] || []).map((comment) => (
                        <div key={comment.id} className="flex gap-2">
                          <div className="w-6 h-6 rounded-full bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center flex-shrink-0">
                            {comment.user?.avatar ? (
                              <img src={comment.user.avatar} alt="" className="w-6 h-6 rounded-full object-cover" />
                            ) : (
                              <span className="text-white text-[10px] font-medium">
                                {(comment.user?.display_name || comment.user?.user_name || 'U')[0].toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-xs font-medium text-gray-900 truncate">
                                {comment.user?.display_name || comment.user?.user_name || 'User'}
                              </span>
                              <span className="text-[10px] text-gray-400">{formatTimeAgo(comment.created_at)}</span>
                            </div>
                            <p className="text-xs text-gray-700 break-words">{comment.content}</p>
                          </div>
                          {user?.id !== comment.user_id && (
                            <button
                              onClick={() => setReportCommentTarget({ id: comment.id, userId: comment.user_id, userName: comment.user?.display_name || comment.user?.user_name || 'User' })}
                              className="text-gray-400 hover:text-red-400 transition-colors flex-shrink-0 mt-0.5"
                              title="Report comment"
                            >
                              <Flag size={11} />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        </div>
      </div>
      <ReportSheet
        isOpen={!!reportCommentTarget}
        onClose={() => setReportCommentTarget(null)}
        contentType="comment"
        contentId={reportCommentTarget?.id || ''}
        reportedUserId={reportCommentTarget?.userId}
        reportedUserName={reportCommentTarget?.userName}
      />
    </>
  );
}
