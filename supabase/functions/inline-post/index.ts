import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { resolveCanonicalMedia } from '../_shared/canonical-media.ts';
import { mediaScopeToPostColumns } from '../_shared/media-scope.ts';
import { resolveBookCover } from "../_shared/book-cover-quality.ts";
import { isBookSource, isBookType } from "../_shared/book-cover-candidates.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
};

function normType(t: string | null | undefined): string | null {
  if (!t) return null;
  const s = t.toLowerCase().trim().replace(/[\s_]+/g, '');
  if (s === 'tv' || s === 'tvshow' || s === 'series' || s === 'television') return 'tv';
  if (s === 'movie' || s === 'film') return 'movie';
  return t.toLowerCase().trim();
}

// Helper function to fetch image URL from TMDB when not provided by client
async function fetchTmdbPosterUrl(externalId: string | null, externalSource: string | null): Promise<string | null> {
  if (!externalId || externalSource !== 'tmdb') return null;
  
  const tmdbApiKey = Deno.env.get('TMDB_API_KEY');
  if (!tmdbApiKey) return null;
  
  try {
    // Try as movie first
    let response = await fetch(`https://api.themoviedb.org/3/movie/${externalId}?api_key=${tmdbApiKey}`);
    if (response.ok) {
      const data = await response.json();
      if (data.poster_path) {
        return `https://image.tmdb.org/t/p/w300${data.poster_path}`;
      }
    }
    
    // Try as TV show
    response = await fetch(`https://api.themoviedb.org/3/tv/${externalId}?api_key=${tmdbApiKey}`);
    if (response.ok) {
      const data = await response.json();
      if (data.poster_path) {
        return `https://image.tmdb.org/t/p/w300${data.poster_path}`;
      }
    }
  } catch (error) {
    console.error('Error fetching TMDB poster:', error);
  }
  
  return null;
}

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

// Validate that service key is available
if (!supabaseServiceKey) {
  console.error('CRITICAL: SUPABASE_SERVICE_ROLE_KEY is not set!');
}

