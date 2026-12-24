
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { resolveCanonicalMedia } from '../_shared/canonical-media.ts';
import { isAllowedCatalogVideo } from '../_shared/catalog-content-safety.ts';
import { createCatalogVideoGate } from '../_shared/catalog-video-classification.ts';
import { mediaPopularityBonus, mediaRecencyBonus, orderMediaSearchResults } from '../_shared/media-search-ranking.ts';
import { googleBookEdition, sameBookEdition, type BookEdition } from '../_shared/book-cover-candidates.ts';
import { buildShowSeasonCandidates, findMatchingTvSeason } from '../_shared/tv-season-match.ts';

const catalogVideoGate = createCatalogVideoGate({
  tmdbKey: () => Deno.env.get('TMDB_API_KEY'),
  modelKey: () => Deno.env.get('OPENAI_API_KEY'),
  fetcher: (input, init) => fetch(input, init),
});

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};

const CANONICAL_RESOLUTION_CONCURRENCY = 4;
const CANONICAL_RESOLUTION_LIMIT = 6;
const KNOWN_CANONICAL_LOOKUP_LIMIT = 60;
const SYNCHRONOUS_CANONICAL_RESOLUTION_LIMIT = 30;

const BOOK_VOLUME_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
};

function parseRomanNumeral(value: string): number | null {
  if (!/^[ivxlcdm]+$/i.test(value)) return null;
  const numerals: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
  let total = 0;
  let previous = 0;
  for (const character of value.toLowerCase().split('').reverse()) {
    const current = numerals[character];
    total += current < previous ? -current : current;
    previous = current;
  }
  return total > 0 ? total : null;
}

