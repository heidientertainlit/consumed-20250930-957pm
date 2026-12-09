import { useState, useRef, useEffect, useMemo } from 'react';
import { Link } from 'wouter';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/hooks/use-toast';
import { trackEvent } from '@/lib/posthog';
import { BarChart3, Loader2, ChevronLeft, ChevronRight, Users, Check, Search, Plus, X, Vote } from 'lucide-react';
import { incrementActivityCount } from '@/components/dna-survey-nudge';

function normalizeCategory(cat: string | null | undefined): string {
  if (!cat) return 'Other';
  const lower = cat.toLowerCase().trim();
  if (lower === 'movies' || lower === 'movie') return 'Movies';
  if (lower === 'tv' || lower === 'tv shows' || lower === 'tv-show' || lower === 'tv show' ||
      lower === 'reality' || lower === 'reality tv' || lower === 'reality-tv' ||
      lower === 'tv / reality' || lower === 'tv/reality') return 'TV';
  if (lower === 'music') return 'Music';
  if (lower === 'podcasts' || lower === 'podcast') return 'Podcasts';
  if (lower === 'gaming' || lower === 'games' || lower === 'game' || lower === 'video games') return 'Gaming';
  if (lower === 'sports' || lower === 'sport') return 'Sports';
  if (lower === 'books' || lower === 'book') return 'Books';
  if (lower === 'pop culture') return 'Pop Culture';
  return cat;
}

