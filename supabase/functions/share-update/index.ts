import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { isValidRating } from "../_shared/rating.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0'
};

function normType(t: string | null | undefined): string | null {
  if (!t) return null;
  const s = t.toLowerCase().trim().replace(/[\s_]+/g, '');
  if (s === 'tv' || s === 'tvshow' || s === 'series' || s === 'television') return 'tv';
  if (s === 'movie' || s === 'film') return 'movie';
  return t.toLowerCase().trim();
}

serve(async (req) => {
  // Handle CORS preflight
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

    // Get auth user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      console.error('Auth error:', userError);
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const accountAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Get or create app user
    let { data: appUser, error: appUserError } = await accountAdmin
      .from('users')
      .select('id, email, user_name')
      .eq('id', user.id)
      .single();

    if (appUserError && appUserError.code === 'PGRST116') {
      // User doesn't exist, create them
      console.log('Creating new user profile:', user.id);
      const { data: newUser, error: createError } = await accountAdmin
        .from('users')
        .insert({
          id: user.id,
          email: user.email,
          user_name: user.user_metadata?.user_name || user.email.split('@')[0] || 'user',
          first_name: user.user_metadata?.first_name || '',
          last_name: user.user_metadata?.last_name || '',
          display_name: user.user_metadata?.user_name || user.email.split('@')[0] || 'user'
        })
        .select('id, email, user_name')
        .single();

      if (createError) {
        console.error('Failed to create user:', createError);
        return new Response(JSON.stringify({ error: 'Failed to create user' }), {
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
      // Create a new social feed post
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

      const { content, media_title, media_type: rawMediaType, media_creator, media_image_url, rating: rawRating, media_external_id, media_external_source, contains_spoilers, list_id, type, prediction_question, prediction_options, poll_question, poll_options } = body;
      const rating = rawRating === 0 ? null : rawRating;
      if (rating != null && !isValidRating(rating)) {
        return new Response(JSON.stringify({ error: "Rating must be from 0.25 to 5 in quarter-star increments" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const media_type = normType(rawMediaType);

      console.log('Creating post for user:', appUser.id);
      console.log('Request body:', body);

      // Handle user-generated predictions
      if (type === 'prediction' && prediction_question && prediction_options && Array.isArray(prediction_options) && prediction_options.length >= 2) {
        // Create prediction pool
        const { data: pool, error: poolError } = await supabase
          .from('prediction_pools')
          .insert({
            question: prediction_question,
            type: 'prediction',
            options: prediction_options,
            status: 'open',
            points_reward: 20,
            origin_type: 'user',
            origin_user_id: appUser.id,
            media_title: media_title || null,
            media_type: media_type || null,
            media_creator: media_creator || null,
            media_image_url: media_image_url || null,
            media_external_id: media_external_id || null,
            media_external_source: media_external_source || null
          })
          .select()
          .single();

        if (poolError) {
          console.error('Prediction pool creation error:', poolError);
          return new Response(JSON.stringify({ error: poolError.message }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        // Create social post referencing the prediction pool
        const { data: post, error: postError } = await supabase
          .from('social_posts')
          .insert({
            user_id: appUser.id,
            content: prediction_question,
            post_type: 'prediction',
            prediction_pool_id: pool.id,
            media_title: media_title || null,
            media_type: media_type || null,
            media_creator: media_creator || null,
            image_url: media_image_url || null,
            media_external_id: media_external_id || null,
            media_external_source: media_external_source || null,
            contains_spoilers: contains_spoilers || false
          })
          .select()
          .single();

        if (postError) {
          console.error('Social post creation error for prediction:', postError);
          // Rollback: delete the orphaned prediction pool
          const { error: deleteError } = await supabase.from('prediction_pools').delete().eq('id', pool.id);
          if (deleteError) {
            console.error('Failed to rollback prediction pool:', deleteError);
            // Try with service role as fallback
            const supabaseAdmin = createClient(
              Deno.env.get('SUPABASE_URL') ?? '',
              Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
            );
            const { error: adminDeleteError } = await supabaseAdmin.from('prediction_pools').delete().eq('id', pool.id);
            if (adminDeleteError) {
              console.error('Failed to rollback prediction pool with admin:', adminDeleteError);
            }
          }
          return new Response(JSON.stringify({ error: postError.message }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        return new Response(JSON.stringify({ pool, post }), {
          status: 201,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      // Handle user-generated polls
      if (type === 'poll' && poll_question && poll_options && Array.isArray(poll_options) && poll_options.length >= 2) {
        // Create poll pool
        const { data: pool, error: poolError } = await supabase
          .from('prediction_pools')
          .insert({
            question: poll_question,
            type: 'poll',
            options: poll_options,
            status: 'open',
            points_reward: 10,
            origin_type: 'user',
            origin_user_id: appUser.id,
            media_title: media_title || null,
            media_type: media_type || null,
            media_creator: media_creator || null,
            media_image_url: media_image_url || null,
            media_external_id: media_external_id || null,
            media_external_source: media_external_source || null
          })
          .select()
          .single();

        if (poolError) {
          console.error('Poll creation error:', poolError);
          return new Response(JSON.stringify({ error: poolError.message }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        // Create social post referencing the poll pool
        const { data: post, error: postError } = await supabase
          .from('social_posts')
          .insert({
            user_id: appUser.id,
            content: poll_question,
            post_type: 'poll',
            prediction_pool_id: pool.id,
            media_title: media_title || null,
            media_type: media_type || null,
            media_creator: media_creator || null,
            image_url: media_image_url || null,
            media_external_id: media_external_id || null,
            media_external_source: media_external_source || null,
            contains_spoilers: contains_spoilers || false
          })
          .select()
          .single();

        if (postError) {
          console.error('Social post creation error for poll:', postError);
          // Rollback: delete the orphaned poll pool
          const { error: deleteError } = await supabase.from('prediction_pools').delete().eq('id', pool.id);
          if (deleteError) {
            console.error('Failed to rollback poll pool:', deleteError);
            // Try with service role as fallback
            const supabaseAdmin = createClient(
              Deno.env.get('SUPABASE_URL') ?? '',
              Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
            );
            const { error: adminDeleteError } = await supabaseAdmin.from('prediction_pools').delete().eq('id', pool.id);
            if (adminDeleteError) {
              console.error('Failed to rollback poll pool with admin:', adminDeleteError);
            }
          }
          return new Response(JSON.stringify({ error: postError.message }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }

        return new Response(JSON.stringify({ pool, post }), {
          status: 201,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const { data: post, error } = await supabase
        .from('social_posts')
        .insert({
          user_id: appUser.id,
          content,
          post_type: type || 'update',
          list_id: list_id || null,
          media_title,
          media_type,
          media_creator,
          image_url: media_image_url,
          rating,
          media_external_id: media_external_id || null,
          media_external_source: media_external_source || null,
          contains_spoilers: contains_spoilers || false
        })
        .select()
        .single();

      if (error) {
        console.error('Post creation error:', error);
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      console.log('Post created successfully:', post.id);

      // Extract @mentions and send notifications
      if (content) {
        // Whitelist pattern: @ must be at start OR preceded by allowed punctuation/whitespace
        // Allows: "@alex", " @alex", ",@alex", "(@alex", "FYI:@alex", "!@alex"
        // Blocks: "user@alex", "http://@alex", "?ref=@alex", "&id=@alex"
        const mentionPattern = /(^|[\s,;:!?(){}\[\]"'<>\-])@([\w.-]+)/g;
        const mentions: string[] = [];
        let match;
        
        while ((match = mentionPattern.exec(content)) !== null) {
          mentions.push(match[2]); // Group 2 is the username (group 1 is delimiter)
        }

        if (mentions.length > 0) {
          console.log('Found mentions:', mentions);
          
          // Look up user IDs for mentioned usernames
          const { data: mentionedUsers } = await supabase
            .from('public_user_profiles')
            .select('id, user_name')
            .in('user_name', mentions);

          if (mentionedUsers && mentionedUsers.length > 0) {
            // Send notification to each mentioned user (excluding post author)
            for (const mentionedUser of mentionedUsers) {
              if (mentionedUser.id !== appUser.id) { // Don't notify if mentioning yourself
                try {
                  const notifResponse = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-notification`, {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'Authorization': `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`
                    },
                    body: JSON.stringify({
                      userId: mentionedUser.id,
                      type: 'mention',
                      triggeredByUserId: appUser.id,
                      message: `${appUser.user_name} mentioned you in a post`,
                      postId: post.id
                    })
                  });
                  
                  if (!notifResponse.ok) {
                    console.error('Failed to send mention notification:', await notifResponse.text());
                  }
                } catch (notifError) {
                  console.error('Error sending mention notification:', notifError);
                }
              }
            }
          }
        }
      }

      // Also save rating to unified media_ratings table for Entertainment DNA
      if (rating && media_external_id && media_external_source && media_title && media_type) {
        console.log('Saving rating to media_ratings table...');
        
        // Check if rating already exists
        const { data: existingRating } = await supabase
          .from('media_ratings')
          .select('id')
          .eq('user_id', appUser.id)
          .eq('media_external_id', media_external_id)
          .eq('media_external_source', media_external_source)
          .maybeSingle();

        if (existingRating) {
          // Update existing rating
          const { error: updateError } = await supabase
            .from('media_ratings')
            .update({
              rating,
              media_title,
              media_type,
              updated_at: new Date().toISOString()
            })
            .eq('id', existingRating.id);

          if (updateError) {
            console.error('Failed to update media_ratings:', updateError);
          } else {
            console.log('Updated existing rating in media_ratings');
          }
        } else {
          // Create new rating
          const { error: insertError } = await supabase
            .from('media_ratings')
            .insert({
              user_id: appUser.id,
              media_external_id,
              media_external_source,
              media_title,
              media_type,
              rating
            });

          if (insertError) {
            console.error('Failed to insert into media_ratings:', insertError);
          } else {
            console.log('Created new rating in media_ratings');
          }
        }
      }
      return new Response(JSON.stringify({ post }), {
        status: 201,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('Share update function error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});
