import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { formatRating } from "../_shared/rating.ts";
import { isBookType, isBookSource } from "../_shared/book-cover-candidates.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { listReadScope, verifiedListViewer } from '../_shared/list-read-scope.ts';
import {
  mediaScopeToItemFields,
  mediaScopeToPostColumns,
  normalizeMediaScope,
} from '../_shared/media-scope.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0'
};

const privateUserFields = new Set([
  'email',
  'password',
  'is_admin',
  'persona_config',
  'identity_confirmed_at',
  'clash_opt_out',
  'people_discoverable',
]);

function sanitizePublicPayload(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitizePublicPayload);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !privateUserFields.has(key))
        .map(([key, nestedValue]) => [key, sanitizePublicPayload(nestedValue)])
    );
  }

  return value;
}

function feedDisplayName(profile: any): string {
  const firstName = profile?.first_name?.trim();
  const lastName = profile?.last_name?.trim();
  if (firstName && lastName) return `${firstName} ${lastName}`;
  if (firstName) return firstName;
  return profile?.display_name || profile?.user_name || 'Unknown';
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '', 
      Deno.env.get('SUPABASE_ANON_KEY') ?? '', 
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization') }
        }
      }
    );

    // Create admin client at function level for RLS-bypassing operations
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '', 
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false } }
    );

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    // GUEST MODE: if there's no authenticated user, GET requests still work
    // in a read-only "guest" mode (guest-safe content only). POST still requires auth.
    const isGuest = !user || !!userError;

    if (isGuest && req.method !== 'GET') {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    console.log(isGuest ? 'Guest request (no auth user)' : `Authenticated request for user ${user!.id}`);

    // Get or create app user (skipped entirely for guests)
    let appUser: { id: string; user_name: string } | null = null;
    let appUserError: any = null;
    if (!isGuest) {
      const result = await supabase
        .rpc('get_my_account_profile');
      const accountProfile = Array.isArray(result.data) ? result.data[0] : result.data;
      appUser = accountProfile
        ? { id: accountProfile.id, user_name: accountProfile.user_name }
        : null;
      appUserError = result.error || (!appUser ? { code: 'PGRST116' } : null);
    }

    if (appUserError && appUserError.code === 'PGRST116') {
      // User doesn't exist, create them using service role client (bypass RLS)
      console.log('Creating new user profile:', user.id);
      
      const { data: newUser, error: createError } = await supabaseAdmin
        .from('users')
        .upsert({
          id: user.id,
          email: user.email,
          user_name: user.user_metadata?.user_name || user.email.split('@')[0].split('+')[0] || 'user',
          first_name: user.user_metadata?.first_name || '',
          last_name: user.user_metadata?.last_name || '',
          display_name: user.user_metadata?.user_name || user.email.split('@')[0].split('+')[0] || 'user'
        }, {
          onConflict: 'id',
          ignoreDuplicates: false
        })
        .select('id, email, user_name')
        .single();

      if (createError) {
        console.error('Failed to create/update user:', createError);
        // Try to fetch existing user instead
        const { data: existingUser } = await supabaseAdmin
          .from('users')
          .select('id, email, user_name')
          .eq('id', user.id)
          .single();
        appUser = existingUser || null;
      } else {
        appUser = newUser;
      }
      
      if (!appUser) {
        return new Response(JSON.stringify({ error: 'Failed to initialize user' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    } else if (appUserError) {
      console.error('App user error:', appUserError);
      return new Response(JSON.stringify({ error: 'Database error' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (req.method === 'GET') {
      console.log('Getting social posts and predictions...');
      
      // Get pagination params from query string
      const url = new URL(req.url);
      const limit = parseInt(url.searchParams.get('limit') || '15', 10);
      const offset = parseInt(url.searchParams.get('offset') || '0', 10);
      const specificPostId = url.searchParams.get('post_id');
      const rawScope = (url.searchParams.get('scope') || 'all').toLowerCase();
      const feedScope: 'all' | 'friends' | 'tribe' =
        !isGuest && appUser && (rawScope === 'friends' || rawScope === 'tribe')
          ? rawScope
          : 'all';
      
      console.log('Pagination:', { limit, offset, specificPostId, feedScope });
      console.log('🔥 EDGE FUNCTION VERSION: 2026-01-28-v3 - specific post support');
      
      // Fetch blocked user IDs (both directions) to exclude from feed (skip for guests)
      let blockedUserIds: string[] = [];
      if (appUser) {
        const [{ data: blockedByMe, error: blockedByMeError }, { data: blockedMe, error: blockedMeError }] = await Promise.all([
          supabaseAdmin.from('user_blocks').select('blocked_id').eq('blocker_id', appUser.id),
          supabaseAdmin.from('user_blocks').select('blocker_id').eq('blocked_id', appUser.id),
        ]);
        if (blockedByMeError || blockedMeError) {
          console.error('Failed to load block relationships:', blockedByMeError || blockedMeError);
          return new Response(JSON.stringify({ error: 'Unable to load feed visibility' }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        blockedUserIds = [
          ...(blockedByMe?.map((r: any) => r.blocked_id) || []),
          ...(blockedMe?.map((r: any) => r.blocker_id) || []),
        ];
      }
      const blockedSet = new Set(blockedUserIds);

      // Optional audience scope filtering ('friends' or 'tribe') — default 'all' leaves
      // the existing query path completely unchanged.
      let scopedAuthorIds: string[] | null = null;
      if (!specificPostId && appUser && (feedScope === 'friends' || feedScope === 'tribe')) {
        const [{ data: f1 }, { data: f2 }] = await Promise.all([
          supabaseAdmin.from('friendships').select('friend_id').eq('user_id', appUser.id).eq('status', 'accepted'),
          supabaseAdmin.from('friendships').select('user_id').eq('friend_id', appUser.id).eq('status', 'accepted'),
        ]);
        const friendSet = new Set<string>();
        for (const r of f1 || []) if (r.friend_id && !blockedSet.has(r.friend_id)) friendSet.add(r.friend_id);
        for (const r of f2 || []) if (r.user_id && !blockedSet.has(r.user_id)) friendSet.add(r.user_id);

        if (feedScope === 'friends') {
          scopedAuthorIds = [appUser.id, ...Array.from(friendSet)];
        } else {
          // 'tribe': accepted friends + friends of friends + members in viewer's tribes + high taste matches
          const friendList = Array.from(friendSet);
          const [
            { data: myMemberships },
            { data: myRecTribes },
            { data: comp1 },
            { data: comp2 },
            fof1Res,
            fof2Res,
          ] = await Promise.all([
            supabaseAdmin.from('people_tribe_members').select('tribe_id').eq('user_id', appUser.id).eq('status', 'active'),
            supabaseAdmin.from('people_tribe_recommendations').select('tribe_id').eq('user_id', appUser.id).limit(20),
            supabaseAdmin.from('dna_comparisons').select('user_id_2').eq('user_id_1', appUser.id).gte('match_score', 60).limit(100),
            supabaseAdmin.from('dna_comparisons').select('user_id_1').eq('user_id_2', appUser.id).gte('match_score', 60).limit(100),
            friendList.length > 0
              ? supabaseAdmin.from('friendships').select('friend_id').in('user_id', friendList).eq('status', 'accepted').limit(200)
              : Promise.resolve({ data: [] as any[] }),
            friendList.length > 0
              ? supabaseAdmin.from('friendships').select('user_id').in('friend_id', friendList).eq('status', 'accepted').limit(200)
              : Promise.resolve({ data: [] as any[] }),
          ]);

          const tribeIds = Array.from(new Set([
            ...(myMemberships || []).map((r: any) => r.tribe_id),
            ...(myRecTribes || []).map((r: any) => r.tribe_id),
          ].filter(Boolean)));

          const nonFriendCandidates = new Set<string>();
          const addCandidate = (id?: string | null) => {
            if (!id || id === appUser!.id || blockedSet.has(id) || friendSet.has(id)) return;
            nonFriendCandidates.add(id);
          };

          for (const r of comp1 || []) addCandidate(r.user_id_2);
          for (const r of comp2 || []) addCandidate(r.user_id_1);
          for (const r of (fof1Res as any)?.data || []) addCandidate(r.friend_id);
          for (const r of (fof2Res as any)?.data || []) addCandidate(r.user_id);

          if (tribeIds.length > 0) {
            const { data: tribePeers } = await supabaseAdmin
              .from('people_tribe_members')
              .select('user_id')
              .in('tribe_id', tribeIds)
              .eq('status', 'active')
              .limit(250);
            for (const r of tribePeers || []) addCandidate(r.user_id);
          }

          const discoverablePeers: string[] = [];
          const candidateList = Array.from(nonFriendCandidates);
          if (candidateList.length > 0) {
            const { data: visibleUsers } = await supabaseAdmin
              .from('users')
              .select('id')
              .in('id', candidateList)
              .or('people_discoverable.is.null,people_discoverable.eq.true');
            for (const u of visibleUsers || []) {
              if (u?.id) discoverablePeers.push(u.id);
            }
          }

          scopedAuthorIds = [appUser.id, ...friendList, ...discoverablePeers];
        }
      }

      // GUEST MODE: guests see the same public feed as logged-in users
      // (all posts — persona and real users). Per user decision 2026-07-24.

      // Build the base query — use admin client to bypass RLS so ALL posts appear
      // chronologically regardless of follow relationships (small user base, no friend filtering)
      let query = supabaseAdmin
        .from('social_posts')
        .select(`
          id, 
          user_id, 
          content, 
          post_type, 
          rating, 
          progress, 
          created_at, 
          updated_at, 
          likes_count, 
          comments_count, 
          media_title, 
          media_type, 
          media_creator, 
          image_url, 
          media_external_id, 
          media_external_source, 
           canonical_media_id,
          persona_conversation_id,
          media_season_number,
          media_episode_number,
          media_episode_title,
          media_volume_number,
          media_description,
          contains_spoilers,
          fire_votes,
          ice_votes,
          prediction_pool_id,
          list_id,
          rank_id,
          rec_category
        `);
      
      // If fetching a specific post, filter by ID; otherwise use pagination
      if (specificPostId) {
        query = query.eq('id', specificPostId);
      } else {
        query = query.order('created_at', { ascending: false }).range(offset, offset + limit - 1);
      }

      // Exclude posts from blocked users (both directions) before the database
      // applies pagination, preserving the established feed page contract.
      if (blockedUserIds.length > 0) {
        query = query.not('user_id', 'in', `(${blockedUserIds.join(',')})`);
      }

      if (scopedAuthorIds) {
        query = query.in('user_id', scopedAuthorIds);
      }

      // === PLAY-FIRST FEED FILTER ===
      // Only surface meaningful participatory content. Exclude low-value tracking
      // events so the feed shows what people think/played, not what they filed away.
      // Track 1 (personal takes): ratings, thoughts, reviews
      // Track 2 (game moments): predictions, polls, votes, trivia, rank_shares, cast_approved
      // Excluded: list adds, grouped list events — these live in Library, not the feed.
      if (!specificPostId) {
        // friend_list_group, media_group, game_moment are always excluded.
        // add-to-list/added_to_list are excluded at query level — we bring back
        // rated ones via a code-level filter below.
        query = query.not('post_type', 'in', '("friend_list_group","media_group","game_moment")');
        // DNA comparisons contain private pairwise affinity details and belong only
        // on participant-scoped direct result links, never in the public Now feed.
        query = query.neq('post_type', 'dna_compare');
        // Exclude room-scoped posts — they belong only in the room feed, not the main activity feed
        query = query.is('room_id', null);
      }
      
      const { data: fetchedPosts, error } = await query;

      if (error) {
        console.log('Query failed:', error);
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // A direct DNA comparison result is private to the post creator and the
      // compared friend. Guests and unrelated users must not receive it.
      const rawPosts = specificPostId
        ? fetchedPosts?.filter((post: any) => {
            if (post.post_type !== 'dna_compare') return true;
            if (!appUser?.id) return false;
            let friendId = '';
            try {
              friendId = JSON.parse(post.content || '{}')?.friend_id || '';
            } catch {
              return false;
            }
            return post.user_id === appUser.id || friendId === appUser.id;
          })
        : fetchedPosts;

      // Keep add-to-list posts only when they carry a rating — those are real
      // engagement signals (ratings/reviews) and should appear in the feed carousel.
      // Pure list additions with no rating stay out of the feed (they live in Library).
      let posts = rawPosts?.filter((p: any) =>
        (p.post_type !== 'add-to-list' && p.post_type !== 'added_to_list') ||
        (p.rating && p.rating > 0)
      );

      console.log('Found posts:', posts?.length || 0);
      
      // Debug: check for cast_approved posts
      const castApprovedPosts = posts?.filter(p => p.post_type === 'cast_approved') || [];
      console.log('Cast approved posts found:', castApprovedPosts.length, castApprovedPosts.map(p => ({ id: p.id, media_title: p.media_title })));

      // Persona posts now appear naturally — admin client returns ALL posts chronologically

      // Fetch prediction pools for posts with prediction_pool_id
      let predictionPoolMap = new Map<string, any>();
      const predictionPoolIds = posts?.filter(p => p.prediction_pool_id).map(p => p.prediction_pool_id) || [];
      
      if (predictionPoolIds.length > 0) {
        // Use admin client to bypass RLS on prediction_pools
        const { data: pools, error: poolsError } = await supabaseAdmin
          .from('prediction_pools')
          .select('id, title, options, status, type, origin_type, origin_user_id, created_at, likes_count, comments_count, media_external_id, media_external_source, media_title, correct_answer')
          .in('id', predictionPoolIds);
        
        if (pools) {
          predictionPoolMap = new Map(
            pools
              .filter((pool) => !blockedUserIds.includes(pool.origin_user_id))
              .map(p => [p.id, p])
          );
          console.log('Prediction pools fetched:', pools.length);
        }
        if (poolsError) {
          console.error('Error fetching prediction pools:', poolsError);
        }
      }

      // A post can reference a pool created by a different user. Do not leave
      // that blocked pool's identifier or partial enrichment on an otherwise
      // visible post; remove the associated item before any downstream
      // enrichment runs.
      const hiddenPredictionPoolIds = new Set(
        predictionPoolIds.filter((poolId) => !predictionPoolMap.has(poolId))
      );
      if (hiddenPredictionPoolIds.size > 0) {
        posts = posts?.filter((post) =>
          !post.prediction_pool_id || !hiddenPredictionPoolIds.has(post.prediction_pool_id)
        );
      }

      console.log('Prediction pools loaded:', predictionPoolMap.size);

      // Helper function to fetch poster URL from various sources based on media type
      const fetchPosterUrl = async (externalId: string, mediaType?: string, externalSource?: string, mediaTitle?: string): Promise<string | null> => {
        try {
          // iTunes podcasts: direct lookup by collection ID — fastest, no credentials needed
          if (externalSource === 'itunes' && externalId) {
            try {
              const lookupRes = await fetch(`https://itunes.apple.com/lookup?id=${externalId}&entity=podcast`, { signal: AbortSignal.timeout(4000) });
              if (lookupRes.ok) {
                const lookupData = await lookupRes.json();
                const result = lookupData.results?.[0];
                const artwork = result?.artworkUrl600 || result?.artworkUrl100 || result?.artworkUrl60;
                if (artwork) {
                  console.log('iTunes lookup found artwork for id:', externalId);
                  return artwork;
                }
              }
            } catch (itunesLookupError) {
              console.error('iTunes lookup error:', itunesLookupError);
            }
          }

          // For Spotify podcasts/music - use Spotify Web API
          // Also try for 'mixed' type if the title contains 'podcast' (common misclassification)
          const isPodcastLike = mediaType === 'podcast' || mediaType === 'music' || externalSource === 'spotify'
            || (mediaType === 'mixed' && mediaTitle && /podcast/i.test(mediaTitle));
          if (isPodcastLike) {
            const spotifyClientId = Deno.env.get('SPOTIFY_CLIENT_ID');
            const spotifyClientSecret = Deno.env.get('SPOTIFY_CLIENT_SECRET');
            
            if (spotifyClientId && spotifyClientSecret && mediaTitle) {
              try {
                // Get Spotify access token
                const tokenResponse = await fetch('https://accounts.spotify.com/api/token', {
                  method: 'POST',
                  headers: {
                    'Authorization': 'Basic ' + btoa(`${spotifyClientId}:${spotifyClientSecret}`),
                    'Content-Type': 'application/x-www-form-urlencoded'
                  },
                  body: 'grant_type=client_credentials'
                });
                
                if (tokenResponse.ok) {
                  const tokenData = await tokenResponse.json();
                  const accessToken = tokenData.access_token;
                  
                  // Search for the show/podcast
                  const searchQuery = encodeURIComponent(mediaTitle.slice(0, 50));
                  const searchResponse = await fetch(
                    `https://api.spotify.com/v1/search?q=${searchQuery}&type=show&limit=1`,
                    { headers: { 'Authorization': `Bearer ${accessToken}` } }
                  );
                  
                  if (searchResponse.ok) {
                    const searchData = await searchResponse.json();
                    const show = searchData.shows?.items?.[0];
                    if (show?.images?.[0]?.url) {
                      console.log('Spotify show image found for:', mediaTitle);
                      return show.images[0].url;
                    }
                  }
                }
              } catch (spotifyError) {
                console.error('Spotify API error:', spotifyError);
              }
            }
            // Fallback: use iTunes Search API (no credentials needed)
            if (mediaTitle) {
              try {
                const q = encodeURIComponent(mediaTitle.slice(0, 50));
                const itunesRes = await fetch(`https://itunes.apple.com/search?term=${q}&media=podcast&limit=3`);
                if (itunesRes.ok) {
                  const itunesData = await itunesRes.json();
                  const match = itunesData.results?.[0];
                  if (match?.artworkUrl600 || match?.artworkUrl100) {
                    console.log('iTunes podcast image found for:', mediaTitle);
                    return match.artworkUrl600 || match.artworkUrl100;
                  }
                }
              } catch (itunesError) {
                console.error('iTunes API error:', itunesError);
              }
            }
            return null;
          }
          
          // For books - try Google Books first, then Open Library
          if (mediaType === 'book' || externalSource === 'google_books' || externalSource === 'googlebooks' || externalSource === 'openlibrary') {
            // If we have a Google Books ID
            if (externalSource === 'google_books' && externalId) {
              const googleBooksApiKey = Deno.env.get('GOOGLE_BOOKS_API_KEY');
              const url = googleBooksApiKey 
                ? `https://www.googleapis.com/books/v1/volumes/${externalId}?key=${googleBooksApiKey}`
                : `https://www.googleapis.com/books/v1/volumes/${externalId}`;
              const response = await fetch(url);
              if (response.ok) {
                const data = await response.json();
                if (data.volumeInfo?.imageLinks?.thumbnail) {
                  return data.volumeInfo.imageLinks.thumbnail.replace('http://', 'https://');
                }
              }
            }
            
            // If we have an Open Library ID or need to search by title
            if (externalSource === 'openlibrary' && externalId) {
              return `https://covers.openlibrary.org/b/olid/${externalId}-M.jpg`;
            }
            
            // Fallback: search by title
            if (mediaTitle) {
              const searchUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(mediaTitle)}&maxResults=1`;
              const response = await fetch(searchUrl);
              if (response.ok) {
                const data = await response.json();
                if (data.items?.[0]?.volumeInfo?.imageLinks?.thumbnail) {
                  return data.items[0].volumeInfo.imageLinks.thumbnail.replace('http://', 'https://');
                }
              }
            }
            
            return null;
          }
          
          // For movies/TV - use TMDB
          const tmdbApiKey = Deno.env.get('TMDB_API_KEY');
          if (!tmdbApiKey) return null;
          
          const tryMovie = !mediaType || mediaType === 'movie';
          const tryTv = !mediaType || mediaType === 'tv';
          
          // Try by external ID first if we have one
          // Try TV before movie when type is ambiguous — TV show IDs are more common on this platform
          // and TMDB movie/TV namespaces share IDs, so movie-first causes wrong posters (e.g. ID 1562 = "28 Weeks Later" movie but also "The Bachelorette" TV show)
          if (externalId) {
            if (tryTv) {
              const response = await fetch(`https://api.themoviedb.org/3/tv/${externalId}?api_key=${tmdbApiKey}`);
              if (response.ok) {
                const data = await response.json();
                if (data.poster_path) {
                  return `https://image.tmdb.org/t/p/w300${data.poster_path}`;
                }
              }
            }

            if (tryMovie) {
              const response = await fetch(`https://api.themoviedb.org/3/movie/${externalId}?api_key=${tmdbApiKey}`);
              if (response.ok) {
                const data = await response.json();
                if (data.poster_path) {
                  return `https://image.tmdb.org/t/p/w300${data.poster_path}`;
                }
              }
            }
          }
          
          // Fallback: search by title if no externalId or ID lookup failed
          if (mediaTitle) {
            console.log('TMDB title search for:', mediaTitle, 'mediaType:', mediaType);
            
            // Try TV search first (more common for shows), then movie
            if (tryTv) {
              const searchUrl = `https://api.themoviedb.org/3/search/tv?api_key=${tmdbApiKey}&query=${encodeURIComponent(mediaTitle)}&page=1`;
              const response = await fetch(searchUrl);
              if (response.ok) {
                const data = await response.json();
                if (data.results?.[0]?.poster_path) {
                  console.log('TMDB title search found TV:', mediaTitle, '->', data.results[0].poster_path);
                  return `https://image.tmdb.org/t/p/w300${data.results[0].poster_path}`;
                }
              }
            }
            
            if (tryMovie) {
              const searchUrl = `https://api.themoviedb.org/3/search/movie?api_key=${tmdbApiKey}&query=${encodeURIComponent(mediaTitle)}&page=1`;
              const response = await fetch(searchUrl);
              if (response.ok) {
                const data = await response.json();
                if (data.results?.[0]?.poster_path) {
                  console.log('TMDB title search found movie:', mediaTitle, '->', data.results[0].poster_path);
                  return `https://image.tmdb.org/t/p/w300${data.results[0].poster_path}`;
                }
              }
            }
          }
        } catch (error) {
          console.error('Error fetching poster:', error);
        }
        
        return null;
      };

      // Helper function to ensure image URL is present and properly formatted
      const ensureImageUrl = (imageUrl: string | null, externalId: string | null, externalSource: string | null, postId?: string): string => {
        // First check if we fetched this image from TMDB
        if (postId && fetchedImages.has(postId)) {
          return fetchedImages.get(postId)!;
        }
        
        if (!imageUrl) return '';
        
        // Check if this is a TMDB source (handles 'tmdb', 'tmdb_movie', 'tmdb_tv', 'movie', 'tv')
        const isTmdbSource = externalSource?.includes('tmdb') || externalSource === 'movie' || externalSource === 'tv';
        
        // If it's already a full URL, ensure it's https for TMDB
        if (imageUrl.startsWith('http://image.tmdb.org')) {
          const fixed = imageUrl.replace('http://', 'https://');
          console.log('Fixed http TMDB URL:', imageUrl, '->', fixed);
          return fixed;
        }
        if (imageUrl.startsWith('https://')) {
          return imageUrl;
        }
        if (imageUrl.startsWith('http://')) {
          return imageUrl; // Non-TMDB http URL, return as-is
        }
        
        // If it's a relative TMDB path (starts with /), convert to full URL
        if (imageUrl.startsWith('/')) {
          const fullUrl = `https://image.tmdb.org/t/p/w500${imageUrl}`;
          console.log('Converted relative path:', imageUrl, '->', fullUrl, 'source:', externalSource);
          return fullUrl;
        }
        
        console.log('Unhandled imageUrl format:', imageUrl, 'source:', externalSource);
        return imageUrl;
      };
      
      // Fetch missing poster URLs for posts that have external_id or title but no image
      const postsNeedingImages = posts?.filter(p => 
        !isBookType(p.media_type) && !isBookSource(p.media_external_source) && !p.image_url && (p.media_external_id || p.media_title)
      ) || [];
      
      const fetchedImages = new Map<string, string>();
      if (postsNeedingImages.length > 0) {
        console.log('Fetching missing poster images for', postsNeedingImages.length, 'posts');
        
        // Fetch in parallel (limit to 5 concurrent to avoid rate limits)
        const batchSize = 5;
        for (let i = 0; i < postsNeedingImages.length; i += batchSize) {
          const batch = postsNeedingImages.slice(i, i + batchSize);
          const results = await Promise.all(
            batch.map(async (post) => {
              const posterUrl = await fetchPosterUrl(post.media_external_id, post.media_type, post.media_external_source, post.media_title);
              if (posterUrl) {
                // Also update the database so future requests don't need to fetch
                await supabaseAdmin
                  .from('social_posts')
                  .update({ image_url: posterUrl })
                  .eq('id', post.id);
              }
              return { postId: post.id, posterUrl };
            })
          );
          
          results.forEach(({ postId, posterUrl }) => {
            if (posterUrl) {
              fetchedImages.set(postId, posterUrl);
            }
          });
        }
        
        console.log('Fetched', fetchedImages.size, 'missing poster images');
      }

      // Preserve original book poster references in the response. Visible image
      // components use the existing metadata resolver to validate AND recover them
      // asynchronously, without delaying feed assembly or updating historical rows.

      // Create mapping from pool_id to media data from associated social_posts
      // Fall back to prediction_pools.media_title if social_posts.media_title is null or matches question
      const poolMediaTitleMap = new Map<string, string>();
      const poolMediaDataMap = new Map<string, any>();
      posts?.forEach(post => {
        if (post.prediction_pool_id) {
          const pool = predictionPoolMap.get(post.prediction_pool_id);
          
          // Smart media title: skip post.media_title if it matches the question/content
          // This handles cases where question was accidentally stored as media_title
          const postMediaTitle = post.media_title;
          const poolMediaTitle = pool?.media_title;
          const questionContent = post.content || pool?.title;
          
          // Use post.media_title only if it's different from the question
          const isPostTitleValid = postMediaTitle && 
            postMediaTitle !== questionContent && 
            !postMediaTitle.toLowerCase().includes(questionContent?.toLowerCase()?.substring(0, 15) || '');
          
          const mediaTitle = isPostTitleValid ? postMediaTitle : (poolMediaTitle || null);
          
          if (mediaTitle) {
            poolMediaTitleMap.set(post.prediction_pool_id, mediaTitle);
          }
          // Store full media data for building mediaItems
          poolMediaDataMap.set(post.prediction_pool_id, {
            title: mediaTitle,
            mediaType: post.media_type,
            externalId: post.media_external_id || pool?.media_external_id,
            externalSource: post.media_external_source || pool?.media_external_source,
            canonical_media_id: post.canonical_media_id || null,
            imageUrl: ensureImageUrl(post.image_url, post.media_external_id, post.media_external_source, post.id),
            creator: post.media_creator,
            ...normalizeMediaScope(post),
          });
        }
      });

      // Convert prediction pools to predictions array
      const predictions: any[] = Array.from(predictionPoolMap.values());
      console.log('DEBUG: predictions data:', predictions.length, 'pools');
      
      // Fetch votes for predictions first
      let votes: any[] = [];
      // Combine prediction pool IDs + game_moment pool IDs so vote counts cover both
      const gameMomentPoolIds = posts?.filter(p => p.post_type === 'game_moment' && p.prediction_pool_id).map(p => p.prediction_pool_id) || [];
      const allVotePoolIds = [...new Set([...(predictions || []).map((p: any) => p.id), ...gameMomentPoolIds])];
      if (allVotePoolIds.length > 0) {
        const predictionIds = allVotePoolIds;
        console.log('DEBUG: predictionIds for vote lookup:', predictionIds);
        
        const { data: votesData, error: votesError } = await supabaseAdmin
          .from('user_predictions')
          .select('pool_id, prediction, user_id')
          .in('pool_id', predictionIds);

        if (votesError) {
          console.error('DEBUG: Error fetching votes:', votesError);
        }
        
        votes = votesData || [];
      }

      // Check if current user has voted on any predictions (guests: none)
      let userVotes: any[] | null = null;
      if (appUser) {
        const { data: userVotesData, error: userVotesError } = await supabase
          .from('user_predictions')
          .select('pool_id')
          .eq('user_id', appUser.id);
        if (userVotesError) {
          console.error('DEBUG: Error fetching user votes:', userVotesError);
        }
        userVotes = userVotesData;
      }

      const userVotedPoolIds = new Set(userVotes?.map(v => v.pool_id) || []);
      console.log('DEBUG: User voted pool IDs:', Array.from(userVotedPoolIds));

      // Collect all user IDs including post creators, prediction creators, invited friends, AND voters
      const voterIds = votes.map(v => v.user_id);
      const userIds = [
        ...new Set([
          ...((posts?.map(post => post.user_id) || []) as string[]),
          ...((predictions?.map(pred => pred.origin_user_id) || []) as string[]),
          ...((predictions?.map(pred => pred.invited_user_id) || []).filter(id => id) as string[]),
          ...voterIds
        ])
      ];
      
      // Skip user lookup if no user IDs to fetch - use admin client to bypass RLS
      let users: any[] = [];
      let usersError = null;
      // Filter out null/undefined user IDs to prevent PostgreSQL UUID errors
      const validUserIds = userIds.filter(id => id != null && id !== 'null');
      if (validUserIds.length > 0) {
        // This authenticated function intentionally uses its service client for
        // the persona marker, while selecting only response-safe identity fields.
        console.log('Querying users with IDs:', validUserIds.slice(0, 3));
        let result = await supabaseAdmin
          .from('users')
          .select('id, user_name, display_name, first_name, last_name, avatar, is_persona')
          .in('id', validUserIds);
        users = result.data || [];
        usersError = result.error;
        console.log('Admin users query result:', { data: result.data?.length, error: result.error });
        
        // If the trusted lookup fails, retry through the public projection.
        if (users.length === 0) {
          console.log('Admin client returned 0 users, trying public profiles');
          const regularResult = await supabase
            .from('public_user_profiles')
            .select('id, user_name, display_name, first_name, last_name, avatar')
            .in('id', validUserIds);
          users = regularResult.data || [];
          usersError = regularResult.error;
          console.log('Regular users query result:', { data: regularResult.data?.length, error: regularResult.error });
        }

        // If users table didn't return enough results, try profiles table
        const missingUserIds = userIds.filter(id => !users.find(u => u.id === id));
        if (missingUserIds.length > 0) {
          console.log('Missing users from users table, trying profiles:', missingUserIds.length);
          const profilesResult = await supabaseAdmin
            .from('profiles')
            .select('id, username, display_name, avatar_url')
            .in('id', missingUserIds);
          
          if (profilesResult.data && profilesResult.data.length > 0) {
            // Map profiles fields to users format
            const mappedProfiles = profilesResult.data.map(p => ({
              id: p.id,
              user_name: p.username || p.display_name || 'A fan',
              display_name: p.display_name || p.username || 'A fan',
              avatar: p.avatar_url || ''
            }));
            users = [...users, ...mappedProfiles];
            console.log('Found profiles:', mappedProfiles.length);
          }
        }
      }

      console.log('User lookup result:', { 
        userIdsQueried: userIds.length,
        usersFound: users?.length, 
        usersError,
        sampleUserIds: userIds.slice(0, 3),
        sampleUsersReturned: users?.slice(0, 3).map(u => ({ id: u.id, user_name: u.user_name, display_name: u.display_name }))
      });

      // Get posts that the current user has liked (guests: none)
      const postIds = posts?.map(post => post.id) || [];
      let userLikes: any[] | null = null;
      if (appUser) {
        const { data: userLikesData, error: likesError } = await supabase
          .from('social_post_likes')
          .select('social_post_id')
          .eq('user_id', appUser.id)
          .in('social_post_id', postIds);
        console.log('User likes lookup:', { likes: userLikesData?.length, likesError });
        userLikes = userLikesData;
      }

      const likedPostIds = new Set(userLikes?.map(like => like.social_post_id) || []);
      const userMap = new Map(users?.map(user => [user.id, user]) || []);

      const scopeLists = async (ids: string[]) => {
        try {
          const viewerId = verifiedListViewer(req.headers.get('Authorization'), Deno.env.get('SUPABASE_ANON_KEY') ?? '', isGuest ? null : user);
          return await listReadScope(supabase, viewerId)(ids);
        } catch (error) {
          console.error('Could not authorize feed list attachments:', error);
          return new Set<string>();
        }
      };

      // Fetch list data for posts with list_id (added_to_list OR rate-review posts with list)
      const listIds = posts?.filter(p => p.list_id).map(p => p.list_id) || [];
      const uniqueListIds = [...new Set(listIds)];
      let listDataMap = new Map<string, { title: string; items: any[]; totalCount: number }>();
      
      // For added_to_list posts WITHOUT list_id, try to infer the list from content
      // Content format: "Added X to Currently" or "Added X to Want To", etc.
      const postsNeedingListLookup = posts?.filter(p => 
        p.post_type === 'add-to-list' && !p.list_id && p.content
      ) || [];
      
      const postToListIdMap = new Map<string, string>(); // post_id -> list_id
      
      if (postsNeedingListLookup.length > 0) {
        console.log('Found posts needing list lookup:', postsNeedingListLookup.length);
        
        // Get unique user IDs that need list lookup
        const usersNeedingLookup = [...new Set(postsNeedingListLookup.map(p => p.user_id))];
        
        // Fetch ALL lists for these users
        const { data: allUserLists } = await supabase
          .from('lists')
          .select('id, title, user_id')
          .in('user_id', usersNeedingLookup);
        
        // Build a map of user_id -> { listTitle -> listId }
        const userListMap: { [userId: string]: Map<string, string> } = {};
        const inferenceScope = await scopeLists((allUserLists || []).map(row => row.id));
        if (allUserLists) {
          for (const list of allUserLists.filter(row => inferenceScope.has(row.id))) {
            if (!userListMap[list.user_id]) {
              userListMap[list.user_id] = new Map();
            }
            userListMap[list.user_id].set(list.title.toLowerCase(), list.id);
          }
        }
        
        console.log('Loaded lists for users:', Object.keys(userListMap).length);
        
        // Match posts to lists using flexible content parsing
        for (const post of postsNeedingListLookup) {
          const userLists = userListMap[post.user_id];
          if (!userLists) continue;
          
          // Extract list name from content - match "to → ListName" or "to ListName" at end
          // Use flexible regex that captures everything after "to" (with optional arrow)
          const match = post.content.match(/(?:to\s*(?:→|->)?\s*)([^→]+?)\s*$/i);
          if (match) {
            const extractedName = match[1].trim();
            const listId = userLists.get(extractedName.toLowerCase());
            if (listId) {
              postToListIdMap.set(post.id, listId);
              uniqueListIds.push(listId);
              console.log('Matched list from content:', { postId: post.id, listName: extractedName, listId });
            } else {
              console.log('No list found for name:', { postId: post.id, content: post.content, extractedName });
            }
          } else {
            console.log('No list match for content format:', { postId: post.id, content: post.content });
          }
        }
        
        console.log('Inferred list IDs for posts:', postToListIdMap.size);
      }
      
      // Deduplicate list IDs
      const allListIds = [...await scopeLists(uniqueListIds)];
      
      if (allListIds.length > 0) {
        // Fetch list titles
        const { data: lists, error: listsError } = await supabase
          .from('lists')
          .select('id, title, user_id')
          .in('id', allListIds);
        
        if (listsError) {
          console.error('Error fetching lists:', listsError);
        }
        
        // Fetch list items for each list (limited to 4 items per list)
        const { data: fetchedListItems, error: itemsError } = await supabase
          .from('list_items')
          .select('id, list_id, title, type, media_type, creator, image_url, external_id, external_source, created_at')
          .in('list_id', allListIds)
          .order('created_at', { ascending: false });
        
        if (itemsError) {
          console.error('Error fetching list items:', itemsError);
        }
        
        const itemScope = await scopeLists((lists || []).map(row => row.id));
        const allListItems = (fetchedListItems || []).filter(row => itemScope.has(row.list_id));
        // Fetch missing poster URLs for list items that have title but no image
        const listItemsNeedingImages = allListItems?.filter(item => 
          !isBookType(item.media_type || item.type) && !isBookSource(item.external_source) && !item.image_url && item.title && (item.external_source === 'tmdb' || item.media_type === 'movie' || item.media_type === 'tv' || !item.external_source)
        ) || [];
        
        const fetchedListItemImages = new Map<string, string>();
        if (listItemsNeedingImages.length > 0) {
          console.log('Fetching missing poster images for', listItemsNeedingImages.length, 'list items');
          
          // Fetch in parallel (limit to 5 concurrent to avoid rate limits)
          const batchSize = 5;
          for (let i = 0; i < listItemsNeedingImages.length; i += batchSize) {
            const batch = listItemsNeedingImages.slice(i, i + batchSize);
            const results = await Promise.all(
              batch.map(async (item) => {
                const posterUrl = await fetchPosterUrl(item.external_id, item.media_type, item.external_source, item.title);
                if (posterUrl) {
                  // Also update the database so future requests don't need to fetch
                  await supabaseAdmin
                    .from('list_items')
                    .update({ image_url: posterUrl })
                    .eq('id', item.id);
                }
                return { itemId: item.id, posterUrl };
              })
            );
            
            results.forEach(({ itemId, posterUrl }) => {
              if (posterUrl) {
                fetchedListItemImages.set(itemId, posterUrl);
              }
            });
          }
          
          console.log('Fetched', fetchedListItemImages.size, 'missing list item poster images');
        }
        
        // Apply fetched images to list items
        allListItems?.forEach(item => {
          if (!item.image_url && fetchedListItemImages.has(item.id)) {
            item.image_url = fetchedListItemImages.get(item.id);
          }
        });
        
        // Get total counts per list
        const itemCountsByList: { [key: string]: number } = {};
        allListItems?.forEach(item => {
          itemCountsByList[item.list_id] = (itemCountsByList[item.list_id] || 0) + 1;
        });
        
        // Group items by list_id (only first 4)
        const itemsByList: { [key: string]: any[] } = {};
        allListItems?.forEach(item => {
          if (!itemsByList[item.list_id]) {
            itemsByList[item.list_id] = [];
          }
          if (itemsByList[item.list_id].length < 4) {
            itemsByList[item.list_id].push(item);
          }
        });
        
        // Build the map
        const responseScope = await scopeLists([...itemScope]);
        lists?.filter(list => responseScope.has(list.id)).forEach(list => {
          listDataMap.set(list.id, {
            title: list.title,
            items: itemsByList[list.id] || [],
            totalCount: itemCountsByList[list.id] || 0
          });
        });
        
        console.log('List data loaded:', listDataMap.size, 'lists');
      }

      // Fetch rank data for rank_share posts
      const rankIds = posts?.filter(p => p.rank_id && p.post_type === 'rank_share').map(p => p.rank_id) || [];
      const uniqueRankIds = [...new Set(rankIds)];
      let rankDataMap = new Map<string, any>();
      
      console.log('DEBUG: Looking for rank_share posts, found rank IDs:', uniqueRankIds);
      
      if (uniqueRankIds.length > 0) {
        // Fetch ranks
        const { data: ranks, error: ranksError } = await supabaseAdmin
          .from('ranks')
          .select('id, user_id, title, description, visibility, max_items, created_at')
          .in('id', uniqueRankIds);
        
        console.log('DEBUG: Fetched ranks:', ranks?.length, 'error:', ranksError);
        
        if (ranksError) {
          console.error('Error fetching ranks:', ranksError);
        }
        
        // Fetch rank items for each rank - use select('*') to match get-user-ranks
        const { data: allRankItems, error: rankItemsError } = await supabaseAdmin
          .from('rank_items')
          .select('*')
          .in('rank_id', uniqueRankIds)
          .order('position', { ascending: true });
        
        console.log('DEBUG: Fetched rank items:', allRankItems?.length, 'error:', rankItemsError, 'rankIds queried:', uniqueRankIds, 'items:', JSON.stringify(allRankItems?.slice(0, 3)));
        
        if (rankItemsError) {
          console.error('Error fetching rank items:', rankItemsError);
        }

        // Get user's votes on these rank items
        const rankItemIds = allRankItems?.map(item => item.id) || [];
        let userRankVotesMap = new Map<string, string>();
        
        if (rankItemIds.length > 0 && appUser) {
          const { data: userRankVotes } = await supabaseAdmin
            .from('rank_item_votes')
            .select('rank_item_id, direction')
            .eq('voter_id', appUser.id)
            .in('rank_item_id', rankItemIds);
          
          userRankVotes?.forEach(vote => {
            userRankVotesMap.set(vote.rank_item_id, vote.direction);
          });
        }
        
        // Group items by rank_id
        const itemsByRank: { [key: string]: any[] } = {};
        allRankItems?.forEach(item => {
          if (!itemsByRank[item.rank_id]) {
            itemsByRank[item.rank_id] = [];
          }
          itemsByRank[item.rank_id].push({
            ...item,
            user_vote: userRankVotesMap.get(item.id) || null
          });
        });
        
        // Build the map
        ranks?.forEach(rank => {
          rankDataMap.set(rank.id, {
            id: rank.id,
            user_id: rank.user_id,
            title: rank.title,
            description: rank.description,
            visibility: rank.visibility,
            max_items: rank.max_items,
            created_at: rank.created_at,
            items: itemsByRank[rank.id] || []
          });
        });
        
        console.log('Rank data loaded:', rankDataMap.size, 'ranks');
      }

      // Get predictions that the current user has liked
      const predictionIds = predictions?.map(pred => pred.id) || [];
      let likedPredictionIds = new Set<string>();
      if (predictionIds.length > 0 && appUser) {
        const { data: predictionLikes, error: predLikesError } = await supabaseAdmin
          .from('prediction_likes')
          .select('pool_id')
          .eq('user_id', appUser.id)
          .in('pool_id', predictionIds);

        console.log('Prediction likes lookup:', { likes: predictionLikes?.length, predLikesError });
        likedPredictionIds = new Set(predictionLikes?.map(like => like.pool_id) || []);
      }

      // NOW process votes with userMap available
      let voteCounts: { [poolId: string]: { [option: string]: number } } = {};
      let userVoteDetails: { [poolId: string]: Array<{ user: string; vote: string; userId: string }> } = {};
      
      votes.forEach((vote: any) => {
        if (!voteCounts[vote.pool_id]) {
          voteCounts[vote.pool_id] = {};
          userVoteDetails[vote.pool_id] = [];
        }
        voteCounts[vote.pool_id][vote.prediction] = (voteCounts[vote.pool_id][vote.prediction] || 0) + 1;
        
        const voter = userMap.get(vote.user_id);
        userVoteDetails[vote.pool_id].push({
          user: voter?.user_name || 'Unknown',
          vote: vote.prediction,
          userId: vote.user_id
        });
      });

      console.log('DEBUG: Vote counts:', voteCounts);

      // DISABLED: Group posts by media - treating all posts individually for now
      // TODO: Re-enable grouping when bugs are fixed
      const ENABLE_MEDIA_GROUPING = false;
      
      // ENABLED: Consolidate posts with list_id by user + list + time window
      // This prevents duplicate posts when a user adds multiple items to the SAME list at once
      const TIME_WINDOW_MS = 3 * 60 * 60 * 1000; // 3 hours
      const listAdditionGroups = new Map<string, any[]>();
      
      const mediaGroups = new Map<string, any[]>();
      const nonMediaPosts: any[] = [];

      // First pass: group posts with list_id by user + list
      // This consolidates all list additions from the same user to the same list within the time window
      let listPostsCount = 0;
      posts?.forEach(post => {
        // Match posts with list_id OR 'add-to-list' type (covers both old and new posts)
        // Exempt rated add-to-list posts — they are engagement signals (ratings/reviews),
        // not list-filing events, so they must never be consolidated/deduplicated.
        if ((post.list_id || post.post_type === 'add-to-list') && !(post.rating && post.rating > 0)) {
          listPostsCount++;
          // Group by user_id + list_id for more precise consolidation.
          // If list_id is null, use a per-post unique key so the post is never
          // collapsed into the same bucket as other null-list_id posts from the
          // same user (which would silently discard all but the newest one).
          const groupKey = post.list_id
            ? `${post.user_id}-${post.list_id}`
            : `${post.user_id}-solo-${post.id}`;
          if (!listAdditionGroups.has(groupKey)) {
            listAdditionGroups.set(groupKey, []);
          }
          listAdditionGroups.get(groupKey)!.push(post);
        }
      });
      
      console.log('DEBUG CONSOLIDATION: found', listPostsCount, 'list-related posts, grouped into', listAdditionGroups.size, 'user+list combinations');
      
      // Log each group's post count
      listAdditionGroups.forEach((posts, groupKey) => {
        console.log('DEBUG: Group', groupKey, 'has', posts.length, 'posts');
      });
      
      // Find posts to consolidate (keep only the newest post per user+list+time window)
      const postsToSkip = new Set<string>();
      
      listAdditionGroups.forEach((listPosts, groupKey) => {
        if (listPosts.length > 1) {
          // Sort by created_at ascending (oldest first)
          listPosts.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
          
          // Sliding window: track start time and representative (newest in window)
          let windowStart = new Date(listPosts[0].created_at).getTime();
          let windowRepId = listPosts[0].id;
          let windowRepTime = windowStart;
          
          for (let i = 1; i < listPosts.length; i++) {
            const postTime = new Date(listPosts[i].created_at).getTime();
            
            if (postTime - windowStart <= TIME_WINDOW_MS) {
              // Within same window - this post is newer, becomes representative
              postsToSkip.add(windowRepId); // Skip previous representative
              windowRepId = listPosts[i].id;
              windowRepTime = postTime;
            } else {
              // New window - keep current representative, start new window
              windowStart = postTime;
              windowRepId = listPosts[i].id;
              windowRepTime = postTime;
            }
          }
          // The final windowRepId is kept (not added to postsToSkip)
        }
      });
      
      console.log('DEBUG CONSOLIDATION: skipping', postsToSkip.size, 'duplicate posts');
      if (postsToSkip.size > 0) {
        console.log('DEBUG: Posts being skipped:', Array.from(postsToSkip));
      }

      posts?.forEach(post => {
        // Skip posts that should be consolidated
        if (postsToSkip.has(post.id)) {
          return;
        }
        
        const hasMedia = post.media_title && post.media_title.trim() !== '' && post.media_external_id;
        
        // These post types need special handling - don't group them with media
        const specialPostTypes = ['prediction', 'predict', 'poll', 'trivia', 'rank_share', 'cast_approved'];
        const isSpecialType = specialPostTypes.includes(post.post_type);
        
        // When grouping is disabled, treat all media posts as single posts (groupPosts.length === 1 path)
        if (ENABLE_MEDIA_GROUPING && hasMedia && !isSpecialType && !post.persona_conversation_id) {
          const mediaKey = `${post.media_external_source}:${post.media_external_id}`;
          if (!mediaGroups.has(mediaKey)) {
            mediaGroups.set(mediaKey, []);
          }
          mediaGroups.get(mediaKey)!.push(post);
        } else if (hasMedia && !isSpecialType) {
          // Grouping disabled - put each media post in its own group so it goes through the single-post path
          const uniqueKey = `${post.media_external_source}:${post.media_external_id}:${post.id}`;
          mediaGroups.set(uniqueKey, [post]);
        } else {
          nonMediaPosts.push(post);
        }
      });

      // Transform grouped media posts
      const groupedItems: any[] = [];
      
      mediaGroups.forEach((groupPosts, mediaKey) => {
        if (groupPosts.length === 1) {
          // If only one post about this media, don't group it
          const post = groupPosts[0];
          const postUser = userMap.get(post.user_id) || { user_name: 'Unknown', display_name: 'Unknown', avatar: '' };
          
          // Get list data for added_to_list posts - use stored list_id or inferred from content
          const effectiveListId = post.list_id || postToListIdMap.get(post.id);
          const listData = effectiveListId ? listDataMap.get(effectiveListId) : null;
          
          groupedItems.push({
            id: post.id,
            type: post.post_type || 'update',
            user: {
              id: post.user_id,
              username: postUser.user_name || 'Unknown',
               displayName: feedDisplayName(postUser),
              avatar: postUser.avatar || '',
              is_persona: (postUser as any).is_persona || false
            },
            content: post.content || '',
            timestamp: post.created_at,
            likes: post.likes_count || 0,
            comments: post.comments_count || 0,
            shares: 0,
            likedByCurrentUser: likedPostIds.has(post.id),
            rating: post.rating,
            progress: post.progress,
            canonical_media_id: post.canonical_media_id || null,
            containsSpoilers: post.contains_spoilers || false,
            fire_votes: post.fire_votes || 0,
            ice_votes: post.ice_votes || 0,
            listId: effectiveListId && listDataMap.has(effectiveListId) ? effectiveListId : null,
            listData: listData ? {
              title: listData.title,
              items: listData.items.map(item => ({
                id: item.id,
                title: item.title,
                mediaType: item.media_type,
                creator: item.creator,
                imageUrl: ensureImageUrl(item.image_url, item.external_id, item.external_source),
                externalId: item.external_id,
                externalSource: item.external_source
              })),
              totalCount: listData.totalCount
            } : null,
            recCategory: post.rec_category || null,
            ...mediaScopeToPostColumns(post),
            mediaItems: [{
              id: `${post.media_external_source}-${post.media_external_id}`,
              title: post.media_title || '',
              creator: post.media_creator || '',
              mediaType: post.media_type || 'unknown',
              imageUrl: ensureImageUrl(post.image_url, post.media_external_id, post.media_external_source, post.id),
              rating: post.rating,
              externalId: post.media_external_id || '',
              externalSource: post.media_external_source || '',
              canonical_media_id: post.canonical_media_id || null,
              ...mediaScopeToItemFields(post),
            }]
          });
        } else {
          // Group multiple posts about the same media
          const firstPost = groupPosts[0];
          // Get most recent timestamp safely
          const mostRecentTimestamp = groupPosts.reduce((latest, post) => {
            return new Date(post.created_at) > new Date(latest) ? post.created_at : latest;
          }, groupPosts[0].created_at);
          
          const activities = groupPosts.map(post => {
            const postUser = userMap.get(post.user_id) || { user_name: 'Unknown', display_name: 'Unknown', avatar: '' };
            let activityText = '';
            
            if (post.post_type === 'finished') {
              activityText = 'finished it';
            } else if (post.post_type === 'add-to-list') {
              activityText = 'added it to their list';
            } else if (post.post_type === 'rating') {
              const rating = Number(post.rating);
              activityText = Number.isFinite(rating) && rating > 0 && rating <= 5
                ? `rated it ${formatRating(rating)}/5` : "rated it";
            } else if (post.post_type === 'progress') {
              activityText = `updated progress`;
            } else if (post.post_type === 'review') {
              activityText = 'reviewed it';
            } else {
              activityText = 'shared it';
            }
            
            return {
              postId: post.id,
              userId: post.user_id,
              username: postUser.user_name || 'Unknown',
               displayName: feedDisplayName(postUser),
              avatar: postUser.avatar || '',
              is_persona: (postUser as any).is_persona || false,
              activityText,
              content: post.content || '',
              rating: post.rating,
              timestamp: post.created_at
            };
          });
          
          groupedItems.push({
            id: `grouped-${mediaKey}`,
            type: 'media_group',
            timestamp: mostRecentTimestamp,
            canonical_media_id: firstPost.canonical_media_id || null,
            ...mediaScopeToPostColumns(firstPost),
            mediaItems: [{
              id: `${firstPost.media_external_source}-${firstPost.media_external_id}`,
              title: firstPost.media_title || '',
              creator: firstPost.media_creator || '',
              mediaType: firstPost.media_type || 'unknown',
              imageUrl: ensureImageUrl(firstPost.image_url, firstPost.media_external_id, firstPost.media_external_source, firstPost.id),
              externalId: firstPost.media_external_id || '',
              externalSource: firstPost.media_external_source || '',
              canonical_media_id: firstPost.canonical_media_id || null,
              ...mediaScopeToItemFields(firstPost),
            }],
            groupedActivities: activities,
            activityCount: activities.length
          });
        }
      });

      // Transform non-media posts (regular posts without media)
      // SKIP predictions, polls, and trivia - they're included separately in transformedPredictions with proper data
      // Filter out ALL polls/predictions regardless of prediction_pool_id to avoid duplicates
      // But KEEP rank_share posts - they need special handling
      const transformedNonMediaPosts = nonMediaPosts
        .filter(post => post.post_type !== 'prediction' && post.post_type !== 'predict' && post.post_type !== 'poll' && post.post_type !== 'trivia' &&
          !(post.post_type === 'game_moment' && post.prediction_pool_id && userVotedPoolIds.has(post.prediction_pool_id))
        )
        .map(post => {
        const postUser = userMap.get(post.user_id) || { user_name: 'Unknown', display_name: 'Unknown', avatar: '' };
        
        const hasMedia = post.media_title && post.media_title.trim() !== '';
        
        // Get rank data for rank_share posts
        const rankData = post.rank_id ? rankDataMap.get(post.rank_id) : null;
        
        // For rank_share posts, return special structure with rankData
        if (post.post_type === 'rank_share' && rankData) {
          console.log('DEBUG rank_share post:', post.id, 'rankId:', post.rank_id, 'rankData items:', rankData.items?.length);
          return {
            id: post.id,
            type: 'rank_share',
            user: {
              id: post.user_id,
              username: postUser.user_name || 'Unknown',
               displayName: feedDisplayName(postUser),
              avatar: postUser.avatar || '',
              is_persona: (postUser as any).is_persona || false
            },
            content: post.content || '',
            timestamp: post.created_at,
            likes: post.likes_count || 0,
            comments: post.comments_count || 0,
            shares: 0,
            likedByCurrentUser: likedPostIds.has(post.id),
            rankId: post.rank_id,
            rankData: rankData,
            mediaItems: []
          };
        }
        
        // Get list data if post has list_id - use stored list_id or inferred from content
        const effectiveListId = post.list_id || postToListIdMap.get(post.id);
        const listData = effectiveListId ? listDataMap.get(effectiveListId) : null;

        // For game_moment posts: enrich with vote agreement % and correct answer
        let gameMomentEnrichment: any = null;
        if (post.post_type === 'game_moment' && post.prediction_pool_id) {
          const pool = predictionPoolMap.get(post.prediction_pool_id);
          const poolVoteCounts = voteCounts[post.prediction_pool_id] || {};
          const totalVotes = Object.values(poolVoteCounts).reduce((sum: number, c: any) => sum + Number(c), 0);
          let contentParsed: any = {};
          try { contentParsed = JSON.parse(post.content || '{}'); } catch {}
          const userAnswer = contentParsed.answer;
          const agreementCount = userAnswer ? (poolVoteCounts[userAnswer] || 0) : 0;
          const agreementPct = totalVotes > 0 ? Math.round((agreementCount / totalVotes) * 100) : null;
          gameMomentEnrichment = {
            prediction_pool_id: post.prediction_pool_id,
            pool_title: pool?.title || null,
            agreement_pct: agreementPct,
            total_votes: totalVotes,
            correct_answer: pool?.correct_answer || null,
            options: pool?.options || [],
            vote_counts: poolVoteCounts,
          };
        }

        return {
          id: post.id,
          type: post.post_type || 'update',
          user: {
            id: post.user_id,
            username: postUser.user_name || 'Unknown',
             displayName: feedDisplayName(postUser),
            avatar: postUser.avatar || '',
            is_persona: (postUser as any).is_persona || false
          },
          content: post.content || '',
          timestamp: post.created_at,
          likes: post.likes_count || 0,
          comments: post.comments_count || 0,
          shares: 0,
          likedByCurrentUser: likedPostIds.has(post.id),
          containsSpoilers: post.contains_spoilers || false,
          fire_votes: post.fire_votes || 0,
          ice_votes: post.ice_votes || 0,
          rating: post.rating,
          progress: post.progress,
          canonical_media_id: post.canonical_media_id || null,
          rankId: post.rank_id || null,
          rankData: rankData || null,
          mediaItems: hasMedia ? [{
            id: `embedded_${post.id}`,
            title: post.media_title,
            creator: post.media_creator || '',
            mediaType: post.media_type || '',
            imageUrl: ensureImageUrl(post.image_url, post.media_external_id, post.media_external_source, post.id),
            rating: post.rating,
            externalId: post.media_external_id || '',
            externalSource: post.media_external_source || '',
            canonical_media_id: post.canonical_media_id || null,
            ...mediaScopeToItemFields(post),
            description: post.media_description || ''
          }] : [],
          listId: effectiveListId && listDataMap.has(effectiveListId) ? effectiveListId : null,
          listData: listData ? {
            title: listData.title,
            items: listData.items.map(item => ({
              id: item.id,
              title: item.title,
              mediaType: item.media_type,
              creator: item.creator,
              imageUrl: ensureImageUrl(item.image_url, item.external_id, item.external_source),
              externalId: item.external_id,
              externalSource: item.external_source
            })),
            totalCount: listData.totalCount
          } : null,
          recCategory: post.rec_category || null,
          ...mediaScopeToPostColumns(post),
          mediaItems: hasMedia ? [{
            id: `embedded_${post.id}`,
            title: post.media_title,
            creator: post.media_creator || '',
            mediaType: post.media_type || '',
            imageUrl: ensureImageUrl(post.image_url, post.media_external_id, post.media_external_source, post.id),
            rating: post.rating,
            externalId: post.media_external_id || '',
            externalSource: post.media_external_source || '',
            canonical_media_id: post.canonical_media_id || null,
            ...mediaScopeToItemFields(post),
            description: post.media_description || ''
          }] : [],
          gameMoment: gameMomentEnrichment,
        };
      }) || [];

      // Transform predictions into feed items
      const transformedPredictions = (predictions || []).map((pred: any) => {
        const creatorUser = userMap.get(pred.origin_user_id) || { user_name: 'Unknown', display_name: 'Unknown', avatar: '' };
        const invitedUser = pred.invited_user_id ? (userMap.get(pred.invited_user_id) || null) : null;
        const predictionMediaData = poolMediaDataMap.get(pred.id);

        // Calculate vote percentages for this prediction
        const poolVotes = voteCounts[pred.id] || {};
        const totalVotes = Object.values(poolVotes).reduce((sum: number, count: number) => sum + count, 0);
        
        const optionVotes = (pred.options || []).map((opt: string) => {
          const count = poolVotes[opt] || 0;
          const percentage = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          return {
            option: opt,
            count,
            percentage
          };
        });

        // Check if current user has already voted on this prediction
        const userHasAnswered = userVotedPoolIds.has(pred.id);

        const isPoll = pred.type === 'vote';
        return {
          id: pred.id,
          type: isPoll ? 'poll' : 'prediction',
          poolType: pred.type || 'predict',
          poolId: pred.id,
          question: pred.title,
          status: pred.status,
          options: pred.options || [],
          optionVotes,
          userVotes: userVoteDetails[pred.id] || [],
          origin_type: pred.origin_type || 'user',
          origin_user_id: pred.origin_user_id,
          creator: {
            id: pred.origin_user_id,
            username: creatorUser.user_name || 'Unknown',
             displayName: feedDisplayName(creatorUser),
            avatar: creatorUser.avatar || ''
          },
          invitedFriend: invitedUser ? {
            id: pred.invited_user_id,
            username: invitedUser.user_name || 'Unknown',
             displayName: feedDisplayName(invitedUser)
          } : null,
          timestamp: pred.created_at,
          likes: pred.likes_count || 0,
          comments: pred.comments_count || 0,
          participantCount: totalVotes,
          userHasAnswered,
          voteCounts: {
            yes: poolVotes['Yes'] || 0,
            no: poolVotes['No'] || 0,
            total: totalVotes
          },
          mediaExternalId: pred.media_external_id,
          mediaExternalSource: pred.media_external_source,
          canonical_media_id: predictionMediaData?.canonical_media_id || null,
          mediaTitle: poolMediaTitleMap.get(pred.id) || null,
          ...mediaScopeToPostColumns(predictionMediaData),
          // Add mediaItems for the prediction card to display media info
          mediaItems: poolMediaDataMap.has(pred.id) ? [{
            id: `pred-media-${pred.id}`,
            title: predictionMediaData?.title || '',
            mediaType: predictionMediaData?.mediaType || '',
            externalId: predictionMediaData?.externalId || pred.media_external_id || '',
            externalSource: predictionMediaData?.externalSource || pred.media_external_source || '',
            canonical_media_id: predictionMediaData?.canonical_media_id || null,
            imageUrl: predictionMediaData?.imageUrl || '',
            creator: predictionMediaData?.creator || '',
            ...mediaScopeToItemFields(predictionMediaData),
          }] : [],
          // Add isLiked status for predictions
          isLiked: likedPredictionIds.has(pred.id)
        };
      }) || [];

      // Combine all items (grouped media, non-media posts, and predictions) and sort by timestamp
      const allItems = [...groupedItems, ...transformedNonMediaPosts, ...transformedPredictions].sort((a, b) => {
        const aTime = new Date(a.timestamp).getTime();
        const bTime = new Date(b.timestamp).getTime();
        return bTime - aTime; // Most recent first
      });

      console.log('Returning items:', allItems.length);
      console.log('Grouped media items:', groupedItems.length);
      console.log('Non-media posts:', transformedNonMediaPosts.length);
      console.log('Predictions:', transformedPredictions.length);

      // Return response with current user's app user ID for delete button matching
      return new Response(JSON.stringify(sanitizePublicPayload({
        posts: allItems, 
        currentUserId: appUser?.id ?? null,
        _debug: {
          userIdsQueried: validUserIds.length,
          usersFound: users?.length,
          usersError: usersError?.message || null,
          hasServiceRoleKey: !!Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
          sampleUserIds: validUserIds.slice(0, 3),
          sampleUsers: users?.slice(0, 3).map(u => ({ id: u.id?.substring(0, 8), user_name: u.user_name, display_name: u.display_name })),
          ratedAddToListPosts: allItems.filter((p: any) => p.type === 'add-to-list' && p.rating).map((p: any) => ({ id: p.id?.substring(0, 8), type: p.type, rating: p.rating, title: p.mediaItems?.[0]?.title })),
          totalPostsReturned: allItems.length
        }
      })), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (req.method === 'POST') {
      const body = await req.json();
      const { content, media_title, media_type, media_creator, media_image_url, rating, progress, post_type } = body;

      console.log('Creating post:', { content, media_title, media_type, media_creator, media_image_url, rating, progress, post_type });

      const { data: post, error } = await supabase
        .from('social_posts')
        .insert({
          user_id: user.id,
          content: content || '',
          post_type: post_type || 'update',
          rating: rating || null,
          progress: progress || null,
          likes_count: 0,
          comments_count: 0,
          media_title: media_title || null,
          media_type: media_type || null,
          media_creator: media_creator || null,
          image_url: media_image_url || null,
          media_external_id: null,
          media_external_source: null,
          media_description: null
        })
        .select('id')
        .single();

      if (error) {
        console.log('Failed to create post:', error);
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      console.log('Created post:', post);
      return new Response(JSON.stringify({ post }), {
        status: 201,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

  } catch (error) {
    console.error('Function error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});
