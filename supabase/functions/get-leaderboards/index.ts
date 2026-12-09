import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'Pragma': 'no-cache'
};

interface LeaderboardEntry {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  score: number;
  rank: number;
  detail?: string;
}

serve(async (req) => {
  const BUILD_VERSION = '2025-12-08-new-categories';
  console.info('🚀 get-leaderboards BUILD:', BUILD_VERSION);
  
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get('category') || 'all';
    const scope = searchParams.get('scope') || 'global';
    const period = searchParams.get('period') || 'all_time';
    const limit = parseInt(searchParams.get('limit') || '10');

    const supabaseAuth = createClient(
      Deno.env.get('SUPABASE_URL') ?? '', 
      Deno.env.get('SUPABASE_ANON_KEY') ?? '', 
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization') || '' }
        }
      }
    );

    const { data: { user }, error: userError } = await supabaseAuth.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '', 
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Get current app user
    let { data: appUser } = await supabase
      .from('users')
      .select('id')
      .eq('id', user.id)
      .single();

    if (!appUser) {
      return new Response(JSON.stringify({ error: 'User not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Get friends list for scope filtering (bidirectional)
    let friendIds: string[] = [];
    if (scope === 'friends') {
      // Get friends where current user initiated
      const { data: outboundFriends } = await supabase
        .from('friends')
        .select('friend_id')
        .eq('user_id', appUser.id)
        .eq('status', 'accepted');
      
      // Get friends where other user initiated
      const { data: inboundFriends } = await supabase
        .from('friends')
        .select('user_id')
        .eq('friend_id', appUser.id)
        .eq('status', 'accepted');
      
      const outboundIds = (outboundFriends || []).map(f => f.friend_id);
      const inboundIds = (inboundFriends || []).map(f => f.user_id);
      
      // Combine and deduplicate
      friendIds = [...new Set([...outboundIds, ...inboundIds, appUser.id])];
    }

    // Get all users for name mapping (include first_name, last_name for proper display names)
    const { data: allUsers } = await supabase
      .from('public_user_profiles')
      .select('id, user_name, display_name, first_name, last_name, avatar');
    
    const userMap: Record<string, { username: string; display_name: string; avatar_url: string | null }> = {};
    (allUsers || []).forEach((u: any) => {
      // Build display name similar to profile page: first_name + last_name, then fallback to display_name, then user_name
      let displayName = 'Unknown';
      if (u.first_name && u.last_name) {
        displayName = `${u.first_name} ${u.last_name}`.trim();
      } else if (u.first_name) {
        displayName = u.first_name;
      } else if (u.display_name) {
        displayName = u.display_name;
      } else if (u.user_name) {
        displayName = u.user_name;
      }
      
      userMap[u.id] = { 
        username: u.user_name || 'unknown', 
        display_name: displayName,
        avatar_url: u.avatar || null,
      };
    });

    // Date filter for period
    let dateFilter: string | null = null;
    const now = new Date();
    if (period === 'weekly') {
      dateFilter = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    } else if (period === 'monthly') {
      dateFilter = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
    }

    const results: Record<string, LeaderboardEntry[]> = {};

    // Helper to format leaderboard entries
    const formatEntries = (entries: { user_id: string; score: number; detail?: string }[]): LeaderboardEntry[] => {
      let filtered = entries;
      if (scope === 'friends' && friendIds.length > 0) {
        filtered = entries.filter(e => friendIds.includes(e.user_id));
      }
      return filtered
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((e, i) => ({
          user_id: e.user_id,
          username: userMap[e.user_id]?.username || 'unknown',
          display_name: userMap[e.user_id]?.display_name || 'Unknown',
          avatar_url: userMap[e.user_id]?.avatar_url || null,
          score: e.score,
          rank: i + 1,
          detail: e.detail
        }));
    };

    // 1. OVERALL ENGAGEMENT - posts + likes received + comments received + likes given + comments given
    if (category === 'all' || category === 'overall') {
      const engagementMap: Record<string, number> = {};
      // Conversation-focused sub-boards (feed + rooms)
      const topTakesMap: Record<string, number> = {};        // likes/agrees received on posts
      const convoStartersMap: Record<string, number> = {};   // replies received on posts
      const commentersMap: Record<string, number> = {};      // comments/replies given
      const roomRegularsMap: Record<string, number> = {};    // room takes + room replies
      
      // Posts created (10 points each + bonus for engagement received)
      const { data: posts } = await supabase
        .from('social_posts')
        .select('id, user_id, likes_count, comments_count, created_at, media_external_id, media_external_source')
        .gte('created_at', dateFilter || '1970-01-01');

      (posts || []).forEach((p: any) => {
        const userId = p.user_id;
        const score = 10 + (p.likes_count || 0) * 2 + (p.comments_count || 0) * 3;
        engagementMap[userId] = (engagementMap[userId] || 0) + score;
        if (p.likes_count) topTakesMap[userId] = (topTakesMap[userId] || 0) + p.likes_count;
        if (p.comments_count) convoStartersMap[userId] = (convoStartersMap[userId] || 0) + p.comments_count;
      });

      // Likes given (2 points each)
      const { data: likesGiven } = await supabase
        .from('social_post_likes')
        .select('user_id, social_post_id, created_at')
        .gte('created_at', dateFilter || '1970-01-01');
      
      (likesGiven || []).forEach((like: any) => {
        engagementMap[like.user_id] = (engagementMap[like.user_id] || 0) + 2;
      });

      // Comments made (5 points each)
      const { data: commentsMade } = await supabase
        .from('social_post_comments')
        .select('user_id, social_post_id, created_at')
        .gte('created_at', dateFilter || '1970-01-01');
      
      (commentsMade || []).forEach((comment: any) => {
        engagementMap[comment.user_id] = (engagementMap[comment.user_id] || 0) + 5;
        commentersMap[comment.user_id] = (commentersMap[comment.user_id] || 0) + 1;
      });

      // Prediction pool participation (from user_predictions)
      const { data: allPredictions } = await supabase
        .from('user_predictions')
        .select('user_id, created_at')
        .gte('created_at', dateFilter || '1970-01-01');
      
      (allPredictions || []).forEach((pred: any) => {
        engagementMap[pred.user_id] = (engagementMap[pred.user_id] || 0) + 5;
      });

      // Room takes posted (10 points each + bonus for agrees/replies received)
      const { data: roomTakes } = await supabase
        .from('room_takes')
        .select('user_id, upvotes, reply_count, created_at')
        .gte('created_at', dateFilter || '1970-01-01');

      (roomTakes || []).forEach((t: any) => {
        const score = 10 + (t.upvotes || 0) * 2 + (t.reply_count || 0) * 3;
        engagementMap[t.user_id] = (engagementMap[t.user_id] || 0) + score;
        if (t.upvotes) topTakesMap[t.user_id] = (topTakesMap[t.user_id] || 0) + t.upvotes;
        if (t.reply_count) convoStartersMap[t.user_id] = (convoStartersMap[t.user_id] || 0) + t.reply_count;
        roomRegularsMap[t.user_id] = (roomRegularsMap[t.user_id] || 0) + 1;
      });

      // Room replies made (5 points each)
      const { data: roomReplies } = await supabase
        .from('room_take_replies')
        .select('user_id, created_at')
        .gte('created_at', dateFilter || '1970-01-01');

      (roomReplies || []).forEach((r: any) => {
        engagementMap[r.user_id] = (engagementMap[r.user_id] || 0) + 5;
        commentersMap[r.user_id] = (commentersMap[r.user_id] || 0) + 1;
        roomRegularsMap[r.user_id] = (roomRegularsMap[r.user_id] || 0) + 1;
      });

      // Rank creation (10 points each)
      const { data: ranks } = await supabase
        .from('ranks')
        .select('user_id, created_at')
        .gte('created_at', dateFilter || '1970-01-01');
      
      (ranks || []).forEach((rank: any) => {
        engagementMap[rank.user_id] = (engagementMap[rank.user_id] || 0) + 10;
      });

      // ── TOP ENGAGERS BY GENRE ──
      // Attribute the same engagement scoring to the canonical genre(s) of the
      // media each post is about (via the media_genres cache).
      try {
        const mediaPosts = (posts || []).filter((p: any) => p.media_external_id && p.media_external_source);
        const extIds = [...new Set(mediaPosts.map((p: any) => p.media_external_id))];
        const genreByMedia: Record<string, string[]> = {};
        for (let i = 0; i < extIds.length; i += 200) {
          const { data: genreRows } = await supabase
            .from('media_genres')
            .select('external_source, external_id, canonical_genres')
            .in('external_id', extIds.slice(i, i + 200));
          for (const g of genreRows || []) {
            genreByMedia[`${g.external_source}::${g.external_id}`] = g.canonical_genres || [];
          }
        }
        const postGenres: Record<string, string[]> = {};
        const genreMap: Record<string, Record<string, number>> = {};
        const bump = (genre: string, userId: string, pts: number) => {
          if (!genreMap[genre]) genreMap[genre] = {};
          genreMap[genre][userId] = (genreMap[genre][userId] || 0) + pts;
        };
        for (const p of mediaPosts) {
          const genres = genreByMedia[`${p.media_external_source}::${p.media_external_id}`] || [];
          if (genres.length === 0) continue;
          postGenres[p.id] = genres;
          const score = 10 + (p.likes_count || 0) * 2 + (p.comments_count || 0) * 3;
          for (const g of genres) bump(g, p.user_id, score);
        }
        for (const like of likesGiven || []) {
          for (const g of postGenres[like.social_post_id] || []) bump(g, like.user_id, 2);
        }
        for (const c of commentsMade || []) {
          for (const g of postGenres[c.social_post_id] || []) bump(g, c.user_id, 5);
        }
        const genreBoards = Object.entries(genreMap)
          .map(([genre, userScores]) => ({
            genre,
            total: Object.values(userScores).reduce((a, b) => a + b, 0),
            entries: formatEntries(Object.entries(userScores).map(([user_id, score]) => ({ user_id, score }))),
          }))
          .filter((b) => b.entries.length > 0)
          .sort((a, b) => b.total - a.total)
          .slice(0, 8)
          .map(({ genre, entries }) => ({ genre, entries }));
        (results as any).genre_engagers = genreBoards;
      } catch (e) {
        console.error('genre engagers failed:', e);
        (results as any).genre_engagers = [];
      }

      results.overall = formatEntries(
        Object.entries(engagementMap).map(([user_id, score]) => ({ user_id, score }))
      );
      results.top_takes = formatEntries(
        Object.entries(topTakesMap).map(([user_id, score]) => ({ user_id, score }))
      );
      results.conversation_starters = formatEntries(
        Object.entries(convoStartersMap).map(([user_id, score]) => ({ user_id, score }))
      );
      results.top_commenters = formatEntries(
        Object.entries(commentersMap).map(([user_id, score]) => ({ user_id, score }))
      );
      results.room_regulars = formatEntries(
        Object.entries(roomRegularsMap).map(([user_id, score]) => ({ user_id, score }))
      );
    }

    // 1b. TASTEMAKERS - organically ranked by real tastemaker_credits (no raw counts exposed publicly)
    if (category === 'all' || category === 'tastemakers') {
      const creditMap: Record<string, number> = {};
      const { data: credits } = await supabase
        .from('tastemaker_credits')
        .select('tastemaker_user_id, created_at')
        .gte('created_at', dateFilter || '1970-01-01');

      (credits || []).forEach((c: any) => {
        if (c.tastemaker_user_id && userMap[c.tastemaker_user_id]) {
          creditMap[c.tastemaker_user_id] = (creditMap[c.tastemaker_user_id] || 0) + 1;
        }
      });

      // Keep @heidiisconsumed visible as an active top poster while organic credits warm up
      const heidiEntry = Object.entries(userMap).find(
        ([, u]) => u.username?.toLowerCase() === 'heidiisconsumed'
      );
      if (heidiEntry && creditMap[heidiEntry[0]] == null) {
        creditMap[heidiEntry[0]] = 0;
      }

      results.tastemakers = formatEntries(
        Object.entries(creditMap).map(([user_id, score]) => ({ user_id, score }))
      ).map(({ score: _hiddenScore, ...rest }) => ({ ...rest, score: 0 }));
    }

    // 2. TRIVIA CHAMPIONS - users who win trivia games
    if (category === 'all' || category === 'trivia') {
      // First try: Get from trivia_user_points table directly
      const { data: triviaPoints, error: triviaPointsError } = await supabase
        .from('trivia_user_points')
        .select('user_id, total_trivia_points, correct_answers, total_answers');
      
      if (!triviaPointsError && triviaPoints && triviaPoints.length > 0) {
        results.trivia = formatEntries(
          triviaPoints.map((tp: any) => ({
            user_id: tp.user_id,
            score: tp.total_trivia_points || 0,
            detail: `${tp.correct_answers || 0}/${tp.total_answers || 0} correct`
          }))
        );
      } else {
        // Fallback: Try user_predictions with trivia pools
        const { data: triviaPools } = await supabase
          .from('prediction_pools')
          .select('id')
          .eq('type', 'trivia');
        
        const triviaPoolIds = (triviaPools || []).map(p => p.id);

        if (triviaPoolIds.length > 0) {
          const { data: predictions } = await supabase
            .from('user_predictions')
            .select('user_id, points_earned, is_winner, pool_id, created_at')
            .in('pool_id', triviaPoolIds)
            .gte('created_at', dateFilter || '1970-01-01');

          const triviaMap: Record<string, { wins: number; points: number }> = {};
          (predictions || []).forEach((p: any) => {
            if (!triviaMap[p.user_id]) {
              triviaMap[p.user_id] = { wins: 0, points: 0 };
            }
            if (p.is_winner) triviaMap[p.user_id].wins += 1;
            triviaMap[p.user_id].points += p.points_earned || 0;
          });

          results.trivia = formatEntries(
            Object.entries(triviaMap).map(([user_id, data]) => ({ 
              user_id, 
              score: data.points,
              detail: `${data.wins} wins`
            }))
          );
        } else {
          // Last fallback: Try user_points table
          const { data: userPoints } = await supabase
            .from('user_points')
            .select('user_id, trivia_points');
          
          if (userPoints && userPoints.length > 0) {
            results.trivia = formatEntries(
              userPoints.filter((up: any) => up.trivia_points > 0).map((up: any) => ({
                user_id: up.user_id,
                score: up.trivia_points || 0,
                detail: ''
              }))
            );
          } else {
            results.trivia = [];
          }
        }
      }
    }

    // 3. POLL MASTERS - users who participate in polls
    if (category === 'all' || category === 'polls') {
      const { data: pollPools } = await supabase
        .from('prediction_pools')
        .select('id')
        .eq('type', 'vote');
      
      const pollPoolIds = (pollPools || []).map(p => p.id);

      if (pollPoolIds.length > 0) {
        const { data: votes } = await supabase
          .from('user_predictions')
          .select('user_id, points_earned, pool_id, created_at')
          .in('pool_id', pollPoolIds)
          .gte('created_at', dateFilter || '1970-01-01');

        const pollMap: Record<string, { votes: number; points: number }> = {};
        (votes || []).forEach((v: any) => {
          if (!pollMap[v.user_id]) {
            pollMap[v.user_id] = { votes: 0, points: 0 };
          }
          pollMap[v.user_id].votes += 1;
          pollMap[v.user_id].points += v.points_earned || 0;
        });

        results.polls = formatEntries(
          Object.entries(pollMap).map(([user_id, data]) => ({ 
            user_id, 
            score: data.points,
            detail: `${data.votes} votes`
          }))
        );
      } else {
        results.polls = [];
      }
    }

    // 3.5. BETTING EXPERTS - users who win bets on friends' reactions
    if (category === 'all' || category === 'bets') {
      const { data: wonBets } = await supabase
        .from('bets')
        .select('user_id, points_awarded, created_at')
        .eq('status', 'won')
        .gte('created_at', dateFilter || '1970-01-01');

      const betMap: Record<string, { wins: number; points: number }> = {};
      (wonBets || []).forEach((b: any) => {
        if (!betMap[b.user_id]) {
          betMap[b.user_id] = { wins: 0, points: 0 };
        }
        betMap[b.user_id].wins += 1;
        betMap[b.user_id].points += b.points_awarded || 0;
      });

      results.bets = formatEntries(
        Object.entries(betMap).map(([user_id, data]) => ({ 
          user_id, 
          score: data.points,
          detail: `${data.wins} wins`
        }))
      );
    }

    // 4. PREDICTION PROS - users with best prediction accuracy
    if (category === 'all' || category === 'predictions') {
      const { data: predictPools } = await supabase
        .from('prediction_pools')
        .select('id')
        .eq('type', 'predict');
      
      const predictPoolIds = (predictPools || []).map(p => p.id);

      if (predictPoolIds.length > 0) {
        const { data: predictions } = await supabase
          .from('user_predictions')
          .select('user_id, points_earned, is_winner, pool_id, created_at')
          .in('pool_id', predictPoolIds)
          .gte('created_at', dateFilter || '1970-01-01');

        const predictMap: Record<string, { correct: number; total: number; points: number }> = {};
        (predictions || []).forEach((p: any) => {
          if (!predictMap[p.user_id]) {
            predictMap[p.user_id] = { correct: 0, total: 0, points: 0 };
          }
          predictMap[p.user_id].total += 1;
          if (p.is_winner) predictMap[p.user_id].correct += 1;
          predictMap[p.user_id].points += p.points_earned || 0;
        });

        results.predictions = formatEntries(
          Object.entries(predictMap).map(([user_id, data]) => {
            const accuracy = data.total > 0 ? Math.round((data.correct / data.total) * 100) : 0;
            return { 
              user_id, 
              score: data.points,
              detail: `${accuracy}% accuracy (${data.correct}/${data.total})`
            };
          })
        );
      } else {
        results.predictions = [];
      }
    }

    // 5. TOP CONSUMERS BY MEDIA TYPE
    // Calculate points from list_items (same logic as calculate-user-points)
    if (category === 'all' || category === 'consumption') {
      // Get ALL list_items with pagination (Supabase defaults to 1000 row limit)
      let allListItems: any[] = [];
      let page = 0;
      const pageSize = 1000;
      let hasMore = true;
      
      while (hasMore) {
        const { data: pageItems, error: listError } = await supabase
          .from('list_items')
          .select('user_id, media_type, notes, created_at')
          .range(page * pageSize, (page + 1) * pageSize - 1);
        
        if (listError) {
          console.error('📊 list_items page error:', listError.message);
          break;
        }
        
        if (pageItems && pageItems.length > 0) {
          allListItems = allListItems.concat(pageItems);
          page++;
          hasMore = pageItems.length === pageSize;
        } else {
          hasMore = false;
        }
      }
      
      const listItems = allListItems;
      console.log('📊 list_items total fetched:', listItems.length, 'pages:', page);

      // Point values per media type (same as calculate-user-points)
      const pointValues: Record<string, number> = {
        book: 15,
        movie: 8,
        tv: 10,
        music: 1,
        podcast: 3,
        game: 5,
        youtube: 2
      };

      // Calculate points per user per category
      const pointsMap: Record<string, { books: number; movies: number; tv: number; music: number; podcasts: number; games: number; youtube: number; reviews: number; total: number }> = {};
      
      (listItems || []).forEach((item: any) => {
        // Apply date filter if set
        if (dateFilter && item.created_at < dateFilter) {
          return;
        }
        
        if (!pointsMap[item.user_id]) {
          pointsMap[item.user_id] = { books: 0, movies: 0, tv: 0, music: 0, podcasts: 0, games: 0, youtube: 0, reviews: 0, total: 0 };
        }
        
        const mediaType = (item.media_type || '').toLowerCase();
        const pts = pointValues[mediaType] || 0;
        
        if (mediaType === 'book') pointsMap[item.user_id].books += pts;
        else if (mediaType === 'movie') pointsMap[item.user_id].movies += pts;
        else if (mediaType === 'tv') pointsMap[item.user_id].tv += pts;
        else if (mediaType === 'music') pointsMap[item.user_id].music += pts;
        else if (mediaType === 'podcast') pointsMap[item.user_id].podcasts += pts;
        else if (mediaType === 'game') pointsMap[item.user_id].games += pts;
        else if (mediaType === 'youtube') pointsMap[item.user_id].youtube += pts;
        
        // Add review points if has notes
        if (item.notes && item.notes.trim().length > 0) {
          pointsMap[item.user_id].reviews += 10;
        }
        
        pointsMap[item.user_id].total += pts;
      });

      // Add review points to total
      Object.keys(pointsMap).forEach(userId => {
        pointsMap[userId].total += pointsMap[userId].reviews;
      });
      
      // Log top users for debugging
      const topBookUsers = Object.entries(pointsMap)
        .sort((a, b) => b[1].books - a[1].books)
        .slice(0, 5)
        .map(([id, data]) => ({ 
          id: id.substring(0, 8), 
          username: userMap[id]?.username,
          bookPts: data.books,
          moviePts: data.movies,
          totalPts: data.total
        }));
      
      console.log('📊 Total list_items:', listItems?.length, 
        'Total users with points:', Object.keys(pointsMap).length,
        'Top book point users:', JSON.stringify(topBookUsers));

      // Books - show points
      results.books = formatEntries(
        Object.entries(pointsMap)
          .filter(([_, data]) => data.books > 0)
          .map(([user_id, data]) => ({ 
            user_id, 
            score: data.books,
            detail: `${data.books.toLocaleString()} pts`
          }))
      );

      // Movies - show points
      results.movies = formatEntries(
        Object.entries(pointsMap)
          .filter(([_, data]) => data.movies > 0)
          .map(([user_id, data]) => ({ 
            user_id, 
            score: data.movies,
            detail: `${data.movies.toLocaleString()} pts`
          }))
      );

      // TV Shows - show points
      results.tv = formatEntries(
        Object.entries(pointsMap)
          .filter(([_, data]) => data.tv > 0)
          .map(([user_id, data]) => ({ 
            user_id, 
            score: data.tv,
            detail: `${data.tv.toLocaleString()} pts`
          }))
      );

      // Music - show points
      results.music = formatEntries(
        Object.entries(pointsMap)
          .filter(([_, data]) => data.music > 0)
          .map(([user_id, data]) => ({ 
            user_id, 
            score: data.music,
            detail: `${data.music.toLocaleString()} pts`
          }))
      );

      // Podcasts - show points
      results.podcasts = formatEntries(
        Object.entries(pointsMap)
          .filter(([_, data]) => data.podcasts > 0)
          .map(([user_id, data]) => ({ 
            user_id, 
            score: data.podcasts,
            detail: `${data.podcasts.toLocaleString()} pts`
          }))
      );

      // Games - show points
      results.games = formatEntries(
        Object.entries(pointsMap)
          .filter(([_, data]) => data.games > 0)
          .map(([user_id, data]) => ({ 
            user_id, 
            score: data.games,
            detail: `${data.games.toLocaleString()} pts`
          }))
      );

      // YouTube - show points
      results.youtube = formatEntries(
        Object.entries(pointsMap)
          .filter(([_, data]) => data.youtube > 0)
          .map(([user_id, data]) => ({
            user_id,
            score: data.youtube,
            detail: `${data.youtube.toLocaleString()} pts`
          }))
      );

      // Total consumption - total points
      results.total_consumption = formatEntries(
        Object.entries(pointsMap)
          .filter(([_, data]) => data.total > 0)
          .map(([user_id, data]) => ({ 
            user_id, 
            score: data.total,
            detail: `${data.total.toLocaleString()} pts`
          }))
      );
    }

    return new Response(JSON.stringify({
      categories: results,
      currentUserId: appUser.id,
      scope,
      period
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('Get leaderboards error:', error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500
    });
  }
});