function extractBookVolumeNumber(...values: unknown[]): number | null {
  const text = values.filter((value): value is string => typeof value === 'string' && !!value.trim()).join(' ');
  const match = /(?:volume|vol\.?|book|bk\.?|#)\s*[:#.-]?\s*(\d+(?:\.\d+)?|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/i.exec(text);
  if (!match) return null;
  if (/^\d/.test(match[1])) return Number(match[1]);
  return BOOK_VOLUME_WORDS[match[1].toLowerCase()] ?? parseRomanNumeral(match[1]);
}

function bookSeriesKey(title: unknown): string {
  if (typeof title !== 'string') return '';
  return title
    .replace(/\s*[:(),-]?\s*(?:volume|vol\.?|book|bk\.?|#)\s*[:#.-]?\s*(?:\d+(?:\.\d+)?|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b.*$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalAdmin() {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function addKnownCanonicalIdentities(results: any[]): Promise<any[]> {
  const admin = canonicalAdmin();
  if (!admin) return results;
  const candidates = results
    .filter((result) =>
      result?.type !== 'book_series'
      && result?.external_source !== 'openai'
      && result?.external_id != null
      && typeof result?.external_source === 'string',
    )
    .slice(0, KNOWN_CANONICAL_LOOKUP_LIMIT)
    .map((result) => ({
      external_source: result.external_source,
      external_id: String(result.external_id),
    }));
  if (!candidates.length) return results;
  const { data, error } = await admin.rpc('resolve_media_canonical_batch', { p_items: candidates });
  if (error) {
    console.error('Known canonical identity lookup failed:', error);
    return results;
  }
  const known = new Map(
    (data || []).map((row: any) => [
      `${String(row.external_source).toLowerCase().trim()}:${String(row.external_id).trim()}`,
      row,
    ]),
  );
  return results.map((result) => {
    const row = known.get(`${String(result?.external_source || '').toLowerCase().trim()}:${String(result?.external_id || '').trim()}`) as any;
    return row ? {
      ...result,
      canonical_media_id: row.canonical_media_id,
      source_verified: row.source_verified,
      verified_metadata: row.source_verified ? row.verified_metadata : null,
      fingerprint: row.fingerprint,
    } : result;
  });
}

/**
 * Canonical resolution is deliberately a post-search operation: only results
 * that survived ranking are eligible, and one failed persistence/enrichment
 * must never turn a successful provider search into a failed response.
 */
async function addCanonicalIdentities(
  results: any[],
  options: { limit?: number; trustProviderResult?: boolean; unresolvedOnly?: boolean } = {},
): Promise<any[]> {
  const admin = canonicalAdmin();
  if (!admin) {
    console.warn('Skipping canonical media resolution: service-role configuration is unavailable');
    return results;
  }
  const enriched = [...results];
  const candidates = results
    .map((result, index) => ({ result, index }))
    // OpenAI fallbacks are suggestions rather than provider evidence. Book
    // series are synthetic groupings and intentionally remain untouched.
    .filter(({ result }) =>
      result?.type !== 'book_series'
      && result?.external_source !== 'openai'
      && typeof result?.title === 'string' && result.title.trim()
      && result?.external_id != null && String(result.external_id).trim()
      && typeof result?.external_source === 'string' && result.external_source.trim()
      && (!options.unresolvedOnly || !result.canonical_media_id),
    )
    .slice(0, options.limit ?? CANONICAL_RESOLUTION_LIMIT);

  let next = 0;
  const worker = async () => {
    while (next < candidates.length) {
      const candidate = candidates[next++];
      const item = candidate.result;
      try {
        const resolution = await resolveCanonicalMedia(admin, {
          externalSource: item.external_source,
          externalId: String(item.external_id),
          mediaType: item.type,
          title: item.title,
          creator: item.creator || null,
          description: item.description || null,
          genres: Array.isArray(item.categories)
            ? item.categories
            : Array.isArray(item.genres)
              ? item.genres
              : item.primaryGenreName ? [item.primaryGenreName] : [],
          year: item.year || item.release_date || null,
          verifiedSourceMetadata: options.trustProviderResult ? {
            title: item.title,
            creator: item.creator || null,
            description: item.description || null,
            subjects: Array.isArray(item.categories) ? item.categories : Array.isArray(item.genres) ? item.genres : [],
            collection: item.series || item.collection || null,
            isbn_identifiers: Array.isArray(item.isbn_identifiers) ? item.isbn_identifiers : [],
            open_library_work_id: item.open_library_work_id || null,
            release_year: item.year || item.release_date || null,
          } : undefined,
        });
        // Retain every provider field exactly as returned, while making the
        // source-backed identity data available to downstream callers.
        enriched[candidate.index] = {
          ...item,
          canonical_media_id: resolution.canonicalMediaId,
          source_verified: resolution.sourceVerified,
          verified_metadata: resolution.sourceVerified ? resolution.metadata : null,
          fingerprint: resolution.fingerprint,
        };
      } catch (error) {
        console.error('Canonical media resolution failed:', {
          source: item.external_source,
          externalId: item.external_id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  };

  await Promise.all(
    Array.from(
      { length: Math.min(CANONICAL_RESOLUTION_CONCURRENCY, candidates.length) },
      () => worker(),
    ),
  );
  return enriched;
}

// Content filter helper
function isContentAppropriate(item: any, type: string): boolean {
  if (type === 'movie' || type === 'tv') {
    return isAllowedCatalogVideo(item);
  }
  return true;
}

// Levenshtein distance for fuzzy matching
function levenshteinDistance(a: string, b: string): number {
  const matrix: number[][] = [];
  
  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }
  
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  
  return matrix[b.length][a.length];
}

// Calculate fuzzy match score (0-1, higher is better)
function fuzzyMatchScore(query: string, title: string): number {
  const q = query.toLowerCase().trim();
  const t = title.toLowerCase().trim();
  
  // Exact match
  if (t === q) return 1.0;
  
  // Contains match
  if (t.includes(q) || q.includes(t)) return 0.9;
  
  // Levenshtein-based similarity
  const distance = levenshteinDistance(q, t);
  const maxLen = Math.max(q.length, t.length);
  const similarity = 1 - (distance / maxLen);
  
  return similarity;
}

// Fetch with timeout helper
async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs: number = 5000): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  
  try {
    let query: string | null = null;
    let type: string | null = null;
    
    let includeBookSeries = false;
    // Guard so the typo-correction fallback (below) only ever retries ONCE.
    let alreadyCorrected = false;

    if (req.method === 'GET') {
      const url = new URL(req.url);
      query = url.searchParams.get('query');
      type = url.searchParams.get('type');
      includeBookSeries = url.searchParams.get('include_book_series') === 'true';
      alreadyCorrected = url.searchParams.get('_corrected') === 'true';
    } else {
      const body = await req.json();
      query = body.query;
      type = body.type;
      includeBookSeries = body.include_book_series === true;
      alreadyCorrected = body._corrected === true;
    }
    
    if (!query || query.trim().length === 0) {
      return new Response(JSON.stringify({ results: [] }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Detect media type hints in query BEFORE stripping them
    // NOTE: avoid generic words like "watch"/"show" that appear in titles
    const queryHasBook = /\b(book|novel|read)\b/i.test(query);
    const queryHasMovie = /\b(movie|film)\b/i.test(query);
    const queryHasMusic = /\b(song|album|music|listen)\b/i.test(query);
    // "series" alone is ambiguous (book series, film series, TV series) — never treat it as a TV-only hint
    const queryHasTv = /\b(tv show|television)\b/i.test(query);
    const queryHasPodcast = /\b(podcast|podcasts)\b/i.test(query);
    const queryHasYoutube = /\b(youtube|youtuber|youtubers|yt channel)\b/i.test(query);
    
    // Strip type keywords from query for cleaner API searches
    // e.g., "anne of green gables book" → "anne of green gables"
    const cleanedQuery = query
      .replace(/\b(book|novel|read|movie|film|song|album|music|listen|tv show|television|podcast|podcasts|youtube|youtuber|youtubers|yt channel)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    
    // Use cleaned query for API calls, but keep original for logging
    const searchQuery = cleanedQuery.length > 2 ? cleanedQuery : query;

    // Roman numeral helper — converts trailing roman numeral (I–XX) to an integer
    const romanToInt = (s: string): number | null => {
      const lower = s.toLowerCase().trim();
      if (!/^[ivxl]+$/.test(lower) || lower.length > 5) return null;
      const map: Record<string, number> = { i: 1, v: 5, x: 10, l: 50 };
      let result = 0;
      for (let k = 0; k < lower.length; k++) {
        const cur = map[lower[k]] ?? 0;
        const nxt = map[lower[k + 1]] ?? 0;
        if (nxt > cur) result -= cur; else result += cur;
      }
      return result > 0 && result <= 20 ? result : null;
    };

    // Detect roman numeral sequel at end of cleaned query: "Star Wars IV", "Rocky III"
    const romanSeqMatch = /^(.+?)\s+([ivxl]{1,5})$/i.exec(searchQuery.trim());
    const romanSeqNum = romanSeqMatch ? romanToInt(romanSeqMatch[2]) : null;

    // Build a TMDB-normalised query: replace trailing roman numeral with Arabic so TMDB
    // returns the right installment. "Star Wars IV" → TMDB gets "Star Wars 4".
    const tmdbSearchQuery = (romanSeqNum !== null && romanSeqMatch)
      ? `${romanSeqMatch[1].trim()} ${romanSeqNum}`
      : searchQuery;

    // Pre-detect Arabic sequel number so the TMDB promise can use it for a secondary search.
    // e.g. "star wars 4" → earlySeqBase="star wars", earlySeqNum=4 → also search "star wars episode 4"
    const earlyArabicMatch = /^(.+?)\s+(\d{1,2})$/.exec(searchQuery.toLowerCase().trim());
    const earlyArabicNum = earlyArabicMatch ? parseInt(earlyArabicMatch[2], 10) : null;
    const earlySeqNum: number | null = (earlyArabicNum && earlyArabicNum <= 20) ? earlyArabicNum : romanSeqNum;
    const earlySeqBase: string | null = earlySeqNum
      ? ((earlyArabicNum && earlyArabicNum <= 20) ? earlyArabicMatch![1] : romanSeqMatch?.[1] ?? null)?.trim() ?? null
      : null;
    // "star wars episode 4" — the secondary TMDB query that returns properly titled installments
    const tmdbEpisodeQuery: string | null = (earlySeqBase && earlySeqNum) ? `${earlySeqBase} episode ${earlySeqNum}` : null;

    // Convert a number to its Roman numeral string (1–20) for title matching
    const intToRoman = (n: number): string => {
      const vals = [10,'x',9,'ix',5,'v',4,'iv',1,'i'];
      let result = '';
      for (let i = 0; i < vals.length; i += 2) {
        while (n >= (vals[i] as number)) { result += vals[i + 1]; n -= (vals[i] as number); }
      }
      return result;
    };
    // Strings that the correctly-numbered installment's title should contain
    // e.g. earlySeqNum=4 → seqTitleTokens=["4","iv"]
    const seqTitleTokens: string[] = earlySeqNum
      ? [String(earlySeqNum), intToRoman(earlySeqNum)]
      : [];
    // Returns true if a title string contains the target sequel number (Arabic or Roman, word-boundary)
    const titleContainsSeqNum = (title: string): boolean => {
      if (!seqTitleTokens.length) return false;
      const t = title.toLowerCase();
      return seqTitleTokens.some(tok => {
        const re = new RegExp(`(?<![a-z0-9])${tok}(?![a-z0-9])`);
        return re.test(t);
      });
    };

    console.log('Original query:', query, '| Cleaned query:', searchQuery, '| TMDB query:', tmdbSearchQuery, '| Episode query:', tmdbEpisodeQuery, '| Type hints:', { queryHasBook, queryHasMovie, queryHasMusic, queryHasTv, queryHasPodcast });

    // NOTE: When the caller passes no explicit type ("All" filter) we intentionally do
    // NOT collapse the search to a single source based on query keywords. Words like
    // "song", "book", or "movie" are frequently part of a real title (e.g. "Song Sung
    // Blue", "The Book Thief", "A Quiet Place") rather than a genuine category hint, and
    // hard-narrowing would skip every other source — hiding the correct result entirely
    // (e.g. searching "song sung blues" returned only unrelated music and never the movie).
    // Instead we search ALL sources and let the relevance scoring below apply a +40 boost
    // to the hinted type (see the `queryHas*` boosts in the scoring step), so the right
    // category still floats to the top without excluding anything.
    // Explicit type filters passed by the caller (Movie / TV / Book / Music / ...) are
    // unaffected — this only governs the "All" path.

    // Collect results by type first, then merge in desired order
    const bookResults: any[] = [];
    const bookSeriesResults: any[] = [];
    const movieTvResults: any[] = [];
    const blockedMovieTvIds = new Set<string>();
    const podcastResults: any[] = [];
    const musicResults: any[] = [];
    const youtubeResults: any[] = [];
    const gamingResults: any[] = [];
    const sportsResults: any[] = [];
    const errors: string[] = [];

    // Create all search promises to run in parallel
    const searchPromises: Promise<void>[] = [];

    // TMDB Search (movies and TV)
    if (!type || type === 'movie' || type === 'tv') {
      searchPromises.push((async () => {
        try {
          const tmdbKey = Deno.env.get('TMDB_API_KEY');
          if (tmdbKey) {
            // TMDB supports two auth styles:
            //   v3 API key  → short alphanumeric, passed as ?api_key= query param
            //   v4 Bearer   → long JWT token, passed as Authorization: Bearer header
            // We send the key BOTH ways so either format works without any reconfiguration.
            // Narrow at the provider, before its first-page limit. Filtering a
            // mixed page afterward can leave Movies with just one result.
            const tmdbSearchType = type === 'movie' || type === 'tv' ? type : 'multi';
            const tmdbUrl = `https://api.themoviedb.org/3/search/${tmdbSearchType}?api_key=${tmdbKey}&query=${encodeURIComponent(tmdbSearchQuery)}&page=1&include_adult=false`;
            const tmdbResponse = await fetchWithTimeout(
              tmdbUrl,
              { headers: { 'Authorization': `Bearer ${tmdbKey}` } },
              6000
            );
            console.log('TMDB response status:', tmdbResponse.status, 'query:', tmdbSearchQuery);
            if (tmdbResponse.ok) {
              const tmdbData = await tmdbResponse.json();
              console.log('TMDB results count:', tmdbData.results?.length ?? 0);
              tmdbData.results?.slice(0, 25).forEach((rawItem: any) => {
                // Typed search responses omit media_type; mixed responses do not.
                const item = { ...rawItem, media_type: tmdbSearchType === 'multi' ? rawItem.media_type : tmdbSearchType };
                if ((item.media_type === 'movie' || item.media_type === 'tv') && isContentAppropriate(item, item.media_type)) {
                  const releaseDate = item.release_date || item.first_air_date || '';
                  const year = releaseDate ? releaseDate.substring(0, 4) : '';
                  // Use the longer of title vs original_title — TMDB sometimes returns
                  // a short localized title when the original_title has the full subtitle.
                  // e.g. title:"Star Wars" but original_title:"Star Wars: Episode IV - A New Hope"
                  const rawTitle = item.title || item.name || '';
                  const rawOriginal = item.original_title || item.original_name || '';
                  const bestTitle = rawOriginal.length > rawTitle.length ? rawOriginal : rawTitle;
                  console.log('TMDB item:', rawTitle, '| original:', rawOriginal, '| chosen:', bestTitle, '| id:', item.id);
                  movieTvResults.push({
                    title: bestTitle,
                    type: item.media_type === 'movie' ? 'movie' : 'tv',
                    media_subtype: item.media_type === 'tv' ? 'series' : null,
                    creator: '',
                    year: year || null,
                    poster_url: item.poster_path ? `https://image.tmdb.org/t/p/w300${item.poster_path}` : '',
                    external_id: item.id?.toString(),
                    external_source: 'tmdb',
                    description: item.overview,
                    popularity: item.popularity ?? 0,
                    vote_count: item.vote_count ?? 0,
                    release_date: releaseDate || null
                  });
                }
              });
              console.log('TMDB movie/TV results added:', movieTvResults.length);

              // Title enrichment: for movie results whose title is shorter than the search
              // query (suggesting a subtitle was omitted), fetch the full movie details from
              // TMDB to get the canonical title — e.g. "Star Wars" → "Star Wars: Episode IV – A New Hope"
              const sigQueryWordCount = searchQuery.trim().split(/\s+/).filter(w => w.length > 2).length;
              const enrichCandidates = movieTvResults
                .filter((r: any) => r.external_source === 'tmdb' && r.type === 'movie')
                .filter((r: any) => {
                  const titleWordCount = (r.title || '').trim().split(/\s+/).length;
                  return sigQueryWordCount > titleWordCount; // title looks incomplete relative to query
                })
                .slice(0, 3); // only enrich top 3 to keep latency low

              if (enrichCandidates.length > 0) {
                await Promise.all(enrichCandidates.map(async (r: any) => {
                  try {
                    const detailResp = await fetchWithTimeout(
                      `https://api.themoviedb.org/3/movie/${r.external_id}?api_key=${tmdbKey}&language=en-US`,
                      { headers: { 'Authorization': `Bearer ${tmdbKey}` } },
                      3000
                    );
                    if (detailResp.ok) {
                      const detail = await detailResp.json();
                      if (!isContentAppropriate(detail, 'movie')) {
                        blockedMovieTvIds.add(`movie:${r.external_id}`);
                        return;
                      }
                      const fullTitle = detail.title || '';
                      if (fullTitle.length > (r.title || '').length) {
                        console.log('Enriched title:', r.title, '→', fullTitle);
                        r.title = fullTitle;
                      }
                    }
                  } catch (_) { /* ignore — enrich is best-effort */ }
                }));
              }
            } else {
              const errText = await tmdbResponse.text().catch(() => '');
              console.error('TMDB non-ok response:', tmdbResponse.status, errText.substring(0, 200));
            }

            // Secondary TMDB search for sequel queries: "star wars 4" → also try "star wars episode 4"
            // This surfaces the properly-titled installment (e.g. "Star Wars: Episode IV - A New Hope")
            if (tmdbEpisodeQuery) {
              try {
                const episodeUrl = `https://api.themoviedb.org/3/search/${tmdbSearchType}?api_key=${tmdbKey}&query=${encodeURIComponent(tmdbEpisodeQuery)}&page=1&include_adult=false`;
                const episodeResp = await fetchWithTimeout(episodeUrl, { headers: { 'Authorization': `Bearer ${tmdbKey}` } }, 5000);
                if (episodeResp.ok) {
                  const episodeData = await episodeResp.json();
                  episodeData.results?.slice(0, 10).forEach((rawItem: any) => {
                    const item = { ...rawItem, media_type: tmdbSearchType === 'multi' ? rawItem.media_type : tmdbSearchType };
                    if (item.media_type !== 'movie' && item.media_type !== 'tv') return;
                    if (!isContentAppropriate(item, item.media_type)) return;
                    const itemId = item.id?.toString();
                    const episodeTitle = item.title || item.name || '';
                    const releaseDate = item.release_date || item.first_air_date || '';
                    // Check if this ID already exists in movieTvResults from the primary search
                    // Only award the _episode_match boost if this result's title actually
                    // contains the target number (Arabic or Roman). This prevents Episode V
                    // from stealing the boost when we searched for Episode 4.
                    const isCorrectInstallment = titleContainsSeqNum(episodeTitle);
                    const existingIdx = movieTvResults.findIndex((r: any) => r.external_id === itemId);
                    if (existingIdx !== -1) {
                      // Same TMDB ID found — upgrade to the episode-titled version if it's longer/better
                      // e.g. "Star Wars" → "Star Wars: Episode IV - A New Hope"
                      const existingTitle = movieTvResults[existingIdx].title || '';
                      if (episodeTitle.length > existingTitle.length) {
                        movieTvResults[existingIdx].title = episodeTitle;
                      }
                      if (isCorrectInstallment) {
                        movieTvResults[existingIdx]._episode_match = true;
                      }
                    } else {
                      // New result not seen in primary search — add it
                      movieTvResults.push({
                        title: episodeTitle,
                        type: item.media_type === 'movie' ? 'movie' : 'tv',
                        media_subtype: item.media_type === 'tv' ? 'series' : null,
                        creator: '',
                        year: releaseDate ? releaseDate.substring(0, 4) : null,
                        poster_url: item.poster_path ? `https://image.tmdb.org/t/p/w300${item.poster_path}` : '',
                        external_id: itemId,
                        external_source: 'tmdb',
                        description: item.overview,
                        popularity: item.popularity ?? 0,
                        vote_count: item.vote_count ?? 0,
                        release_date: releaseDate || null,
                        _episode_match: isCorrectInstallment
                      });
                    }
                  });
                  console.log('TMDB episode-query pass done, total results:', movieTvResults.length);
                }
              } catch (epErr) {
                console.error('TMDB episode secondary search error:', epErr);
              }
            }

            // Secondary TMDB fallback for "Show + Season Name" queries (e.g. "Dimension 20 Neverafter",
            // "American Horror Story Coven") — ONLY runs when primary TMDB search returned 0 results
            // and the query is not already a numbered sequel search.
            if (movieTvResults.length === 0 && !tmdbEpisodeQuery && (!type || type === 'tv' || type === 'all')) {
              const seasonCandidates = buildShowSeasonCandidates(tmdbSearchQuery);
              for (const candidate of seasonCandidates) {
                if (movieTvResults.length > 0) break;
                try {
                  const prefixUrl = `https://api.themoviedb.org/3/search/tv?api_key=${tmdbKey}&query=${encodeURIComponent(candidate.showPrefix)}&page=1&include_adult=false`;
                  const prefixResp = await fetchWithTimeout(prefixUrl, { headers: { 'Authorization': `Bearer ${tmdbKey}` } }, 2500);
                  if (!prefixResp.ok) continue;
                  const prefixData = await prefixResp.json();
                  const topShows = (prefixData.results || [])
                    .filter((item: any) => item?.id && isContentAppropriate({ ...item, media_type: 'tv' }, 'tv'))
                    .slice(0, 2);
                  for (const show of topShows) {
                    const detailsUrl = `https://api.themoviedb.org/3/tv/${show.id}?api_key=${tmdbKey}`;
                    const detailsResp = await fetchWithTimeout(detailsUrl, { headers: { 'Authorization': `Bearer ${tmdbKey}` } }, 2500);
                    if (!detailsResp.ok) continue;
                    const details = await detailsResp.json();
                    const matchedSeason = findMatchingTvSeason(details.seasons, candidate.seasonQuery);
                    if (matchedSeason) {
                      const releaseDate = show.first_air_date || details.first_air_date || '';
                      movieTvResults.push({
                        title: show.name || details.name || candidate.showPrefix,
                        type: 'tv',
                        media_subtype: 'series',
                        creator: '',
                        year: releaseDate ? releaseDate.substring(0, 4) : null,
                        poster_url: (show.poster_path || details.poster_path) ? `https://image.tmdb.org/t/p/w300${show.poster_path || details.poster_path}` : '',
                        external_id: String(show.id),
                        external_source: 'tmdb',
                        description: show.overview || details.overview || '',
                        popularity: show.popularity ?? details.popularity ?? 0,
                        vote_count: show.vote_count ?? details.vote_count ?? 0,
                        release_date: releaseDate || null,
                        matched_season_number: matchedSeason.seasonNumber,
                        matched_season_name: matchedSeason.seasonName,
                        _season_match: true,
                      });
                      console.log('TMDB show+season fallback matched:', show.name, '→', matchedSeason.seasonName);
                      break;
                    }
                  }
                } catch (seasonErr) {
                  console.error('TMDB show+season fallback error:', seasonErr);
                }
              }
            }
          } else {
            console.warn('TMDB_API_KEY not set in environment');
          }

          // OpenAI fallback — only when TMDB returns nothing, and ONLY for real known titles.
          // Prompt explicitly forbids hallucination: if OpenAI isn't certain a title exists, it must return [].
          if (movieTvResults.length === 0) {
            const openaiKey = Deno.env.get('OPENAI_API_KEY');
            if (openaiKey) {
              try {
                const targetType = type === 'tv' ? 'TV show' : 'movie or TV show';
                const openaiMovieResponse = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
                  method: 'POST',
                  headers: {
                    'Authorization': `Bearer ${openaiKey}`,
                    'Content-Type': 'application/json'
                  },
                  body: JSON.stringify({
                    model: 'gpt-4o-mini',
                    messages: [{
                      role: 'system',
                      content: `You are a film and TV database assistant. ONLY return results for real, existing ${targetType}s that you are certain exist. Do NOT invent, fabricate, or guess titles — if you are not confident a title is a real film or TV show, return an empty array. If the query appears to be a person's name, a YouTube channel, a brand, or anything that is not a film/TV show title, return []. Each result object must have: title (string, exact real title), type ("movie" or "tv"), year (4-digit string or null), creator (director/showrunner or empty string), description (one real sentence synopsis). Return ONLY a valid JSON array, no markdown, no explanation.`
                    }, {
                      role: 'user',
                      content: `Search: "${searchQuery}"`
                    }],
                    temperature: 0,
                    max_tokens: 600
                  })
                }, 8000);

                if (openaiMovieResponse.ok) {
                  const openaiMovieData = await openaiMovieResponse.json();
                  const raw = openaiMovieData.choices?.[0]?.message?.content?.trim() || '[]';
                  try {
                    const suggestions: any[] = JSON.parse(raw);
                    suggestions.slice(0, 8).forEach((item: any) => {
                      if (!item.title || !isContentAppropriate(item, item.type === 'tv' ? 'tv' : 'movie')) return;
                      movieTvResults.push({
                        title: item.title,
                        type: item.type === 'tv' ? 'tv' : 'movie',
                        creator: item.creator || '',
                        year: item.year || null,
                        poster_url: '',
                        external_id: `openai-${(item.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${item.year || 'unknown'}`,
                        external_source: 'openai',
                        description: item.description || '',
                        popularity: 5,
                        vote_count: 0,
                        release_date: item.year ? `${item.year}-01-01` : null
                      });
                    });
                    console.log('OpenAI movie/TV fallback returned:', movieTvResults.length, 'results');
                  } catch (_) { /* ignore parse errors */ }
                }
              } catch (error) {
                console.error('OpenAI movie/TV fallback error:', error);
              }
            }
          }
        } catch (error) {
          console.error('TMDB search error:', error);
          errors.push('tmdb');
        }
      })());
    }

    // Book Search: Google Books + Open Library run in PARALLEL and results are merged.
    // Open Library is NOT a fallback — it runs every time so self-published and
    // indie books (e.g. "Emma M. Lion") are always included even when Google Books
    // returns 0 results or only returns unrelated titles.
    if (!type || type === 'book') {
      searchPromises.push((async () => {
        const googleBooksApiKey = Deno.env.get('GOOGLE_BOOKS_API_KEY');
        // Request-local matching evidence from responses already fetched below.
        // Keep it out of public results and do not add artwork network requests.
        const artworkEditions = new Map<string, BookEdition>();
        const rememberGoogleEditions = (items: any[]) => {
          for (const item of items) if (item?.id) {
            artworkEditions.set(`googlebooks:${item.id}`, googleBookEdition(item));
          }
        };
        const rememberLibraryEditions = (docs: any[]) => {
          for (const doc of docs) if (typeof doc?.key === 'string' && /^\/works\/OL\d+W$/.test(doc.key)) {
            artworkEditions.set(`openlibrary:${doc.key}`, {
              title: doc.title || '', subtitle: doc.subtitle || '', authors: doc.author_name || [],
              work_id: doc.key, isbns: [],
              images: doc.cover_i ? [`https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`] : [],
              // Work-wide ISBN/language arrays do not identify the pictured edition.
            });
          }
        };

        // --- Smart query building ---
        // We always use the plain q= primary query + intitle: secondary.
        // We do NOT send inauthor: queries — Google Books ignores the constraint for many
        // inputs and returns millions of garbage results (e.g. inauthor:"emma m lion" → 1M hits),
        // polluting the result pool with Shakespeare, Bible, etc. The primary q= search
        // already surfaces author-named results well (e.g. "stephen king" returns his books).
        let gbPrimaryQuery = searchQuery;

        const byMatch = /^(.+?)\s+by\s+(.+)$/i.exec(searchQuery);
        if (byMatch) {
          // "Title by Author" phrasing → use combined intitle+inauthor for precision
          gbPrimaryQuery = `intitle:${byMatch[1].trim()}+inauthor:${byMatch[2].trim()}`;
        }

        // Helper to extract series name from a Google Books volume
        const extractSeries = (volumeInfo: any): string | null => {
          const subtitle = volumeInfo.subtitle || '';
          if (/series|saga|chronicles|trilogy|book \d|vol\.|volume \d/i.test(subtitle)) return subtitle;
          if (volumeInfo.seriesInfo?.volumeSeries?.[0]?.seriesId) return volumeInfo.seriesInfo.volumeSeries[0].seriesId;
          return null;
        };

        // Normalise a title for deduplication (lowercase, strip punctuation/articles)
        const normTitle = (t: string) => t.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
        const googleBookIsbns = (volumeInfo: any): string[] =>
          Array.isArray(volumeInfo?.industryIdentifiers)
            ? volumeInfo.industryIdentifiers
              .filter((identifier: any) => identifier?.type === 'ISBN_10' || identifier?.type === 'ISBN_13')
              .map((identifier: any) => identifier.identifier)
              .filter((identifier: unknown): identifier is string => typeof identifier === 'string' && !!identifier)
            : [];

        // --- Fire all book searches in parallel ---
        const gbPrimaryPromise = googleBooksApiKey ? (async () => {
          try {
            const gbUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(gbPrimaryQuery)}&maxResults=20&printType=books&key=${googleBooksApiKey}`;
            const res = await fetchWithTimeout(gbUrl, {}, 5000);
            if (!res.ok) { console.error('Google Books primary error:', res.status); return []; }
            const data = await res.json();
            console.log('Google Books (primary) items:', data.items?.length ?? 0);
            rememberGoogleEditions(data.items || []);
            return (data.items || []).slice(0, 15).filter((item: any) => item.volumeInfo && isContentAppropriate(item.volumeInfo, 'book')).map((item: any) => {
              const v = item.volumeInfo;
              return { title: v.title, type: 'book', creator: v.authors?.[0] || 'Unknown Author', poster_url: v.imageLinks?.thumbnail ? v.imageLinks.thumbnail.replace('http://','https://') : (v.imageLinks?.smallThumbnail ? v.imageLinks.smallThumbnail.replace('http://','https://') : ''), external_id: item.id, external_source: 'googlebooks', description: v.description?.substring(0, 200) || '', release_date: v.publishedDate || null, ratings_count: v.ratingsCount ?? 0, page_count: v.pageCount || 0, series: extractSeries(v), subtitle: v.subtitle || '', categories: v.categories || [], isbn_identifiers: googleBookIsbns(v) };
            });
          } catch (e) { console.error('Google Books primary error:', e); return []; }
        })() : Promise.resolve([]);

        const gbIntitlePromise = googleBooksApiKey ? (async () => {
          try {
            const titleUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(`intitle:${searchQuery}`)}&maxResults=10&printType=books&key=${googleBooksApiKey}`;
            const res = await fetchWithTimeout(titleUrl, {}, 4000);
            if (!res.ok) return [];
            const data = await res.json();
            console.log('Google Books (intitle) items:', data.items?.length ?? 0);
            rememberGoogleEditions(data.items || []);
            return (data.items || []).slice(0, 10).filter((item: any) => item.volumeInfo && isContentAppropriate(item.volumeInfo, 'book')).map((item: any) => {
              const v = item.volumeInfo;
              return { title: v.title, type: 'book', creator: v.authors?.[0] || 'Unknown Author', poster_url: v.imageLinks?.thumbnail ? v.imageLinks.thumbnail.replace('http://','https://') : (v.imageLinks?.smallThumbnail ? v.imageLinks.smallThumbnail.replace('http://','https://') : ''), external_id: item.id, external_source: 'googlebooks', description: v.description?.substring(0, 200) || '', release_date: v.publishedDate || null, ratings_count: v.ratingsCount ?? 0, page_count: v.pageCount || 0, series: extractSeries(v), subtitle: v.subtitle || '', categories: v.categories || [], isbn_identifiers: googleBookIsbns(v), _title_match: true };
            });
          } catch (e) { console.error('Google Books intitle error:', e); return []; }
        })() : Promise.resolve([]);

        // gbAuthorPromise removed — inauthor: queries are unreliable (Google Books
        // ignores constraints, returns millions of unrelated results). The primary q=
        // and intitle: searches handle author-named queries perfectly well.

        // Open Library — always runs in parallel (not just fallback).
        // Catches self-published, indie, and international books that Google Books misses.
        // Always uses q= (general search) which covers title, author, and subject all at once.
        // Never use author= alone — it misses books whose titles look like names (e.g. "Emma M. Lion").
        const olPromise = (async () => {
          try {
            let bookUrl: string;
            if (byMatch) {
              // "Title by Author" — use specific fields for best precision
              bookUrl = `https://openlibrary.org/search.json?title=${encodeURIComponent(byMatch[1].trim())}&author=${encodeURIComponent(byMatch[2].trim())}&limit=15`;
            } else {
              // General q= search covers title, author, and subject simultaneously.
              // Do NOT use author= here even if the query looks like a name — it would miss
              // books whose titles look like person names (e.g. "Emma M. Lion", "J.K. Rowling").
              bookUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(searchQuery)}&limit=15`;
            }
            console.log('Fetching Open Library (parallel):', bookUrl);
            const res = await fetchWithTimeout(bookUrl, { headers: { 'User-Agent': 'Consumed-App/1.0 (support@consumed.app)' } }, 6000);
            if (!res.ok) return [];
            const data = await res.json();
            console.log('Open Library docs:', data.docs?.length ?? 0);
            rememberLibraryEditions(data.docs || []);
            return (data.docs || []).slice(0, 15).filter((book: any) => isContentAppropriate(book, 'book')).map((book: any) => ({
              title: book.title,
              type: 'book',
              creator: book.author_name?.[0] || 'Unknown Author',
              poster_url: book.cover_i ? `https://covers.openlibrary.org/b/id/${book.cover_i}-M.jpg` : '',
              external_id: book.key,
              external_source: 'openlibrary',
              description: book.first_sentence?.[0] || '',
              release_date: book.first_publish_year ? `${book.first_publish_year}` : null,
              edition_count: book.edition_count ?? 0,
              series: book.series?.[0] || null,
              open_library_work_id: typeof book.key === 'string' ? book.key.replace(/^\/works\//i, '') : null,
              isbn_identifiers: Array.isArray(book.isbn) ? book.isbn.slice(0, 4) : [],
            }));
          } catch (e) { console.error('Open Library parallel error:', e); return []; }
        })();

        // When the query has a trailing number (e.g. "emma m lion volume 8"), also fire
        // base-query searches without the number ("emma m lion volume") in parallel.
        // This ensures the series still surfaces even when Vol. 8 is stored as "Vol. 8"
        // or "vol. 8" in the catalog and doesn't match the literal word "volume 8".
        const hasTrailingNum = !byMatch && !!earlySeqBase && earlySeqBase !== searchQuery;

        const gbBasePromise = (hasTrailingNum && googleBooksApiKey) ? (async () => {
          try {
            const baseUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(`intitle:${earlySeqBase}`)}&maxResults=10&printType=books&key=${googleBooksApiKey}`;
            const res = await fetchWithTimeout(baseUrl, {}, 4000);
            if (!res.ok) return [];
            const data = await res.json();
            console.log('Google Books (base/no-num intitle) items:', data.items?.length ?? 0);
            rememberGoogleEditions(data.items || []);
            return (data.items || []).slice(0, 10).filter((item: any) => item.volumeInfo && isContentAppropriate(item.volumeInfo, 'book')).map((item: any) => {
              const v = item.volumeInfo;
              return { title: v.title, type: 'book', creator: v.authors?.[0] || 'Unknown Author', poster_url: v.imageLinks?.thumbnail ? v.imageLinks.thumbnail.replace('http://','https://') : (v.imageLinks?.smallThumbnail ? v.imageLinks.smallThumbnail.replace('http://','https://') : ''), external_id: item.id, external_source: 'googlebooks', description: v.description?.substring(0, 200) || '', release_date: v.publishedDate || null, ratings_count: v.ratingsCount ?? 0, page_count: v.pageCount || 0, series: extractSeries(v), subtitle: v.subtitle || '', categories: v.categories || [], isbn_identifiers: googleBookIsbns(v) };
            });
          } catch (e) { console.error('Google Books base error:', e); return []; }
        })() : Promise.resolve([]);

        const olBasePromise = hasTrailingNum ? (async () => {
          try {
            const baseUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(earlySeqBase!)}&limit=10`;
            console.log('Fetching Open Library (base/no-num):', baseUrl);
            const res = await fetchWithTimeout(baseUrl, { headers: { 'User-Agent': 'Consumed-App/1.0 (support@consumed.app)' } }, 6000);
            if (!res.ok) return [];
            const data = await res.json();
            console.log('Open Library (base) docs:', data.docs?.length ?? 0);
            rememberLibraryEditions(data.docs || []);
            return (data.docs || []).slice(0, 10).filter((book: any) => isContentAppropriate(book, 'book')).map((book: any) => ({
              title: book.title, type: 'book', creator: book.author_name?.[0] || 'Unknown Author',
              poster_url: book.cover_i ? `https://covers.openlibrary.org/b/id/${book.cover_i}-M.jpg` : '',
              external_id: book.key, external_source: 'openlibrary',
              description: book.first_sentence?.[0] || '',
              release_date: book.first_publish_year ? `${book.first_publish_year}` : null,
              edition_count: book.edition_count ?? 0, series: book.series?.[0] || null,
              open_library_work_id: typeof book.key === 'string' ? book.key.replace(/^\/works\//i, '') : null,
              isbn_identifiers: Array.isArray(book.isbn) ? book.isbn.slice(0, 4) : [],
            }));
          } catch (e) { console.error('Open Library base error:', e); return []; }
        })() : Promise.resolve([]);

        // Wait for all book sources in parallel
        const [gbPrimary, gbIntitle, olResults, gbBase, olBase] = await Promise.all([
          gbPrimaryPromise, gbIntitlePromise, olPromise, gbBasePromise, olBasePromise,
        ]);

        // Merge: Google Books results take priority (better metadata/covers).
        // Open Library results fill in books that Google Books didn't find.
        // Deduplicate by normalised title (prefer GB over OL for same title).
        // Base (no-number) results come last — they fill in series entries the
        // numbered query missed (e.g. "Vol. 8" catalogued differently than "volume 8").
        const normalizeBookLang = (book: any): "en" | "non_en" | "unknown" => {
          const raw = artworkEditions.get(`${book.external_source}:${book.external_id}`)?.language?.trim().toLowerCase() || "";
          if (!raw || raw === "und" || raw === "un") return "unknown";
          if (raw === "en" || raw === "eng" || raw === "english" || raw.startsWith("en-")) return "en";
          return "non_en";
        };
        const normCreator = (value: unknown) => {
          const c = String(value || "").toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();
          return (!c || c === "unknown author") ? "" : c;
        };
        const editionBaseTitle = (title: unknown) =>
          normTitle(String(title || "")).replace(/^(the|a|an)\s+/, "");

        const seenIds = new Set<string>();
        const seenTitleAuthorIndex = new Map<string, number>();
        const nonEnglishEditionIndex = new Map<string, number>();
        const englishEditionIndex = new Map<string, number>();

        const addBook = (book: any) => {
          const id = book.external_id;
          const nt = normTitle(book.title || '');
          if (!id || seenIds.has(id)) return;
          const lang = normalizeBookLang(book);
          const creator = normCreator(book.creator);
          const dedupKey = `${nt}|${creator}`;
          const baseTitle = editionBaseTitle(book.title);
          const baseKey = baseTitle ? `${baseTitle}|${creator}` : "";
          const existingIdx = seenTitleAuthorIndex.get(dedupKey);
          if (existingIdx !== undefined) {
            const existing = bookResults[existingIdx];
            // Replace the first copy for an English edition, or when it is a bare
            // entry (no cover, no description) and another full copy exists.
            // A different subtitle (study guide, another volume) never stands in.
            const plain = (value: unknown) => normTitle(String(value || ""));
            const canStandIn = (c: any) =>
              !existing.poster_url && !existing.description && creator !== ""
              && !!c.poster_url && !!c.description && normalizeBookLang(c) !== "non_en"
              && ["", plain("A Novel"), plain(existing.subtitle)].includes(plain(c.subtitle));
            if ((normalizeBookLang(existing) === "non_en" && lang === "en") || canStandIn(book)) {
              seenIds.add(id);
              // Prefer the general search's copy over an intitle-only one
              // (which can be a large-print or minor edition).
              const preferred = gbPrimary.find((c: any) =>
                normTitle(c.title || '') === nt && normCreator(c.creator) === creator && canStandIn(c));
              const chosen = preferred || book;
              seenIds.add(chosen.external_id);
              if (baseKey && normalizeBookLang(chosen) === "en") {
                nonEnglishEditionIndex.delete(baseKey);
                englishEditionIndex.set(baseKey, existingIdx);
              }
              bookResults[existingIdx] = {
                ...chosen,
                ...(existing._title_match ? { _title_match: true } : {}),
                volume_number: extractBookVolumeNumber(chosen.title, chosen.subtitle, chosen.series),
                _series_key: bookSeriesKey(chosen.title),
              };
            }
            return;
          }
          if (lang === "en" && baseKey) {
            const nonEnIdx = nonEnglishEditionIndex.get(baseKey);
            if (nonEnIdx !== undefined) {
              const existing = bookResults[nonEnIdx];
              seenIds.add(id);
              seenTitleAuthorIndex.set(dedupKey, nonEnIdx);
              nonEnglishEditionIndex.delete(baseKey);
              englishEditionIndex.set(baseKey, nonEnIdx);
              bookResults[nonEnIdx] = {
                ...book,
                ...(existing._title_match ? { _title_match: true } : {}),
                volume_number: extractBookVolumeNumber(book.title, book.subtitle, book.series),
                _series_key: bookSeriesKey(book.title),
              };
              return;
            }
          } else if (lang === "non_en" && baseKey) {
            const enIdx = englishEditionIndex.get(baseKey);
            if (enIdx !== undefined) {
              seenIds.add(id);
              return;
            }
          }
          seenIds.add(id);
          const idx = bookResults.length;
          seenTitleAuthorIndex.set(dedupKey, idx);
          if (lang === "non_en" && baseKey && !nonEnglishEditionIndex.has(baseKey)) {
            nonEnglishEditionIndex.set(baseKey, idx);
          } else if (lang === "en" && baseKey && !englishEditionIndex.has(baseKey)) {
            englishEditionIndex.set(baseKey, idx);
          }
          bookResults.push({
            ...book,
            volume_number: extractBookVolumeNumber(book.title, book.subtitle, book.series),
            _series_key: bookSeriesKey(book.title),
          });
        };

        // Priority order: intitle (highest title signal) → primary → Open Library → base fallbacks
        for (const b of gbIntitle) addBook(b);
        for (const b of gbPrimary) addBook(b);
        for (const b of olResults) addBook(b);
        for (const b of gbBase) addBook(b);
        for (const b of olBase) addBook(b);

        // Catalogs frequently omit "Volume 1" from the first book's title.
        // Infer it only when that exact base title appears beside numbered volumes.
        const numberedSeriesKeys = new Set(
          bookResults
            .filter((book: any) => book.volume_number != null && book._series_key)
            .map((book: any) => book._series_key)
        );
        for (const book of bookResults) {
          if (
            book.volume_number == null
            && numberedSeriesKeys.has(book._series_key)
            && normTitle(book.title || '') === book._series_key
          ) {
            book.volume_number = 1;
          }
        }

        // Borrow only with the same edition/work evidence used by the resolver.
        // Image bytes remain checked asynchronously by the shared display path.
        const allRaw = [...gbIntitle, ...gbPrimary, ...olResults, ...gbBase, ...olBase];
        for (const book of bookResults) {
          if (book.poster_url) continue;
          const originalEdition = artworkEditions.get(`${book.external_source}:${book.external_id}`);
          if (!originalEdition) continue;
          const donor = allRaw.find((d: any) => {
            const candidate = artworkEditions.get(`${d.external_source}:${d.external_id}`);
            return d.poster_url && candidate?.images.includes(d.poster_url) &&
              sameBookEdition(originalEdition, candidate);
          });
          if (donor) {
            book.poster_url = donor.poster_url;
            console.log('Cover backfill: borrowed sister-edition cover for', book.title);
          }
        }

        console.log('Total book results after merge:', bookResults.length, '(GB intitle:', gbIntitle.length, 'GB primary:', gbPrimary.length, 'OL:', olResults.length, 'GB base:', gbBase.length, 'OL base:', olBase.length, ')');
      })());
    }

    // Podcast Search — iTunes Search API (free, no auth) primary, Spotify fallback
    if (!type || type === 'podcast') {
      searchPromises.push((async () => {
        try {
          // Primary: iTunes Search API (free, reliable, no credentials needed)
          const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(searchQuery)}&media=podcast&entity=podcast&limit=10&country=US`;
          const itunesResponse = await fetchWithTimeout(itunesUrl, {}, 5000);

          if (itunesResponse.ok) {
            const itunesData = await itunesResponse.json();
            (itunesData.results || []).slice(0, 8).forEach((podcast: any) => {
              if (isContentAppropriate(podcast, 'podcast')) {
                podcastResults.push({
                  title: podcast.collectionName || podcast.trackName,
                  type: 'podcast',
                  media_subtype: 'show',
                  creator: podcast.artistName || 'Unknown',
                  poster_url: podcast.artworkUrl600 || podcast.artworkUrl100 || podcast.artworkUrl60 || '',
                  external_id: String(podcast.collectionId || podcast.trackId),
                  external_source: 'itunes',
                  description: podcast.primaryGenreName || ''
                });
              }
            });
          }

          // Fallback: Spotify (if iTunes returned nothing and credentials available)
          if (podcastResults.length === 0) {
            const clientId = Deno.env.get('SPOTIFY_CLIENT_ID');
            const clientSecret = Deno.env.get('SPOTIFY_CLIENT_SECRET');

            if (clientId && clientSecret) {
              const authResponse = await fetchWithTimeout('https://accounts.spotify.com/api/token', {
                method: 'POST',
                headers: {
                  'Authorization': `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
                  'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: 'grant_type=client_credentials'
              }, 4000);

              if (authResponse.ok) {
                const authData = await authResponse.json();
                const accessToken = authData.access_token;

                const spotifyResponse = await fetchWithTimeout(
                  `https://api.spotify.com/v1/search?q=${encodeURIComponent(searchQuery)}&type=show&limit=10&market=US`,
                  { headers: { 'Authorization': `Bearer ${accessToken}` } },
                  4000
                );

                if (spotifyResponse.ok) {
                  const spotifyData = await spotifyResponse.json();
                  spotifyData.shows?.items?.slice(0, 5).forEach((podcast: any) => {
                    if (isContentAppropriate(podcast, 'podcast')) {
                      podcastResults.push({
                        title: podcast.name,
                        type: 'podcast',
                        media_subtype: 'show',
                        creator: podcast.publisher,
                        poster_url: podcast.images?.[0]?.url || '',
                        external_id: podcast.id,
                        external_source: 'spotify',
                        description: podcast.description
                      });
                    }
                  });
                }
              }
            }
          }
        } catch (error) {
          console.error('Podcast search error:', error);
          errors.push('podcast');
        }
      })());
    }

    // Music Search — iTunes primary, OpenAI fallback
    if (!type || type === 'music') {
      searchPromises.push((async () => {
        try {
          // Primary: iTunes Search API (free, comprehensive catalog, no auth)
          const itunesMusicUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(searchQuery)}&media=music&entity=album,musicTrack&limit=15&country=US`;
          const itunesMusicResponse = await fetchWithTimeout(itunesMusicUrl, {}, 5000);

          if (itunesMusicResponse.ok) {
            const itunesMusicData = await itunesMusicResponse.json();
            const seen = new Set<string>();
            (itunesMusicData.results || []).forEach((item: any) => {
              if (!isContentAppropriate(item, 'music')) return;
              if (item.wrapperType === 'collection' || item.kind === 'album') {
                const key = `album-${item.collectionId}`;
                if (seen.has(key)) return;
                seen.add(key);
                musicResults.push({
                  title: item.collectionName,
                  type: 'music',
                  media_subtype: 'album',
                  creator: item.artistName || 'Unknown Artist',
                  poster_url: (item.artworkUrl100 || '').replace('100x100', '600x600'),
                  external_id: String(item.collectionId),
                  external_source: 'itunes',
                  description: `Album • ${item.primaryGenreName || ''} • ${item.releaseDate?.substring(0, 4) || ''}`
                });
              } else if (item.kind === 'song') {
                const key = `song-${item.trackId}`;
                if (seen.has(key)) return;
                seen.add(key);
                musicResults.push({
                  title: item.trackName,
                  type: 'music',
                  media_subtype: 'song',
                  creator: item.artistName || 'Unknown Artist',
                  poster_url: (item.artworkUrl100 || '').replace('100x100', '600x600'),
                  external_id: String(item.trackId),
                  external_source: 'itunes',
                  description: `Song • ${item.collectionName || 'Unknown Album'}`
                });
              }
            });
          }

          // Fallback: OpenAI — for obscure/niche music iTunes may miss
          if (musicResults.length === 0) {
            const openaiKey = Deno.env.get('OPENAI_API_KEY');
            if (openaiKey) {
              const openaiResponse = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
                method: 'POST',
                headers: {
                  'Authorization': `Bearer ${openaiKey}`,
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                  model: 'gpt-4o-mini',
                  messages: [{
                    role: 'system',
                    content: 'You are a music database. ONLY return real, existing albums or songs that you are certain exist. If the query is a TV show, movie, book, podcast, campaign, or anything you are not confident is real music, return an empty JSON array []. Each object must have: title (album or song name), creator (artist name), year (4-digit string), subtype ("album" or "song"). Return ONLY valid JSON, no markdown.'
                  }, {
                    role: 'user',
                    content: `Music search: "${searchQuery}"`
                  }],
                  temperature: 0,
                  max_tokens: 400
                })
              }, 6000);

              if (openaiResponse.ok) {
                const openaiData = await openaiResponse.json();
                const raw = openaiData.choices?.[0]?.message?.content?.trim() || '[]';
                try {
                  const suggestions: any[] = JSON.parse(raw);
                  suggestions.slice(0, 5).forEach((item: any) => {
                    musicResults.push({
                      title: item.title || 'Unknown',
                      type: 'music',
                      media_subtype: item.subtype || 'album',
                      creator: item.creator || 'Unknown Artist',
                      poster_url: '',
                      external_id: `openai-${(item.title || '').toLowerCase().replace(/\s+/g, '-')}-${(item.creator || '').toLowerCase().replace(/\s+/g, '-')}`,
                      external_source: 'openai',
                      description: `${item.subtype === 'song' ? 'Song' : 'Album'} • ${item.year || ''}`
                    });
                  });
                } catch (_) { /* ignore parse errors */ }
              }
            }
          }
        } catch (error) {
          console.error('Music search error:', error);
          errors.push('music');
        }
      })());
    }

    // YouTube Search
    if (!type || type === 'youtube') {
      searchPromises.push((async () => {
        try {
          const youtubeKey = Deno.env.get('YOUTUBE_API_KEY');
          if (youtubeKey) {
            const [videoResponse, channelResponse] = await Promise.all([
              fetchWithTimeout(
                `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(searchQuery)}&type=video&maxResults=5&key=${youtubeKey}&safeSearch=strict`,
                {},
                3000
              ),
              fetchWithTimeout(
                `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(searchQuery)}&type=channel&maxResults=3&key=${youtubeKey}&safeSearch=strict`,
                {},
                3000
              ).catch(() => null),
            ]);
            if (channelResponse && channelResponse.ok) {
              const channelData = await channelResponse.json();
              channelData.items?.forEach((channel: any) => {
                if (!channel?.id?.channelId) return;
                if (isContentAppropriate(channel.snippet, 'youtube')) {
                  youtubeResults.push({
                    title: channel.snippet.title,
                    type: 'youtube',
                    media_subtype: 'channel',
                    creator: channel.snippet.title,
                    poster_url: channel.snippet.thumbnails?.medium?.url || channel.snippet.thumbnails?.default?.url || '',
                    external_id: channel.id.channelId,
                    external_source: 'youtube',
                    description: channel.snippet.description
                  });
                }
              });
            }
            if (videoResponse.ok) {
              const youtubeData = await videoResponse.json();
              youtubeData.items?.forEach((video: any) => {
                if (!video?.id?.videoId) return;
                if (isContentAppropriate(video.snippet, 'youtube')) {
                  youtubeResults.push({
                    title: video.snippet.title,
                    type: 'youtube',
                    media_subtype: 'video',
                    creator: video.snippet.channelTitle,
                    poster_url: video.snippet.thumbnails?.medium?.url || '',
                    external_id: video.id.videoId,
                    external_source: 'youtube',
                    description: video.snippet.description
                  });
                }
              });
            }
          }
        } catch (error) {
          console.error('YouTube search error:', error);
          errors.push('youtube');
        }
      })());
    }

    // Gaming Search
    if (!type || type === 'game' || type === 'gaming') {
      searchPromises.push((async () => {
        try {
          const gamingResponse = await fetchWithTimeout(
            'https://mahpgcogwpawvviapqza.supabase.co/functions/v1/gaming-search',
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': req.headers.get('Authorization') || ''
              },
              body: JSON.stringify({ query: searchQuery })
            },
            3000
          );
          
          if (gamingResponse.ok) {
            const gamingData = await gamingResponse.json();
            gamingResults.push(...(gamingData.results || []));
          }
        } catch (error) {
          console.error('Gaming search routing error:', error);
          errors.push('gaming');
        }
      })());
    }

    // Sports Search
    if (!type || type === 'sports') {
      searchPromises.push((async () => {
        try {
          const sportsResponse = await fetchWithTimeout(
            'https://mahpgcogwpawvviapqza.supabase.co/functions/v1/sports-search',
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': req.headers.get('Authorization') || ''
              },
              body: JSON.stringify({ query: searchQuery })
            },
            3000
          );
          
          if (sportsResponse.ok) {
            const sportsData = await sportsResponse.json();
            sportsResults.push(...(sportsData.results || []));
          }
        } catch (error) {
          console.error('Sports search routing error:', error);
          errors.push('sports');
        }
      })());
    }

    // Book Series detection — only when caller requests it (e.g. Binge Battle)
    // Always run when includeBookSeries is true — don't let type narrowing block it
    if (includeBookSeries) {
      searchPromises.push((async () => {
        try {
          const openaiKey = Deno.env.get('OPENAI_API_KEY');
          if (!openaiKey) return;

          const seriesResponse = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${openaiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: 'gpt-4o',
              messages: [{
                role: 'system',
                content: 'You are a comprehensive book series database with knowledge of mainstream, indie, YA, cozy mystery, Christian fiction, romance, and niche series. Given a search query, determine if it matches any known book series. If yes, return a JSON object with exactly these fields: series_name (string), author (string), book_count (integer, total number of books in the series), first_book_title (string, title of the first book), description (string, one sentence). If the query does not clearly match a book series, return null. Return ONLY valid JSON or the word null, no markdown, no explanation.'
              }, {
                role: 'user',
                content: `Query: "${searchQuery}"`
              }],
              temperature: 0,
              max_tokens: 250
            })
          }, 7000);

          if (!seriesResponse.ok) return;
          const seriesData = await seriesResponse.json();
          const raw = seriesData.choices?.[0]?.message?.content?.trim() || 'null';

          // Models may wrap valid JSON in a Markdown fence despite the prompt.
          const seriesJson = raw.match(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```$/i)?.[1] ?? raw;
          let series: any = null;
          try { series = JSON.parse(seriesJson); } catch (_) { return; }
          if (!series || !series.series_name) return;

          // Fetch cover using the first book in the series
          let coverUrl = '';
          const googleBooksApiKey = Deno.env.get('GOOGLE_BOOKS_API_KEY');
          if (googleBooksApiKey && series.first_book_title) {
            try {
              const gbResp = await fetchWithTimeout(
                `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(series.first_book_title + ' ' + (series.author || ''))}&maxResults=1&key=${googleBooksApiKey}`,
                {}, 4000
              );
              if (gbResp.ok) {
                const gbData = await gbResp.json();
                const firstItem = gbData.items?.[0];
                if (firstItem?.volumeInfo?.imageLinks?.thumbnail || firstItem?.volumeInfo?.imageLinks?.smallThumbnail) {
                  coverUrl = (firstItem.volumeInfo.imageLinks.thumbnail || firstItem.volumeInfo.imageLinks.smallThumbnail).replace('http://','https://');
                }
              }
            } catch (_) { /* ignore cover fetch failure */ }
          }

          bookSeriesResults.push({
            title: series.series_name,
            type: 'book_series',
            creator: series.author || '',
            poster_url: coverUrl,
            external_id: `series-${(series.series_name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            external_source: 'openai',
            description: series.description || '',
            series_count: typeof series.book_count === 'number' ? series.book_count : 0,
            release_date: null
          });
        } catch (error) {
          console.error('Book series detection error:', error);
        }
      })());
    }

    // Wait for all searches to complete (with individual timeouts)
    await Promise.allSettled(searchPromises);

    // Deduplicate music results by title + creator (same song can appear as single and album track)
    const seenMusic = new Set<string>();
    const dedupedMusic = musicResults.filter(item => {
      const key = `${item.title?.toLowerCase()}-${item.creator?.toLowerCase()}-${item.media_subtype}`;
      if (seenMusic.has(key)) return false;
      seenMusic.add(key);
      return true;
    });
    
    // Combine all results
    const allResults = [
      ...movieTvResults.filter(item => !blockedMovieTvIds.has(`${item.type}:${item.external_id}`) && isContentAppropriate(item, item.type)),
      ...bookResults,
      ...dedupedMusic,
      ...podcastResults,
      ...youtubeResults,
      ...gamingResults,
      ...sportsResults
    ];

    // Score and sort by relevance to search query
    // Use cleaned query (without type keywords) for title matching
    const queryLower = searchQuery.toLowerCase().trim();
    const queryWords = queryLower.split(/\s+/).filter(w => w.length > 2);

    // Detect "sequel search" pattern: Arabic ("harry potter 2") OR roman ("star wars iv")
    const sequelMatch = /^(.+?)\s+(\d{1,2})$/.exec(queryLower.trim());
    const arabicSeqNum = sequelMatch ? parseInt(sequelMatch[2], 10) : null;
    // romanSeqNum + romanSeqMatch already defined above from the pre-TMDB section
    const isSequelSearch = (arabicSeqNum !== null && arabicSeqNum <= 20) || romanSeqNum !== null;
    const sequelBaseStr = isSequelSearch
      ? (arabicSeqNum !== null ? sequelMatch![1] : romanSeqMatch![1]).trim()
      : queryLower;
    const sequelBaseWords = isSequelSearch ? sequelBaseStr.split(/\s+/).filter(w => w.length > 1) : [];
    
    // Helper for safe string lowercasing
    const safeLower = (val: any) => (typeof val === 'string' ? val : '').toLowerCase();
    
    // Helper to normalize titles by stripping leading articles (the, a, an)
    // This helps "night manager" match "The Night Manager" as exact match
    const normalizeTitle = (s: string) => s.replace(/^(the|a|an)\s+/i, '').trim();
    
    // queryHasBook, queryHasMovie, etc. were already detected at the top before stripping
    
    const scoredResults = allResults.map(item => {
      const title = safeLower(item.title);
      const creator = safeLower(item.creator);
      const description = safeLower(item.description);
      let score = 0;
      
      // Normalized versions for better matching
      const normalizedTitle = normalizeTitle(title);
      const normalizedQuery = normalizeTitle(queryLower);
      
      // 0. Fuzzy match score - helps with typos like "nuremburg" → "nuremberg"
      const fuzzyScore = fuzzyMatchScore(normalizedQuery, normalizedTitle);
      if (fuzzyScore >= 0.8) {
        score += Math.floor(fuzzyScore * 50);  // Up to 50 points for good fuzzy match
      } else if (fuzzyScore >= 0.6) {
        score += Math.floor(fuzzyScore * 30);  // Partial fuzzy match
      }
      
      // 1. Title vs query - strongest signal (use both normalized and raw comparisons)
      // Compound-word matching: "flea bag" ↔ "fleabag"
      const queryNoSpaces = queryLower.replace(/\s+/g, '');
      const titleNoSpaces = title.replace(/\s+/g, '');
      const normalizedQueryNoSpaces = normalizedQuery.replace(/\s+/g, '');
      const normalizedTitleNoSpaces = normalizedTitle.replace(/\s+/g, '');

      if (title === queryLower || normalizedTitle === normalizedQuery) {
        score += 100;  // Exact match (with or without "The/A/An")
      } else if (titleNoSpaces === queryNoSpaces || normalizedTitleNoSpaces === normalizedQueryNoSpaces) {
        score += 95;   // Compound-word exact match (e.g. "fleabag" = "flea bag")
      } else if (title.startsWith(queryLower) || normalizedTitle.startsWith(normalizedQuery)) {
        score += 80;   // Title starts with query
      } else if ((queryLower.startsWith(title) && title.length > 0) || 
                 (normalizedQuery.startsWith(normalizedTitle) && normalizedTitle.length > 0)) {
        score += 70;   // User still typing full title
      } else if (title.includes(queryLower) || normalizedTitle.includes(normalizedQuery)) {
        score += 60;   // Query appears in title
      } else {
        // Word overlap in title
        // Note: only use qw.includes(tw) when tw is at least 3 chars, to prevent
        // query words like "emma" from matching single-char title words like "a".
        const titleWords = title.split(/\s+/);
        const matchingWords = queryWords.filter(qw => 
          titleWords.some(tw => tw.includes(qw) || (tw.length >= 3 && qw.includes(tw)))
        );
        score += Math.min(40, matchingWords.length * 15);
      }
      
      // 2. Creator matching - weaker signal
      const exactTitle = normalizedTitle === normalizedQuery || normalizedTitleNoSpaces === normalizedQueryNoSpaces;
      if (!exactTitle && creator && queryLower.length > 2) {
        if (creator.includes(queryLower)) {
          score += 20;
        } else {
          const creatorWords = creator.split(/\s+/);
          const matchingCreatorWords = queryWords.filter(qw =>
            creatorWords.some(tw => tw.includes(qw) || qw.includes(tw))
          );
          score += Math.min(15, matchingCreatorWords.length * 5);
        }
      }

      // 2b. Artist/band search boost — when the query IS the artist name,
      // music results should surface strongly even if album titles differ.
      // e.g. searching "metallica" → "Master of Puppets" by Metallica scores high.
      if (!exactTitle && item.type === 'music' && creator && queryLower.length > 2) {
        const creatorLower = creator.toLowerCase().trim();
        if (creatorLower === queryLower || creatorLower.includes(queryLower) || queryLower.includes(creatorLower)) {
          score += 55;  // Total 75 with the general creator bonus, not 95.
        }
      }
      // Book author name match — query words appear in creator field
      if (!exactTitle && item.type === 'book' && creator && queryLower.length > 2) {
        const creatorLower = creator.toLowerCase().trim();
        if (creatorLower === queryLower || creatorLower.includes(queryLower) || queryLower.includes(creatorLower)) {
          score += 30;  // Total 50 with the general creator bonus.
        }
      }
      // Similar boost for podcasts searched by show host/creator name
      if (!exactTitle && item.type === 'podcast' && creator && queryLower.length > 2) {
        const creatorLower = creator.toLowerCase().trim();
        if (creatorLower === queryLower || creatorLower.includes(queryLower)) {
          score += 20;  // Total 40 with the general creator bonus.
        }
      }
      
      // 3. Description matching
      if (!exactTitle && description && queryLower.length > 2) {
        if (description.includes(queryLower)) score += 10;
        // Per-word description bonus: helps movies whose TMDB title is short but
        // whose synopsis contains the subtitle words the user typed.
        // e.g. "star wars new hope" → TMDB description mentions "New Hope" → movie scores higher
        const descLower = description.toLowerCase();
        const STOP_WORDS = new Set(['a','an','the','of','in','and','or','to','is','it','by','as','for','on','with','at','from','that','this','but','not','are','was','be','have','has','had','will','would','could','should','may','might','do','does','did','its','my','your','our','their','his','her','we','he','she','they','i','you']);
        const significantQueryWords = queryWords.filter(w => w.length > 2 && !STOP_WORDS.has(w));
        if (significantQueryWords.length > 0) {
          const descWordMatches = significantQueryWords.filter(w => descLower.includes(w));
          score += descWordMatches.length * 8;
        }
      }

      // 3c. Word-coverage penalty — penalise results that are missing significant query words
      // from BOTH their title AND description. This stops generic "Star Wars" books from ranking
      // above the specific film when user searches "star wars new hope".
      if (queryWords.length >= 3) {
        const STOP_WORDS2 = new Set(['a','an','the','of','in','and','or','to','is','it','by','as','for','on','with','at','from','that','this','but','not','are','was','be','have','has','had','will','would','could','should']);
        const sigWords = queryWords.filter(w => w.length > 2 && !STOP_WORDS2.has(w));
        if (sigWords.length >= 2) {
          const combined = `${title} ${creator} ${(description || '').toLowerCase().substring(0, 300)}`;
          const missingCount = sigWords.filter(w => !combined.includes(w)).length;
          if (missingCount > 0) {
            score -= missingCount * 25;  // -25 per missing significant word
          }
        }
      }

      // 3b. Sequel search scoring — "harry potter 2", "star wars iv", etc.
      // When a query ends with a number/roman, boost movie/book/tv that contain all base words.
      // Results from the secondary "episode N" TMDB search get an extra boost.
      if (isSequelSearch && sequelBaseWords.length > 0) {
        const baseMatchCount = sequelBaseWords.filter(bw => title.includes(bw)).length;
        const allBaseWordsMatch = baseMatchCount === sequelBaseWords.length;
        if (allBaseWordsMatch) {
          if (item.type === 'movie' || item.type === 'book' || item.type === 'tv') {
            score += 55;  // Strong boost: movie/book that contains all base words of "X N" query
          }
        }
        // Extra boost for results from the secondary "episode N" TMDB search — these are
        // specifically the properly-titled installments (e.g. "Star Wars: Episode IV - A New Hope")
        if ((item as any)._episode_match) {
          score += 40;
        }
        // Music and podcasts are almost never a numbered sequel — push them down
        if (item.type === 'music' || item.type === 'podcast') {
          score -= 40;
        }
      }

      // Verified TMDB "Show + Season Name" fallback match (only populated when primary TMDB returned 0 results)
      if ((item as any)._season_match) {
        score += 95;
      }

      // 4. Query intent - explicit type keywords in query
      if (queryHasBook && item.type === 'book') score += 40;
      if (queryHasMovie && item.type === 'movie') score += 40;
      if (queryHasMusic && item.type === 'music') score += 40;
      if (queryHasTv && item.type === 'tv') score += 40;
      if (queryHasPodcast && item.type === 'podcast') score += 60;

      // Penalise music/podcast/game when the query has no explicit intent for that type.
      // e.g. "star wars new hope" should surface the movie, not the soundtrack or the video game.
      const queryHasGame = /\b(game|gaming|play|xbox|playstation|nintendo|steam|ps[1-9])\b/i.test(query);
      if (!queryHasMusic && !queryHasPodcast) {
        if (item.type === 'music') score -= 30;
        if (item.type === 'podcast') score -= 20;
      }
      if (!queryHasGame && item.type === 'game') score -= 35;

      // Provider intitle confirmation is not independent evidence of relevance:
      // the title was already scored above. Do not award a book-only bonus.
      
      // 5. Type filter boost - if caller passed a specific type
      if (type && item.type === type) {
        score += 25;
      }
      
      // Bounded, provider-specific popularity; do not stack correlated metrics.
      score += mediaPopularityBonus(item);
      score += mediaRecencyBonus(item);
      
      // Book quality signals: penalize companion/activity/illustrated books
      if (item.type === 'book') {
        const bookSubtitle = ((item as any).subtitle || '').toLowerCase();
        const bookCategories: string[] = (item as any).categories || [];
        const catLower = bookCategories.join(' ').toLowerCase();
        const bookPageCount = (item as any).page_count || 0;
        
        // Penalize companion/supplementary books
        const companionKeywords = /coloring|activity|sticker|puzzle|journal|diary|notebook|workbook|illustrated companion|visual companion|trivia|quiz|recipe|cookbook|craft|how to draw|art of|making of|behind the scenes|guide to|world of|places|creatures|characters|character guide/i;
        if (companionKeywords.test(bookSubtitle) || companionKeywords.test(item.title || '')) {
          score -= 50;
        }
        
        // Penalize non-fiction/companion categories
        const companionCategories = /games|activities|crafts|hobbies|reference|humor|comics|juvenile nonfiction/i;
        if (companionCategories.test(catLower)) {
          score -= 40;
        }
        
        // Small boost for novels with substantial page count
        if (bookPageCount >= 200 && bookPageCount <= 900) {
          score += 8;
        } else if (bookPageCount > 0 && bookPageCount < 100) {
          score -= 15;
        }
      }
      
      // Enduring popularity is already represented by engagement/editions above;
      // avoid awarding it again merely because the work is old.
      
      return { ...item, _score: score };
    });
    
    // Relevance groups precede score/popularity; only genuine series volumes
    // share reading-order treatment, without promoting books over other media.
    const querySeriesKey = bookSeriesKey(searchQuery);
    const rankedResults = orderMediaSearchResults(scoredResults, searchQuery, querySeriesKey);

    const seenSeriesVolumes = new Set<string>();
    const orderedResults = rankedResults.filter((item) => {
      if (
        item.type !== 'book'
        || item._series_key !== querySeriesKey
        || typeof item.volume_number !== 'number'
      ) {
        return true;
      }

      const volumeKey = `${item._series_key}:${item.volume_number}`;
      if (seenSeriesVolumes.has(volumeKey)) return false;
      seenSeriesVolumes.add(volumeKey);
      return true;
    });
    
    // Trim to top results — already sorted by relevance score above
    const trimmed = orderedResults.slice(0, 60);
    
    // Normalize image fields on both scored results and series results
    const normalizeResult = ({ _score, _series_key, poster_url, ...item }: any) => ({
      ...item,
      poster_url,
      image: poster_url,
      image_url: poster_url
    });

    // Book series results always appear first (OpenAI already validated the match).
    // Screen before normalization, serialization or identity persistence.
    const unverifiedResults = [...bookSeriesResults, ...trimmed];
    // Final boundary includes primary, secondary, enrichment and AI fallback
    // paths. Unverified model-only videos cannot bypass source-backed screening.
    const screened = await catalogVideoGate.filterResults(unverifiedResults);
    const results = screened.results.map(normalizeResult);
    if (screened.uncertain) errors.push('catalog-safety');

    // Log final results
    console.log('Final results:', results.length, 'items');

    // ── Additive typo-correction fallback (covers ALL media types) ──────────
    // Fires ONLY when the search returned nothing AND we haven't already retried.
    // Steps: ask OpenAI for the corrected spelling of the ORIGINAL query, then
    // re-run THIS function with the corrected query (guarded by _corrected so it
    // can never loop). Only real catalog results (TMDB, Google Books, Spotify,
    // etc.) are ever returned — we correct the QUERY, never invent the RESULT.
    if (results.length === 0 && unverifiedResults.length === 0 && !alreadyCorrected && query) {
      const openaiKey = Deno.env.get('OPENAI_API_KEY');
      if (openaiKey) {
        try {
          const correctionResp = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${openaiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              model: 'gpt-4o',
              messages: [{
                role: 'system',
                content: 'You correct misspelled entertainment search queries (movies, TV shows, books, music albums/artists, podcasts, YouTube channels). Given a possibly-misspelled query, reply with ONLY the most likely correctly-spelled real title or name as plain text — no quotes, no punctuation, no explanation. Only correct clear spelling mistakes; preserve the user\'s intended title. If it is already correct or you cannot confidently identify the intended real title, reply with the query unchanged.'
              }, {
                role: 'user',
                content: query
              }],
              temperature: 0,
              max_tokens: 30
            })
          }, 8000);

          if (correctionResp.ok) {
            const correctionData = await correctionResp.json();
            const corrected = (correctionData.choices?.[0]?.message?.content || '').trim();
            if (corrected && corrected.toLowerCase() !== query.toLowerCase()) {
              console.log('Typo-correction fallback:', query, '→', corrected);
              const baseUrl = Deno.env.get('SUPABASE_URL') || new URL(req.url).origin;
              const selfEndpoint = `${baseUrl}/functions/v1/media-search`;
              const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
              const retryResp = await fetchWithTimeout(selfEndpoint, {
                method: 'POST',
                headers: {
                  'Authorization': req.headers.get('Authorization') || (anonKey ? `Bearer ${anonKey}` : ''),
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                  query: corrected,
                  type: type ?? undefined,
                  include_book_series: includeBookSeries,
                  _corrected: true
                })
              }, 12000);
              if (retryResp.ok) {
                const retryData = await retryResp.json();
                if (Array.isArray(retryData.results) && retryData.results.length > 0) {
                  // Do not trust another worker's (possibly older) response.
                  const retryScreened = await catalogVideoGate.filterResults(retryData.results);
                  return new Response(JSON.stringify({
                    ...retryData,
                    results: retryScreened.results,
                    partial: retryData.partial === true || retryScreened.uncertain,
                    failedProviders: [...(Array.isArray(retryData.failedProviders) ? retryData.failedProviders : []), ...(retryScreened.uncertain ? ['catalog-safety'] : [])],
                    corrected_from: query,
                    corrected_to: corrected
                  }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
                  });
                }
              }
            }
          }
        } catch (corrErr) {
          console.error('Typo-correction fallback error:', corrErr);
          // Fall through and return the original (empty) results — never worse than before.
        }
      }
    }

    const knownCanonicalResults = await addKnownCanonicalIdentities(results);
    // The provider response itself is verified source evidence. Persist all
    // still-cold final results within the existing synchronous budget, using
    // only that response plus database operations—no external/model calls.
    const canonicalResults = await addCanonicalIdentities(knownCanonicalResults, {
      limit: SYNCHRONOUS_CANONICAL_RESOLUTION_LIMIT,
      trustProviderResult: true,
      unresolvedOnly: true,
    });

    // Persist source-backed identities after the response lifecycle so cold
    // provider or embedding timeouts can never delay interactive search.
    // Every mutating endpoint independently resolves identity before writing,
    // so this is an optimization rather than a correctness dependency.
    try {
      // @ts-ignore EdgeRuntime is provided by the Supabase edge environment.
      EdgeRuntime.waitUntil(addCanonicalIdentities(canonicalResults));
    } catch (backgroundError) {
      console.error('Unable to schedule canonical search persistence:', backgroundError);
    }

    return new Response(JSON.stringify({ 
      results: canonicalResults,
      partial: errors.length > 0,
      failedProviders: errors
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  } catch (error) {
    console.error('Search error:', error);
    return new Response(JSON.stringify({ error: error.message, results: [] }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});