// Create admin client with service role key for database operations
const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { persistSession: false }
});

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      supabaseUrl, 
      Deno.env.get('SUPABASE_ANON_KEY') ?? '', 
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization') }
        }
      }
    );

    // Get auth user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      console.error('Auth error:', userError);
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Get or create app user
    let { data: appUser, error: appUserError } = await adminClient
      .from('users')
      .select('id, email, user_name, display_name')
      .eq('id', user.id)
      .single();

    if (appUserError && appUserError.code === 'PGRST116') {
      // User doesn't exist, create them using admin client
      console.log('Creating new user profile:', user.id);
      
      const newUserData = {
        id: user.id,
        email: user.email,
        user_name: user.user_metadata?.user_name || user.email.split('@')[0] || 'user',
        display_name: user.user_metadata?.display_name || user.email.split('@')[0] || 'User',
        first_name: user.user_metadata?.first_name || '',
        last_name: user.user_metadata?.last_name || ''
      };

      const { data: newUser, error: createError } = await adminClient
        .from('users')
        .insert(newUserData)
        .select()
        .single();

      if (createError) {
        console.error('Failed to create user:', createError);
        return new Response(JSON.stringify({ error: 'Failed to create user', details: createError.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      appUser = newUser;
    } else if (appUserError) {
      console.error('App user error:', appUserError);
      return new Response(JSON.stringify({ error: 'Database error' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (req.method === 'POST') {
      let body;
      try {
        body = await req.json();
      } catch (parseError) {
        console.error('JSON parsing error:', parseError);
        return new Response(JSON.stringify({ error: 'Invalid request body' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const {
        content,
        type,
        visibility = 'public',
        contains_spoilers = false,
        rating,
        media_title,
        media_type: rawMediaType,
        media_creator,
        media_image_url,
        media_external_id,
        media_external_source,
        media_season_number,
        media_episode_number,
        media_episode_title,
        media_volume_number,
        // Accept camelCase scope fields as well as the persisted API names.
        seasonNumber,
        episodeNumber,
        episodeTitle,
        volumeNumber,
        volume_number,
        prediction_question,
        prediction_options,
        poll_question,
        poll_options,
        list_id,
        rec_category,
        room_id
      } = body;
      const media_type = normType(rawMediaType);
      const mediaScope = mediaScopeToPostColumns({
        media_season_number,
        media_episode_number,
        media_episode_title,
        media_volume_number,
        seasonNumber,
        episodeNumber,
        episodeTitle,
        volumeNumber,
        volume_number,
      });
      let canonicalMediaId: string | null = null;
      if (media_external_id && media_external_source && media_title && media_type) {
        try {
          canonicalMediaId = (await resolveCanonicalMedia(adminClient, {
            externalId: media_external_id,
            externalSource: media_external_source,
            title: media_title,
            mediaType: media_type,
            creator: media_creator,
          })).canonicalMediaId;
        } catch (error) {
          console.error('Canonical inline-post identity resolution failed:', error);
        }
      }

      console.log('Inline post type:', type);
      console.log('User:', appUser.id);

      // Handle predictions
      if (type === 'prediction' && prediction_question && Array.isArray(prediction_options) && prediction_options.length >= 2) {
        const poolId = crypto.randomUUID();
        console.log('Creating prediction with poolId:', poolId);
        console.log('Options:', prediction_options);
        
        // Create prediction pool using admin client
        const poolData = {
          id: poolId,
          title: prediction_question.substring(0, 100),
          type: 'predict',
          status: 'open',
          category: 'movie',
          icon: '🎯',
          options: prediction_options,
          points_reward: 20,
          origin_type: 'user',
          origin_user_id: appUser.id,
          media_external_id: media_external_id || null,
          media_external_source: media_external_source || null,
          likes_count: 0,
          comments_count: 0,
          participants: 0
        };

        const { data: pool, error: poolError } = await adminClient
          .from('prediction_pools')
          .insert(poolData)
          .select()
          .single();

        if (poolError) {
          console.error('Prediction pool creation error:', poolError);
          return new Response(JSON.stringify({ error: 'Failed to create prediction pool', details: poolError.message }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        console.log('Prediction pool created:', pool);

        // Ensure we have an image URL - fetch from TMDB if not provided
        let finalImageUrl = media_image_url || null;
        if (isBookType(media_type) && isBookSource(media_external_source)) {
          finalImageUrl = (await resolveBookCover({
            media_type: "book", external_id: media_external_id, external_source: media_external_source,
            title: media_title || "", creator: media_creator, image_url: finalImageUrl || "",
          }, { mode: "missing", googleBooksKey: Deno.env.get("GOOGLE_BOOKS_API_KEY") })).image_url || null;
        } else if (!finalImageUrl && media_external_id && media_external_source === 'tmdb') {
          console.log('Fetching TMDB poster for prediction post...');
          finalImageUrl = await fetchTmdbPosterUrl(media_external_id, media_external_source);
        }

        // Create associated social post using admin client
        const postData = {
          user_id: appUser.id,
          content: prediction_question,
          post_type: 'prediction',
          prediction_pool_id: poolId,
          media_title: media_title || prediction_question.substring(0, 100),
          media_type: media_type || null,
          media_creator: media_creator || null,
          media_external_id: media_external_id || null,
          media_external_source: media_external_source || null,
          ...(canonicalMediaId ? { canonical_media_id: canonicalMediaId } : {}),
          ...mediaScope,
          visibility,
          contains_spoilers,
          image_url: finalImageUrl
        };

        const { data: post, error: postError } = await adminClient
          .from('social_posts')
          .insert(postData)
          .select()
          .single();

        if (postError) {
          console.error('Social post creation error:', postError);
          return new Response(JSON.stringify({ error: 'Failed to create social post', details: postError.message }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        console.log('Social post created for prediction:', post);

        // Check if this is user's first post and award referral bonus
        try {
          const { data: fullUser } = await adminClient
            .from('users')
            .select('referred_by, referral_rewarded')
            .eq('id', appUser.id)
            .single();

          if (fullUser?.referred_by && !fullUser?.referral_rewarded) {
            const { count } = await adminClient
              .from('social_posts')
              .select('id', { count: 'exact', head: true })
              .eq('user_id', appUser.id);

            if (count === 1) {
              console.log('First post! Awarding referral bonus to:', fullUser.referred_by);
              await adminClient.from('users').update({ referral_rewarded: true }).eq('id', appUser.id);
            }
          }
        } catch (referralError) {
          console.error('Referral check error (non-fatal):', referralError);
        }

        return new Response(JSON.stringify({ pool, post }), {
          status: 201,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // Handle polls
      if (type === 'poll' && poll_question && Array.isArray(poll_options) && poll_options.length >= 2) {
        const poolId = crypto.randomUUID();
        console.log('Creating poll with poolId:', poolId);
        
        // Create poll pool using admin client
        const poolData = {
          id: poolId,
          title: poll_question.substring(0, 100),
          type: 'vote',
          status: 'open',
          category: 'movie',
          icon: '🗳️',
          options: poll_options,
          points_reward: 10,
          origin_type: 'user',
          origin_user_id: appUser.id,
          media_external_id: media_external_id || null,
          media_external_source: media_external_source || null,
          likes_count: 0,
          comments_count: 0,
          participants: 0
        };

        const { data: pool, error: poolError } = await adminClient
          .from('prediction_pools')
          .insert(poolData)
          .select()
          .single();

        if (poolError) {
          console.error('Poll pool creation error:', poolError);
          return new Response(JSON.stringify({ error: 'Failed to create poll pool', details: poolError.message }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        console.log('Poll pool created:', pool);

        // Ensure we have an image URL - fetch from TMDB if not provided
        let pollImageUrl = media_image_url || null;
        if (isBookType(media_type) && isBookSource(media_external_source)) {
          pollImageUrl = (await resolveBookCover({
            media_type: "book", external_id: media_external_id, external_source: media_external_source,
            title: media_title || "", creator: media_creator, image_url: pollImageUrl || "",
          }, { mode: "missing", googleBooksKey: Deno.env.get("GOOGLE_BOOKS_API_KEY") })).image_url || null;
        } else if (!pollImageUrl && media_external_id && media_external_source === 'tmdb') {
          console.log('Fetching TMDB poster for poll post...');
          pollImageUrl = await fetchTmdbPosterUrl(media_external_id, media_external_source);
        }

        // Create associated social post using admin client
        const postData = {
          user_id: appUser.id,
          content: poll_question,
          post_type: 'poll',
          prediction_pool_id: poolId,
          media_title: media_title || poll_question.substring(0, 100),
          media_type: media_type || null,
          media_creator: media_creator || null,
          media_external_id: media_external_id || null,
          media_external_source: media_external_source || null,
          ...(canonicalMediaId ? { canonical_media_id: canonicalMediaId } : {}),
          ...mediaScope,
          visibility,
          contains_spoilers,
          image_url: pollImageUrl
        };

        const { data: post, error: postError } = await adminClient
          .from('social_posts')
          .insert(postData)
          .select()
          .single();

        if (postError) {
          console.error('Poll social post creation error:', postError);
          return new Response(JSON.stringify({ error: 'Failed to create poll post', details: postError.message }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        console.log('Social post created for poll:', post);

        // Check if this is user's first post and award referral bonus
        try {
          const { data: fullUser } = await adminClient
            .from('users')
            .select('referred_by, referral_rewarded')
            .eq('id', appUser.id)
            .single();

          if (fullUser?.referred_by && !fullUser?.referral_rewarded) {
            const { count } = await adminClient
              .from('social_posts')
              .select('id', { count: 'exact', head: true })
              .eq('user_id', appUser.id);

            if (count === 1) {
              console.log('First post! Awarding referral bonus to:', fullUser.referred_by);
              await adminClient.from('users').update({ referral_rewarded: true }).eq('id', appUser.id);
            }
          }
        } catch (referralError) {
          console.error('Referral check error (non-fatal):', referralError);
        }

        return new Response(JSON.stringify({ pool, post }), {
          status: 201,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // Handle all other post types (thought, rate-review, add-media)
      // Ensure we have an image URL - fetch from TMDB if not provided
      let regularPostImageUrl = media_image_url || null;
      if (isBookType(media_type) && isBookSource(media_external_source)) {
        regularPostImageUrl = (await resolveBookCover({
          media_type: "book", external_id: media_external_id, external_source: media_external_source,
          title: media_title || "", creator: media_creator, image_url: regularPostImageUrl || "",
        }, { mode: "missing", googleBooksKey: Deno.env.get("GOOGLE_BOOKS_API_KEY") })).image_url || null;
      } else if (!regularPostImageUrl && media_external_id && media_external_source === 'tmdb') {
        console.log('Fetching TMDB poster for regular post...');
        regularPostImageUrl = await fetchTmdbPosterUrl(media_external_id, media_external_source);
      }

      const postData = {
        user_id: appUser.id,
        content,
        post_type: type || 'update',
        rating: rating || null,
        media_title: media_title || null,
        media_type: media_type || null,
        media_creator: media_creator || null,
        image_url: regularPostImageUrl,
        media_external_id: media_external_id || null,
        media_external_source: media_external_source || null,
        ...(canonicalMediaId ? { canonical_media_id: canonicalMediaId } : {}),
        ...mediaScope,
        visibility,
        contains_spoilers,
        list_id: list_id || null,
        rec_category: rec_category || null,
        room_id: room_id || null
      };

      const { data: post, error: postError } = await adminClient
        .from('social_posts')
        .insert(postData)
        .select()
        .single();

      if (postError) {
        console.error('Post creation error:', postError);
        return new Response(JSON.stringify({ error: 'Failed to create post', details: postError.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      console.log('Post created:', post);

      // If this is a room post, notify all room followers (except the poster)
      if (room_id) {
        try {
          const [{ data: followers }, { data: room }] = await Promise.all([
            adminClient.from('room_follows').select('user_id').eq('room_id', room_id),
            adminClient.from('pools').select('name').eq('id', room_id).single(),
          ]);
          const roomName = room?.name || 'the room';
          const posterName = (appUser as any).display_name || appUser.user_name || 'Someone';
          const notifs = (followers || [])
            .filter((f: any) => f.user_id !== appUser.id)
            .map((f: any) => ({
              user_id: f.user_id,
              type: 'room_new_question',
              triggered_by_user_id: appUser.id,
              message: `${posterName} posted in ${roomName}`,
              list_id: room_id,
              read: false,
            }));
          if (notifs.length > 0) {
            await adminClient.from('notifications').insert(notifs);
          }
        } catch (notifError) {
          console.error('Room follower notification error (non-fatal):', notifError);
        }
      }

      // Award points for reviews only (10 points for reviews, no points for regular posts)
      try {
        if (type === 'rate-review' && rating) {
          await adminClient.rpc('add_user_points', {
            p_user_id: appUser.id,
            p_points: 10,
            p_reason: 'review'
          });
          console.log('Awarded 10 points for review');
        }
      } catch (pointsError) {
        console.error('Points award error (non-fatal):', pointsError);
      }

      // Check if this is user's first post and award referral bonus
      try {
        const { data: fullUser } = await adminClient
          .from('users')
          .select('referred_by, referral_rewarded')
          .eq('id', appUser.id)
          .single();

        if (fullUser?.referred_by && !fullUser?.referral_rewarded) {
          const { count } = await adminClient
            .from('social_posts')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', appUser.id);

          if (count === 1) {
            console.log('First post! Awarding referral bonus to:', fullUser.referred_by);
            await adminClient.from('users').update({ referral_rewarded: true }).eq('id', appUser.id);
          }
        }
      } catch (referralError) {
        console.error('Referral check error (non-fatal):', referralError);
      }

      return new Response(JSON.stringify(post), {
        status: 201,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

  } catch (error) {
    console.error('Unexpected error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});