function shuffleArray<T>(array: T[], seed: number): T[] {
  const shuffled = [...array];
  let currentSeed = seed;
  for (let i = shuffled.length - 1; i > 0; i--) {
    currentSeed = (currentSeed * 9301 + 49297) % 233280;
    const j = Math.floor((currentSeed / 233280) * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

interface PollItem {
  id: string;
  title: string;
  options: string[];
  category?: string;
  pointsReward: number;
  origin_type?: string;
  origin_user_id?: string;
  creatorName?: string;
  creatorAvatar?: string;
}

interface PollsCarouselProps {
  expanded?: boolean;
  category?: string;
  /** When set, only show polls tagged to this media item (media detail) */
  mediaFilter?: { externalId?: string; externalSource?: string; mediaTitle?: string };
  /** When set, render only the single poll at this index (for inline interleaving in media chatter) */
  pollIndex?: number;
}

export function PollsCarousel({ expanded = false, category, mediaFilter, pollIndex }: PollsCarouselProps) {
  const { session, user } = useAuth();
  const { toast } = useToast();
  const scrollRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [containerHeight, setContainerHeight] = useState<number | undefined>(undefined);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<Record<string, string>>({});
  const [votedPolls, setVotedPolls] = useState<Record<string, { vote: string; stats: Record<string, number> }>>({});
  const [votedLoaded, setVotedLoaded] = useState(false);
  const [lockedOrder, setLockedOrder] = useState<PollItem[] | null>(null);
  const [otherSearchOpen, setOtherSearchOpen] = useState<Record<string, boolean>>({});
  const [otherSearchQuery, setOtherSearchQuery] = useState<Record<string, string>>({});
  const [otherSearchResults, setOtherSearchResults] = useState<Record<string, any[]>>({});
  const [isSearching, setIsSearching] = useState<Record<string, boolean>>({});

  const { data, isLoading, isError } = useQuery({
    queryKey: ['polls-carousel', user?.id, mediaFilter?.externalSource, mediaFilter?.externalId, mediaFilter?.mediaTitle],
    queryFn: async () => {
      const now = new Date().toISOString();
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }); // YYYY-MM-DD Pacific Time

      // Media-scoped mode: only polls tagged to a specific title (media detail Play tab)
      if (mediaFilter) {
        // Stamp baseline template polls for this title first so the tab is never empty
        if (mediaFilter.externalId && mediaFilter.externalSource && mediaFilter.mediaTitle) {
          try {
            const { error: ensureErr } = await supabase.functions.invoke('ensure-media-polls', {
              body: {
                external_id: mediaFilter.externalId,
                external_source: mediaFilter.externalSource,
                title: mediaFilter.mediaTitle,
              },
            });
            if (ensureErr) console.error('ensure-media-polls failed:', ensureErr);
          } catch (e) {
            console.error('ensure-media-polls failed:', e);
          }
        }
        const seen = new Set<string>();
        const merged: any[] = [];
        if (mediaFilter.externalId && mediaFilter.externalSource) {
          const { data: byId } = await supabase
            .from('prediction_pools')
            .select('*')
            .eq('type', 'vote')
            .eq('status', 'open')
            .eq('media_external_id', mediaFilter.externalId)
            .eq('media_external_source', mediaFilter.externalSource)
            .or(`publish_at.is.null,publish_at.lte.${now}`)
            .order('created_at', { ascending: false })
            .limit(50);
          for (const pool of byId || []) {
            if (!seen.has(pool.id)) { seen.add(pool.id); merged.push(pool); }
          }
        }
        if (mediaFilter.mediaTitle?.trim()) {
          const { data: byTitle } = await supabase
            .from('prediction_pools')
            .select('*')
            .eq('type', 'vote')
            .eq('status', 'open')
            .ilike('media_title', mediaFilter.mediaTitle.trim().replace(/[%_]/g, '\\$&'))
            .or(`publish_at.is.null,publish_at.lte.${now}`)
            .order('created_at', { ascending: false })
            .limit(50);
          for (const pool of byTitle || []) {
            if (!seen.has(pool.id)) { seen.add(pool.id); merged.push(pool); }
          }
        }
        const items: PollItem[] = merged.map(pool => ({
          id: pool.id,
          title: pool.title,
          options: Array.isArray(pool.options) ? pool.options.filter((o: any) => typeof o === 'string') : [],
          category: normalizeCategory(pool.category),
          pointsReward: pool.points_reward || 2,
          origin_type: pool.origin_type || undefined,
          origin_user_id: pool.origin_user_id || undefined,
        })).filter(item => item.options.length > 0);
        return items;
      }

      const { data: pools, error } = await supabase
        .from('prediction_pools')
        .select('*')
        .eq('type', 'vote')
        .eq('status', 'open')
        .is('partner_tag', null)
        .is('play_context', null)
        .or(`publish_at.is.null,publish_at.lte.${now}`)
        .or(`featured_date.is.null,featured_date.lt.${today}`)
        .order('created_at', { ascending: false })
        .limit(500);
      
      if (error) throw error;
      
      // Keep all non-user polls here; feed carousels exclude already-voted polls once user votes load in computeOrder
      const unvotedPools = (pools || []).filter(pool => pool.origin_type !== 'user');
      
      const uniqueTitles = new Map<string, any>();
      for (const pool of unvotedPools) {
        if (!uniqueTitles.has(pool.title)) {
          uniqueTitles.set(pool.title, pool);
        }
      }
      
      const poolsList = Array.from(uniqueTitles.values());
      
      const userCreatorIds = [...new Set(poolsList.filter(p => p.origin_type === 'user' && p.origin_user_id).map(p => p.origin_user_id))];
      let creatorMap = new Map<string, { display_name: string; avatar: string; user_name: string }>();
      if (userCreatorIds.length > 0) {
        const { data: creators } = await supabase
          .from('public_user_profiles')
          .select('id, display_name, avatar, user_name')
          .in('id', userCreatorIds);
        if (creators) {
          creatorMap = new Map(creators.map(c => [c.id, c]));
        }
      }
      
      const items: PollItem[] = poolsList.map(pool => {
        const creator = pool.origin_user_id ? creatorMap.get(pool.origin_user_id) : null;
        return {
          id: pool.id,
          title: pool.title,
          options: Array.isArray(pool.options) ? pool.options.filter((o: any) => typeof o === 'string') : [],
          category: normalizeCategory(pool.category),
          pointsReward: pool.points_reward || 2,
          origin_type: pool.origin_type || undefined,
          origin_user_id: pool.origin_user_id || undefined,
          creatorName: creator?.display_name || creator?.user_name || undefined,
          creatorAvatar: creator?.avatar || undefined,
        };
      }).filter(item => item.options.length > 0);
      
      return items;
    },
    enabled: !!session?.access_token,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    setVotedLoaded(false);
    setLockedOrder(null);

    const computeOrder = (votedState: Record<string, any>, items: PollItem[]) => {
      const knownCats = ['movies', 'tv', 'books', 'music', 'sports', 'podcasts', 'games'];
      const catFiltered = category
        ? category.toLowerCase() === 'other'
          ? items.filter(p => !p.category || !knownCats.includes(p.category.toLowerCase()))
          : items.filter(p => p.category?.toLowerCase() === category.toLowerCase())
        : items;
      const catOffset = category ? category.charCodeAt(0) : 0;
      const shuffled = shuffleArray(catFiltered, sessionSeed + catOffset);
      const unvoted = shuffled.filter(p => !votedState[p.id]);
      if (mediaFilter) {
        return [
          ...unvoted,
          ...shuffled.filter(p => !!votedState[p.id]),
        ];
      }
      return unvoted;
    };

    const loadVoted = async () => {
      if (!user?.id || !data || data.length === 0) {
        setLockedOrder(computeOrder({}, data || []));
        setVotedLoaded(true);
        return;
      }

      // Query 1: get this user's votes for displayed polls
      const { data: predictions } = await supabase
        .from('user_predictions')
        .select('pool_id, prediction')
        .eq('user_id', user.id)
        .in('pool_id', data.map(p => p.id));

      if (!predictions || predictions.length === 0) {
        setLockedOrder(computeOrder({}, data));
        setVotedLoaded(true);
        return;
      }

      // Query 2: batch-fetch all votes for every voted poll in one go
      const votedPoolIds = [...new Set(predictions.map(p => p.pool_id))];
      const { data: allVotes } = await supabase
        .from('user_predictions')
        .select('pool_id, prediction')
        .in('pool_id', votedPoolIds);

      // Build stats client-side — no more per-poll queries
      const votesByPool: Record<string, string[]> = {};
      for (const v of allVotes || []) {
        if (!votesByPool[v.pool_id]) votesByPool[v.pool_id] = [];
        votesByPool[v.pool_id].push(v.prediction);
      }

      const voted: Record<string, { vote: string; stats: Record<string, number> }> = {};
      for (const p of predictions) {
        const poll = data.find(item => item.id === p.pool_id);
        if (!poll) continue;
        const poolVotes = votesByPool[p.pool_id] || [];
        const total = poolVotes.length || 1;
        const stats: Record<string, number> = {};
        for (const opt of poll.options) {
          stats[opt] = Math.round((poolVotes.filter(v => v === opt).length / total) * 100);
        }
        const otherCount = poolVotes.filter(v => v === 'Other').length;
        if (otherCount > 0) stats['Other'] = Math.round((otherCount / total) * 100);
        voted[p.pool_id] = { vote: p.prediction, stats };
      }

      setVotedPolls(voted);
      setLockedOrder(computeOrder(voted, data));
      setVotedLoaded(true);
    };

    loadVoted();
  }, [data, user?.id]);

  const voteMutation = useMutation({
    mutationFn: async ({ pollId, vote, pointsReward, otherPickMetadata }: { pollId: string; vote: string; pointsReward: number; otherPickMetadata?: any }) => {
      if (!user?.id) throw new Error('Not logged in');
      
      const { data: existing } = await supabase
        .from('user_predictions')
        .select('id')
        .eq('user_id', user.id)
        .eq('pool_id', pollId)
        .single();
      
      if (existing) throw new Error('Already voted');
      
      const insertData: any = {
        user_id: user.id,
        pool_id: pollId,
        prediction: vote,
        points_earned: pointsReward
      };
      
      let { error } = await supabase
        .from('user_predictions')
        .insert(insertData);
      
      if (!error && otherPickMetadata) {
        const { error: updateError } = await supabase
          .from('user_predictions')
          .update({ other_pick_metadata: otherPickMetadata })
          .eq('user_id', user.id)
          .eq('pool_id', pollId);
        if (updateError) {
          console.log('Note: other_pick_metadata column not available yet, skipping metadata storage');
        }
      }
      
      if (error) throw error;
      
      // Poll participation points tracked via user_predictions.points_earned (leaderboard reads that directly)
      
      const poll = data?.find(p => p.id === pollId);
      const { data: allVotes } = await supabase
        .from('user_predictions')
        .select('prediction')
        .eq('pool_id', pollId);
      
      const total = allVotes?.length || 1;
      const stats: Record<string, number> = {};
      for (const opt of poll?.options || []) {
        const count = allVotes?.filter(v => v.prediction === opt).length || 0;
        stats[opt] = Math.round((count / total) * 100);
      }
      const otherCount = allVotes?.filter(v => v.prediction === 'Other').length || 0;
      if (otherCount > 0) {
        stats['Other'] = Math.round((otherCount / total) * 100);
      }
      
      return { pollId, vote, stats, points: pointsReward };
    },
    onSuccess: (result) => {
      setVotedPolls(prev => ({
        ...prev,
        [result.pollId]: { vote: result.vote, stats: result.stats }
      }));
      
      incrementActivityCount();
      trackEvent('poll_voted', { poll_id: result.pollId, points_earned: result.points });
    },
    onError: (error: Error) => {
      toast({
        title: 'Already Voted',
        description: error.message,
        variant: 'destructive'
      });
    }
  });

  const scrollToNext = () => {
    if (scrollRef.current && data && currentIndex < data.length - 1) {
      const cardWidth = scrollRef.current.children[0]?.clientWidth || 280;
      scrollRef.current.scrollBy({ left: cardWidth + 12, behavior: 'smooth' });
      setCurrentIndex(prev => Math.min(prev + 1, data.length - 1));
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
    if (scrollRef.current && data) {
      const cardWidth = scrollRef.current.children[0]?.clientWidth || 280;
      const scrollLeft = scrollRef.current.scrollLeft;
      const newIndex = Math.round(scrollLeft / (cardWidth + 12));
      setCurrentIndex(Math.min(Math.max(newIndex, 0), data.length - 1));
    }
  };

  const handleVote = (poll: PollItem) => {
    const vote = selectedOption[poll.id];
    if (!vote) return;
    
    voteMutation.mutate({
      pollId: poll.id,
      vote,
      pointsReward: poll.pointsReward
    });
  };

  const handleSelectAndVote = (poll: PollItem, option: string) => {
    setSelectedOption(prev => ({ ...prev, [poll.id]: option }));
    voteMutation.mutate({
      pollId: poll.id,
      vote: option,
      pointsReward: poll.pointsReward
    });
  };

  const handleOtherSearch = async (pollId: string, query: string) => {
    if (!query.trim() || !session?.access_token) return;
    
    setIsSearching(prev => ({ ...prev, [pollId]: true }));
    
    try {
      const response = await fetch(
        'https://mahpgcogwpawvviapqza.supabase.co/functions/v1/media-search',
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ query: query.trim() }),
        }
      );
      
      if (response.ok) {
        const data = await response.json();
        const results = Array.isArray(data) ? data : (data.results || []);
        setOtherSearchResults(prev => ({ ...prev, [pollId]: results.slice(0, 5) }));
      }
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setIsSearching(prev => ({ ...prev, [pollId]: false }));
    }
  };

  const handleSelectOther = (poll: PollItem, media: any) => {
    setSelectedOption(prev => ({ ...prev, [poll.id]: 'Other' }));
    setOtherSearchOpen(prev => ({ ...prev, [poll.id]: false }));
    setOtherSearchQuery(prev => ({ ...prev, [poll.id]: '' }));
    setOtherSearchResults(prev => ({ ...prev, [poll.id]: [] }));
    
    voteMutation.mutate({
      pollId: poll.id,
      vote: 'Other',
      pointsReward: poll.pointsReward,
      otherPickMetadata: {
        title: media.title,
        type: media.type,
        year: media.year,
        external_id: media.external_id || media.id,
        external_source: media.external_source || media.source,
        poster_url: media.poster_url || media.image_url
      }
    });
  };

  // Generate a session-based seed that changes daily (must be before any returns)
  const sessionSeed = useMemo(() => {
    const today = new Date();
    return today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();
  }, []);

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
  }, [currentIndex, votedPolls, lockedOrder]);

  if (!session) return null;
  if (isLoading || !votedLoaded) {
    if (typeof pollIndex === 'number') return null;
    return (
      <div className="bg-white border border-gray-100 shadow rounded-2xl p-4 overflow-hidden">
        <div className="flex items-center justify-center py-4">
          <Loader2 className="w-5 h-5 animate-spin text-blue-500 opacity-40" />
        </div>
      </div>
    );
  }
  if (isError || !data || data.length === 0) return null;

  // Use the locked order (computed once at load time) so voting never causes a re-sort
  const filteredData = lockedOrder || [];
  const isSingleSlot = typeof pollIndex === 'number';
  const visiblePolls = isSingleSlot
    ? (filteredData[pollIndex] ? [filteredData[pollIndex]] : [])
    : filteredData;

  if (visiblePolls.length === 0) return null;

  return (
    <div className="relative overflow-hidden rounded-[22px] border border-gray-100 bg-white px-4 py-4 shadow sm:px-5">
      <svg
        aria-hidden="true"
        viewBox="0 0 320 220"
        fill="none"
        preserveAspectRatio="xMidYMax slice"
        className="pointer-events-none absolute -bottom-6 -right-4 h-[85%] w-[95%] select-none text-[#2563eb]/[0.065]"
      >
        <path
          d="M28 134L118 206L302 22"
          stroke="currentColor"
          strokeWidth="36"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="relative z-10 mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2563eb]">
            <Vote className="h-3.5 w-3.5 text-white" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#2563eb]">Cast Your Vote</p>
        </div>

        {!isSingleSlot && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium tabular-nums text-gray-500">{currentIndex + 1}/{visiblePolls.length}</span>
            {currentIndex < visiblePolls.length - 1 && (
              <button onClick={scrollToNext} className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200">
                <ChevronRight className="h-3.5 w-3.5 text-gray-600" />
              </button>
            )}
          </div>
        )}
      </div>

      <div ref={scrollRef} onScroll={handleScroll} style={{ height: !isSingleSlot && containerHeight ? `${containerHeight}px` : undefined }} className="relative z-10 flex items-start gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide snap-x snap-mandatory -mx-1 px-1 transition-[height] duration-300">
        {visiblePolls.map((poll) => {
          const voted = votedPolls[poll.id];
          const selected = selectedOption[poll.id];
          
          return (
            <div key={poll.id} ref={(el) => { slideRefs.current[visiblePolls.indexOf(poll)] = el; }} className="flex-shrink-0 w-full snap-center h-auto">
              <div className="flex items-start justify-between mb-1">
                {category && (
                  <p className="text-[10px] font-bold text-[#2563eb] uppercase tracking-wider">{category}</p>
                )}
                {voted && (
                  <Check size={15} className="text-green-600 ml-auto flex-shrink-0" aria-label="Voted" />
                )}
              </div>
              <h3 className="text-[#1f1633] font-semibold text-[18px] leading-snug mb-3">{poll.title}</h3>
              
              {!voted ? (
                <div className="space-y-2">
                  {poll.options.slice(0, 4).map((option, idx) => (
                    <button
                      key={idx}
                      className={`flex min-h-11 w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-[14px] font-medium leading-tight transition-colors ${
                        selected === option
                          ? 'border-[#2563eb] bg-white text-[#1f1633]'
                          : 'border-gray-200 bg-white text-[#1f1633] hover:border-[#2563eb]'
                      }`}
                      onClick={() => handleSelectAndVote(poll, option)}
                      disabled={voteMutation.isPending}
                    >
                      <span>{option}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {poll.options.slice(0, 4).map((option, idx) => {
                    const isUserVote = voted.vote === option;
                    const percentage = voted.stats[option] || 0;

                    return (
                      <div
                        key={idx}
                        className={`relative flex min-h-11 w-full items-center justify-between overflow-hidden rounded-xl border px-3.5 py-2.5 text-left text-[14px] font-medium leading-tight ${
                          isUserVote
                            ? 'border-[#1d4ed8] bg-gradient-to-r from-[#0f172a] via-[#1e3a8a] to-[#2563eb] text-white'
                            : 'border-gray-200 bg-white text-[#1f1633]'
                        }`}
                      >
                        {!isUserVote && (
                          <div
                            className="pointer-events-none absolute inset-y-0 left-0 bg-gray-100/90 transition-all duration-300"
                            style={{ width: `${percentage}%` }}
                          />
                        )}
                        <span className="relative z-10 flex items-center gap-2">
                          {isUserVote && <Check className="h-4 w-4 shrink-0 text-white" strokeWidth={2.5} />}
                          <span>{option}</span>
                        </span>
                        <span className={`relative z-10 text-[13px] font-semibold tabular-nums ${isUserVote ? 'text-white' : 'text-[#1d4ed8]'}`}>
                          {percentage}%
                        </span>
                      </div>
                    );
                  })}
                  {(voted.stats['Other'] > 0 || voted.vote === 'Other') && (
                    <div
                      className={`relative flex min-h-11 items-center justify-between overflow-hidden rounded-xl border px-3.5 py-2.5 text-[14px] font-medium ${
                        voted.vote === 'Other'
                          ? 'border-[#1d4ed8] bg-gradient-to-r from-[#0f172a] via-[#1e3a8a] to-[#2563eb] text-white'
                          : 'border-gray-200 bg-white text-[#1f1633]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {voted.vote === 'Other' && <Check className="h-4 w-4 text-white" />}
                        <span>Other</span>
                      </div>
                      <span className={`text-[13px] font-semibold tabular-nums ${voted.vote === 'Other' ? 'text-white' : 'text-[#1d4ed8]'}`}>{voted.stats['Other'] || 0}%</span>
                    </div>
                  )}
                  {!isSingleSlot && currentIndex < filteredData.length - 1 && (
                    <button
                      onClick={scrollToNext}
                      className="mt-1.5 w-full rounded-full bg-gradient-to-r from-[#1d4ed8] to-[#2563eb] py-2.5 text-sm font-semibold text-white transition hover:brightness-105 active:scale-[0.99]"
                    >
                      Next question
                    </button>
                  )}
                </div>
              )}
              <div className="mt-3 flex items-center justify-between">
                {!voted && !isSingleSlot ? (
                  <button
                    onClick={scrollToNext}
                    className="text-xs font-medium text-[#2563eb] transition-colors hover:text-[#1d4ed8]"
                  >
                    Skip &gt;
                  </button>
                ) : <div />}
                <div className="inline-flex items-center rounded-full bg-green-50 px-2.5 py-0.5 text-[11px] font-bold text-green-600">
                  +{poll.pointsReward} pts
                </div>
              </div>
            </div>
          );
        })}
      </div>
      
      {!category && (
        <Link href="/play">
          <div className="flex items-center justify-center gap-1.5 mt-2 pt-2 border-t border-gray-200 cursor-pointer hover:opacity-80">
            <BarChart3 className="w-3.5 h-3.5 text-blue-600" />
            <span className="text-xs text-blue-600 font-medium">See all polls</span>
          </div>
        </Link>
      )}

      {voteMutation.isPending && (
        <div className="absolute inset-0 bg-white/80 flex items-center justify-center rounded-2xl">
          <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
        </div>
      )}
    </div>
  );
}
