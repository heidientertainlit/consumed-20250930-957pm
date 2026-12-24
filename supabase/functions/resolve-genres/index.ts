/** Returns a title's genres, looking them up once and caching them in media_genres. */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getOrResolveGenres, SUPPORTED_GENRE_SOURCES } from '../_shared/genre-cache.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const svc = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: { user } } = await svc.auth.getUser(token);
  if (!user) return reply({ error: 'Sign in required' }, 401);

  const body = await req.json().catch(() => ({}));
  const source = String(body.external_source || '');
  const id = String(body.external_id || '');
  if (!SUPPORTED_GENRE_SOURCES.includes(source) || !/^[\w./:-]{1,80}$/.test(id) || id.includes('..')) {
    return reply({ canonical_genres: [], raw_genres: [] });
  }
  const type = ['movie', 'book', 'podcast'].find((t) => String(body.media_type || '').startsWith(t));
  if (!type) return reply({ canonical_genres: [], raw_genres: [] });

  await getOrResolveGenres(svc, source, id, type);
  const { data } = await svc.from('media_genres').select('canonical_genres, raw_genres')
    .eq('external_source', source).eq('external_id', id).maybeSingle();
  return reply(data || { canonical_genres: [], raw_genres: [] });
});
