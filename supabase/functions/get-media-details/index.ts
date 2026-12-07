
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { resolveBookCover } from "../_shared/book-cover-quality.ts";
import { googleBookEdition, isBookSource, isBookType, type BookEdition } from "../_shared/book-cover-candidates.ts";

function stripHtml(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const clean = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > 0 ? clean : null;
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
};

// Best-available deep link: most providers don't expose direct title URLs via TMDB,
// so link to the provider's own search for this title.
function providerSearchUrl(providerName: string, title: string): string {
  const q = encodeURIComponent(title);
  const n = (providerName || '').toLowerCase();
  if (n.includes('netflix')) return `https://www.netflix.com/search?q=${q}`;
  if (n.includes('hulu')) return `https://www.hulu.com/search?q=${q}`;
  if (n.includes('disney')) return `https://www.disneyplus.com/search?q=${q}`;
  if (n.includes('max') || n.includes('hbo')) return `https://play.max.com/search?q=${q}`;
  if (n.includes('prime') || n.includes('amazon')) return `https://www.amazon.com/s?k=${q}&i=instant-video`;
  if (n.includes('apple')) return `https://tv.apple.com/search?term=${q}`;
  if (n.includes('paramount')) return `https://www.paramountplus.com/search/?q=${q}`;
  if (n.includes('peacock')) return `https://www.peacocktv.com/search?q=${q}`;
  if (n.includes('starz')) return `https://www.starz.com/us/en/search?q=${q}`;
  if (n.includes('showtime')) return `https://www.paramountplus.com/search/?q=${q}`;
  if (n.includes('crunchyroll')) return `https://www.crunchyroll.com/search?q=${q}`;
  if (n.includes('tubi')) return `https://tubitv.com/search/${q}`;
  if (n.includes('pluto')) return `https://pluto.tv/en/search/details?query=${q}`;
  if (n.includes('youtube')) return `https://www.youtube.com/results?search_query=${q}`;
  return `https://www.google.com/search?q=${encodeURIComponent('watch ' + title + ' on ' + providerName)}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { searchParams } = new URL(req.url);
    const source = searchParams.get('source');
    const externalId = searchParams.get('external_id');
    const mediaType = searchParams.get('media_type'); // Get media type from params
    const seasonNumber = searchParams.get('season'); // Optional: fetch specific season episodes

    if (!source || !externalId) {
      return new Response(JSON.stringify({ error: 'Missing source or external_id' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Public metadata-only path reused by selected-media/direct-save clients.
    // No Supabase client or user-action function is called here.
    if (searchParams.get("artwork_only") === "1" && isBookSource(source) && isBookType(mediaType)) {
      const choice = await resolveBookCover({
        media_type: "book", external_source: source, external_id: externalId,
        title: "", image_url: (searchParams.get("image_url") || "").slice(0, 3000),
      }, {
        mode: "missing", googleBooksKey: Deno.env.get("GOOGLE_BOOKS_API_KEY"),
        // Background poster recovery can finish without holding the page response.
        // Keep the existing eight-request ceiling and shorter normal save budget.
        budgetMs: searchParams.get("artwork_display") === "1" ? 5000 : 2400,
      });
      return Response.json({
        artwork: choice.image_url, artwork_status: choice.cover_status, artwork_resolution_version: 1,
      }, { headers: corsHeaders });
    }

    let mediaDetails = null;
    let originalArtworkEdition: BookEdition | undefined;

    console.log('Request params:', { source, externalId, mediaType, seasonNumber });

    // Fetch from appropriate API based on source
    if (source === 'tmdb') {
      const tmdbKey = Deno.env.get('TMDB_API_KEY');
      console.log('TMDB_API_KEY present:', !!tmdbKey);
      
      if (!tmdbKey) {
        console.error('TMDB_API_KEY is not set!');
        return new Response(JSON.stringify({ error: 'TMDB API key not configured' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      
      // Use media_type if provided, but always cross-check the other type if the first returns 404
      let response;
      let apiUrl;
      if (mediaType === 'tv') {
        apiUrl = `https://api.themoviedb.org/3/tv/${externalId}?api_key=${tmdbKey}&append_to_response=credits,videos,watch/providers,release_dates`;
        console.log('Fetching TV show:', externalId);
        response = await fetch(apiUrl);
        if (!response.ok) {
          console.log('TV not found, falling back to movie endpoint');
          apiUrl = `https://api.themoviedb.org/3/movie/${externalId}?api_key=${tmdbKey}&append_to_response=credits,videos,watch/providers,release_dates`;
          response = await fetch(apiUrl);
        }
      } else if (mediaType === 'movie') {
        apiUrl = `https://api.themoviedb.org/3/movie/${externalId}?api_key=${tmdbKey}&append_to_response=credits,videos,watch/providers,release_dates`;
        console.log('Fetching movie:', externalId);
        response = await fetch(apiUrl);
        if (!response.ok) {
          console.log('Movie not found, falling back to TV endpoint');
          apiUrl = `https://api.themoviedb.org/3/tv/${externalId}?api_key=${tmdbKey}&append_to_response=credits,videos,watch/providers,release_dates`;
          response = await fetch(apiUrl);
        }
      } else {
        // No type provided: try movie first, then TV
        apiUrl = `https://api.themoviedb.org/3/movie/${externalId}?api_key=${tmdbKey}&append_to_response=credits,videos,watch/providers,release_dates`;
        console.log('Fallback - trying movie first:', externalId);
        response = await fetch(apiUrl);
        
        if (!response.ok) {
          console.log('Movie not found, trying TV');
          apiUrl = `https://api.themoviedb.org/3/tv/${externalId}?api_key=${tmdbKey}&append_to_response=credits,videos,watch/providers,release_dates`;
          response = await fetch(apiUrl);
        }
      }

      console.log('TMDB response status:', response.status);
      
      if (response.ok) {
        const data = await response.json();
        const isMovie = !!data.title;
        
        // If it's a TV show and we want a specific season's episodes
        let episodes = null;
        if (!isMovie && seasonNumber) {
          const seasonResponse = await fetch(
            `https://api.themoviedb.org/3/tv/${externalId}/season/${seasonNumber}?api_key=${tmdbKey}`
          );
          if (seasonResponse.ok) {
            const seasonData = await seasonResponse.json();
            episodes = seasonData.episodes?.map((ep: any) => ({
              id: ep.id,
              episodeNumber: ep.episode_number,
              name: ep.name,
              overview: ep.overview,
              airDate: ep.air_date,
              stillPath: ep.still_path ? `https://image.tmdb.org/t/p/w300${ep.still_path}` : null,
              runtime: ep.runtime
            })) || [];
          }
        }
        
        mediaDetails = {
          title: data.title || data.name,
          type: isMovie ? 'movie' : 'tv',
          creator: data.credits?.crew?.find((c: any) => c.job === 'Director')?.name || 
                   data.created_by?.[0]?.name || 'Unknown',
          artwork: data.poster_path ? `https://image.tmdb.org/t/p/w500${data.poster_path}` : null,
          description: stripHtml(data.overview),
          rating: data.vote_average ? (data.vote_average / 2).toFixed(1) : '0',
          tmdb_score: data.vote_average || null,
          tmdb_vote_count: data.vote_count || 0,
          releaseDate: data.release_date || data.first_air_date,
          runtime: data.runtime || data.episode_run_time?.[0],
          category: data.genres?.[0]?.name || 'Unknown',
          language: 'English',
          totalEpisodes: data.number_of_episodes || (isMovie ? 1 : 0),
          totalSeasons: data.number_of_seasons || 0,
          seasons: !isMovie ? data.seasons?.filter((s: any) => s.season_number > 0).map((s: any) => ({
            seasonNumber: s.season_number,
            name: s.name,
            episodeCount: s.episode_count,
            airDate: s.air_date,
            poster: s.poster_path ? `https://image.tmdb.org/t/p/w185${s.poster_path}` : null
          })) : null,
          episodes: episodes,
          subscribers: data.popularity ? `${Math.floor(data.popularity)}K` : '0',
          averageLength: `${data.runtime || data.episode_run_time?.[0] || 45} min`,
          genres: data.genres?.map((g: any) => g.name) || [],
          cast: data.credits?.cast?.slice(0, 10).map((c: any) => ({
            name: c.name,
            character: c.character,
            profile: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null
          })) || [],
          platforms: (() => {
            const providers = data['watch/providers']?.results?.US?.flatrate?.map((p: any) => ({
              name: p.provider_name,
              logo: `https://image.tmdb.org/t/p/w92${p.logo_path}`,
              url: providerSearchUrl(p.provider_name, data.title || data.name || '')
            })) || [];
            // Movies with no streaming providers: use TMDB release_dates to tell if
            // the film is (or will be) in its theatrical run — i.e. it has a US
            // theatrical release and no digital/physical release has happened yet.
            if (providers.length === 0 && isMovie) {
              const usReleases = data.release_dates?.results?.find((r: any) => r.iso_3166_1 === 'US')?.release_dates || [];
              // TMDB types: 1 premiere, 2 limited theatrical, 3 theatrical, 4 digital, 5 physical, 6 TV
              const theatrical = usReleases.filter((r: any) => r.type === 2 || r.type === 3);
              const homeRelease = usReleases.filter((r: any) => r.type === 4 || r.type === 5);
              const now = Date.now();
              const hasTheatrical = theatrical.length > 0;
              const homeOut = homeRelease.some((r: any) => new Date(r.release_date).getTime() <= now);
              // Show Fandango only when the film is in theaters now, or opens soon
              // (Fandango sells advance tickets ~a few weeks out).
              const inTheatersNow = theatrical.some((r: any) => new Date(r.release_date).getTime() <= now);
              const opensSoon = theatrical.some((r: any) => {
                const t = new Date(r.release_date).getTime();
                return t > now && t - now <= 30 * 86400000;
              });
              if (hasTheatrical && !homeOut && (inTheatersNow || opensSoon)) {
                providers.push({
                  name: 'Fandango',
                  logo: 'https://www.fandango.com/favicon.ico',
                  url: `https://www.fandango.com/search?q=${encodeURIComponent(data.title || data.name || '')}`
                });
              }
            }
            return providers;
          })(),
          trailer: data.videos?.results?.find((v: any) => v.type === 'Trailer')?.key
        };
      }
    } else if (source === 'spotify') {
      const spotifyToken = await getSpotifyToken();
      
      // Could be track, album, show, or episode
      let response = await fetch(`https://api.spotify.com/v1/tracks/${externalId}`, {
        headers: { 'Authorization': `Bearer ${spotifyToken}` }
      });

      if (!response.ok) {
        response = await fetch(`https://api.spotify.com/v1/albums/${externalId}`, {
          headers: { 'Authorization': `Bearer ${spotifyToken}` }
        });
      }

      if (!response.ok) {
        response = await fetch(`https://api.spotify.com/v1/shows/${externalId}`, {
          headers: { 'Authorization': `Bearer ${spotifyToken}` }
        });
      }

      // Try episodes endpoint for podcast episodes
      if (!response.ok) {
        response = await fetch(`https://api.spotify.com/v1/episodes/${externalId}`, {
          headers: { 'Authorization': `Bearer ${spotifyToken}` }
        });
      }

      if (response.ok) {
        const data = await response.json();
        const isPodcast = data.type === 'show';
        const isEpisode = data.type === 'episode';
        
        // Build platforms array for Spotify content
        const platforms = [
          {
            name: 'Spotify',
            logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/19/Spotify_logo_without_text.svg/168px-Spotify_logo_without_text.svg.png',
            url: data.external_urls?.spotify
          }
        ];
        
        // Add common podcast platforms if it's a podcast or episode
        if (isPodcast || isEpisode) {
          const searchName = isEpisode ? data.show?.name : data.name;
          platforms.push(
            {
              name: 'Apple Podcasts',
              logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e7/Podcasts_%28iOS%29.svg/170px-Podcasts_%28iOS%29.svg.png',
              url: `https://podcasts.apple.com/search?term=${encodeURIComponent(searchName || data.name)}`
            },
            {
              name: 'Google Podcasts',
              logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8a/Google_Podcasts_icon.svg/170px-Google_Podcasts_icon.svg.png',
              url: `https://podcasts.google.com/search/${encodeURIComponent(searchName || data.name)}`
            }
          );
        }
        
        mediaDetails = {
          title: data.name,
          type: isEpisode ? 'Podcast Episode' : (isPodcast ? 'Podcast' : 'Music'),
          creator: data.artists?.[0]?.name || data.publisher || data.show?.publisher || data.show?.name || 'Unknown',
          artwork: data.images?.[0]?.url || data.album?.images?.[0]?.url || data.show?.images?.[0]?.url,
          description: stripHtml(data.description || data.html_description),
          rating: '4.5',
          releaseDate: data.release_date,
          category: data.genres?.[0] || (isPodcast || isEpisode ? 'Podcast' : 'Music'),
          language: data.language || data.languages?.[0] || 'English',
          totalEpisodes: data.total_episodes || 0,
          subscribers: data.total_tracks ? `${data.total_tracks} tracks` : '0',
          averageLength: data.duration_ms ? `${Math.floor(data.duration_ms / 60000)} min` : '45 min',
          externalUrl: data.external_urls?.spotify,
          showName: isEpisode ? data.show?.name : null,
          platforms
        };
      }
    } else if (source === 'youtube') {
      const youtubeKey = Deno.env.get('YOUTUBE_API_KEY');
      const isChannelId = /^UC[\w-]{22}$/.test(externalId);
      const isChannelHandle = /^@[A-Za-z0-9._-]+$/.test(externalId);
      if (isChannelId || isChannelHandle) {
        const channelLookup = isChannelHandle
          ? `forHandle=${encodeURIComponent(externalId)}`
          : `id=${encodeURIComponent(externalId)}`;
        const chResponse = await fetch(
          `https://www.googleapis.com/youtube/v3/channels?${channelLookup}&part=snippet,statistics&key=${youtubeKey}`
        );
        if (chResponse.ok) {
          const chData = await chResponse.json();
          const channel = chData.items?.[0];
          if (channel) {
            const subs = Number(channel.statistics?.subscriberCount || 0);
            const subsLabel = subs >= 1000000
              ? `${(subs / 1000000).toFixed(1)}M subscribers`
              : subs >= 1000
                ? `${Math.floor(subs / 1000)}K subscribers`
                : `${subs} subscribers`;
            mediaDetails = {
              externalId: channel.id,
              title: channel.snippet.title,
              type: 'YouTube',
              media_subtype: 'channel',
              creator: channel.snippet.title,
              artwork: channel.snippet.thumbnails?.high?.url || channel.snippet.thumbnails?.medium?.url,
              description: stripHtml(channel.snippet.description),
              rating: '4.0',
              releaseDate: channel.snippet.publishedAt,
              category: 'Channel',
              language: 'English',
              totalEpisodes: Number(channel.statistics?.videoCount || 0),
              subscribers: subsLabel,
              averageLength: 'N/A',
              platforms: [
                {
                  name: 'YouTube',
                  logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/09/YouTube_full-color_icon_%282017%29.svg/159px-YouTube_full-color_icon_%282017%29.svg.png',
                  url: `https://www.youtube.com/channel/${channel.id}`
                }
              ]
            };
          }
        }
        // fall through to shared response handling below
      }
      const response = ((isChannelId || isChannelHandle) && mediaDetails)
        ? { ok: false } as Response
        : await fetch(
            `https://www.googleapis.com/youtube/v3/videos?id=${externalId}&part=snippet,contentDetails,statistics&key=${youtubeKey}`
          );
      
      if (response.ok) {
        const data = await response.json();
        const video = data.items?.[0];
        
        if (video) {
          mediaDetails = {
            externalId: video.id,
            title: video.snippet.title,
            type: 'YouTube',
            media_subtype: 'video',
            creator: video.snippet.channelTitle,
            artwork: video.snippet.thumbnails?.high?.url || video.snippet.thumbnails?.medium?.url,
            description: stripHtml(video.snippet.description),
            rating: '4.0',
            releaseDate: video.snippet.publishedAt,
            category: 'Video',
            language: 'English',
            totalEpisodes: 0,
            subscribers: video.statistics?.viewCount ? `${Math.floor(video.statistics.viewCount / 1000)}K views` : '0',
            averageLength: 'N/A',
            platforms: [
              {
                name: 'YouTube',
                logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/09/YouTube_full-color_icon_%282017%29.svg/159px-YouTube_full-color_icon_%282017%29.svg.png',
                url: `https://www.youtube.com/watch?v=${externalId}`
              }
            ]
          };
        }
      }
    } else if (source === 'googlebooks' || source === 'google_books') {
      // Google Books API
      const googleBooksKey = Deno.env.get('GOOGLE_BOOKS_API_KEY') || '';
      const apiUrl = googleBooksKey 
        ? `https://www.googleapis.com/books/v1/volumes/${externalId}?key=${googleBooksKey}`
        : `https://www.googleapis.com/books/v1/volumes/${externalId}`;
      
      const response = await fetch(apiUrl);
      
      if (response.ok) {
        const data = await response.json();
        const volumeInfo = data.volumeInfo || {};
        let description = stripHtml(volumeInfo.description);

        // Verified edition-specific correction: this ID is the Dutch edition
        // of Katherine Center's The Bodyguard. Borrow only its English synopsis;
        // never replace the saved edition, artwork, ISBN, or other metadata.
        if (externalId === 'vGM1EQAAQBAJ' &&
            volumeInfo.language === 'nl' &&
            volumeInfo.title?.trim().toLowerCase() === 'bodyguard' &&
            volumeInfo.authors?.some((author: string) => author.trim().toLowerCase() === 'katherine center')) {
          try {
            const englishId = 'Vir4zgEACAAJ';
            const englishUrl = new URL(`https://www.googleapis.com/books/v1/volumes/${englishId}`);
            if (googleBooksKey) englishUrl.searchParams.set('key', googleBooksKey);
            const englishResponse = await fetch(englishUrl.toString(), {
              signal: AbortSignal.timeout(4000),
            });
            if (!englishResponse.ok) throw new Error(`English synopsis HTTP ${englishResponse.status}`);
            const englishData = await englishResponse.json();
            const englishVolume = englishData.volumeInfo || {};
            const englishDescription = stripHtml(englishVolume.description);
            if (englishData.id !== englishId ||
                englishVolume.language !== 'en' ||
                englishVolume.title?.trim().toLowerCase() !== 'the bodyguard' ||
                !englishVolume.authors?.some((author: string) => author.trim().toLowerCase() === 'katherine center') ||
                !englishDescription) {
              throw new Error('English synopsis identity or content did not match');
            }
            description = englishDescription;
          } catch {
            // Do not make the existing book page unavailable if Google Books
            // cannot supply the verified counterpart. No identity fallback.
            console.warn('English synopsis unavailable for Google Books volume vGM1EQAAQBAJ; retaining original description');
          }
        }
        
        originalArtworkEdition = googleBookEdition({ id: externalId, volumeInfo });
        // Get the best cover image
        let coverUrl = volumeInfo.imageLinks?.extraLarge || 
                       volumeInfo.imageLinks?.large || 
                       volumeInfo.imageLinks?.medium ||
                       volumeInfo.imageLinks?.thumbnail || '';
        
        // Fix http to https
        if (coverUrl.startsWith('http://')) {
          coverUrl = coverUrl.replace('http://', 'https://');
        }
        
        mediaDetails = {
          title: volumeInfo.title,
          type: 'Book',
          creator: volumeInfo.authors?.join(', ') || 'Unknown Author',
          artwork: coverUrl,
          description,
          rating: volumeInfo.averageRating ? volumeInfo.averageRating.toFixed(1) : '0',
          google_books_rating: volumeInfo.averageRating || null,
          google_books_ratings_count: volumeInfo.ratingsCount || 0,
          releaseDate: volumeInfo.publishedDate,
          category: volumeInfo.categories?.[0] || 'Book',
          language: volumeInfo.language || 'en',
          totalEpisodes: 0,
          pageCount: volumeInfo.pageCount || 0,
          subscribers: volumeInfo.ratingsCount ? `${volumeInfo.ratingsCount} ratings` : '0',
          averageLength: volumeInfo.pageCount ? `${volumeInfo.pageCount} pages` : 'N/A',
          publisher: volumeInfo.publisher,
          isbn: volumeInfo.industryIdentifiers?.find((id: any) => id.type === 'ISBN_13')?.identifier ||
                volumeInfo.industryIdentifiers?.find((id: any) => id.type === 'ISBN_10')?.identifier,
          platforms: [
            {
              name: 'Google Books',
              logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e0/Google_Books_logo_2015.svg/220px-Google_Books_logo_2015.svg.png',
              url: volumeInfo.infoLink || `https://books.google.com/books?id=${externalId}`
            },
            {
              name: 'Amazon',
              logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Amazon_logo.svg/200px-Amazon_logo.svg.png',
              url: `https://www.amazon.com/s?k=${encodeURIComponent(volumeInfo.title || '')}`
            }
          ]
        };
      }
    } else if (source === 'itunes') {
      // Podcasts surfaced via the iTunes Search API (room Explore / search).
      const response = await fetch(`https://itunes.apple.com/lookup?id=${externalId}&entity=podcast`);
      if (response.ok) {
        const d = await response.json();
        const p = (d.results || [])[0];
        if (p) {
          let art = p.artworkUrl600 || p.artworkUrl100 || p.artworkUrl60 || '';
          if (art.startsWith('http://')) art = art.replace('http://', 'https://');
          mediaDetails = {
            title: p.collectionName || p.trackName,
            type: 'Podcast',
            creator: p.artistName || 'Unknown',
            artwork: art,
            description: p.primaryGenreName ? `${p.primaryGenreName} podcast` : '',
            rating: '0',
            releaseDate: p.releaseDate || null,
            category: p.primaryGenreName || 'Podcast',
            language: p.country || 'US',
            totalEpisodes: p.trackCount || 0,
            subscribers: '0',
            averageLength: 'N/A',
            genres: p.genres || [],
            platforms: [
              {
                name: 'Apple Podcasts',
                logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e7/Podcasts_%28iOS%29.svg/240px-Podcasts_%28iOS%29.svg.png',
                url: p.collectionViewUrl || p.trackViewUrl || `https://podcasts.apple.com/search?term=${encodeURIComponent(p.collectionName || '')}`
              }
            ]
          };
        }
      }
    } else if (source === 'openlibrary' || source === 'open_library') {
      let response;
      let data;
      
      // Check if externalId is an ISBN (all digits and hyphens)
      const isISBN = /^[\d-]+$/.test(externalId);
      
      // Strip 'works/' prefix if already present (some IDs come as 'works/OL123')
      const cleanId = externalId.replace(/^\/?works\//, '');
      
      if (isISBN) {
        // For ISBN-based lookups, use Google Books first (broader coverage of current titles)
        const googleBooksKey = Deno.env.get('GOOGLE_BOOKS_API_KEY') || '';
        const gbUrl = `https://www.googleapis.com/books/v1/volumes?q=isbn:${externalId}${googleBooksKey ? `&key=${googleBooksKey}` : ''}`;
        const gbResp = await fetch(gbUrl);
        if (gbResp.ok) {
          const gbData = await gbResp.json();
          const vol = gbData.items?.[0];
          if (vol) {
            const vi = vol.volumeInfo;
            // Exact ISBN first. Alternate-edition selection belongs to the shared resolver,
            // never the first search hit that happens to contain a thumbnail.
            let coverUrl = vi.industryIdentifiers?.some((id: any) =>
              String(id.identifier).replace(/[-\s]/g, "") === externalId.replace(/[-\s]/g, "")) && vi.imageLinks?.thumbnail
              ? vi.imageLinks.thumbnail.replace('http://', 'https://')
              : null;
            if (!coverUrl) {
              coverUrl = `https://covers.openlibrary.org/b/isbn/${externalId}-L.jpg`;
            }
            mediaDetails = {
              title: vi.title,
              type: 'Book',
              creator: vi.authors?.[0] || 'Unknown Author',
              artwork: coverUrl,
              description: stripHtml(vi.description),
              rating: vi.averageRating ? String(vi.averageRating) : '4.0',
              google_books_rating: vi.averageRating || null,
              google_books_ratings_count: vi.ratingsCount || 0,
              releaseDate: vi.publishedDate,
              category: vi.categories?.[0] || 'Fiction',
              language: vi.language || 'English',
              totalEpisodes: 0,
              subscribers: '0',
              averageLength: vi.pageCount ? `${vi.pageCount} pages` : 'N/A',
              subjects: vi.categories?.slice(0, 5) || [],
              platforms: [
                {
                  name: 'Amazon',
                  logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Amazon_logo.svg/200px-Amazon_logo.svg.png',
                  url: `https://www.amazon.com/s?k=${encodeURIComponent(vi.title || '')}`
                },
                {
                  name: 'Google Books',
                  logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Google_Books_logo_2015.svg/200px-Google_Books_logo_2015.svg.png',
                  url: vi.infoLink || `https://books.google.com/books?isbn=${externalId}`
                },
                {
                  name: 'Goodreads',
                  logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1a/Goodreads_logo.svg/200px-Goodreads_logo.svg.png',
                  url: `https://www.goodreads.com/search?q=${encodeURIComponent(vi.title || '')}`
                }
              ]
            };
          }
        }

        // Fallback: Open Library if Google Books returned nothing
        if (!mediaDetails) {
          const olResp = await fetch(`https://openlibrary.org/isbn/${externalId}.json`);
          if (olResp.ok) {
            const bookData = await olResp.json();
            if (bookData.works?.[0]?.key) {
              const workId = bookData.works[0].key.replace('/works/', '');
              const workResponse = await fetch(`https://openlibrary.org/works/${workId}.json`);
              if (workResponse.ok) {
                data = await workResponse.json();
                data.isbn = externalId;
              }
            } else {
              data = bookData;
              data.first_publish_date = bookData.publish_date;
              data.subjects = bookData.subjects || [];
            }
          }
        }
      } else {
        // Standard work ID lookup - use cleanId to avoid double 'works/' prefix
        response = await fetch(`https://openlibrary.org/works/${cleanId}.json`);
        if (response.ok) {
          data = await response.json();
        }
      }
      
      if (data) {
        const authorResponse = await fetch(`https://openlibrary.org${data.authors?.[0]?.author?.key || data.authors?.[0]?.key}.json`);
        const authorData = authorResponse.ok ? await authorResponse.json() : null;

        // Get cover image - prefer ISBN-based lookup for better quality
        let coverUrl = null;
        if (data.isbn || isISBN) {
          coverUrl = `https://covers.openlibrary.org/b/isbn/${data.isbn || externalId}-L.jpg`;
        } else if (data.covers?.[0]) {
          coverUrl = `https://covers.openlibrary.org/b/id/${data.covers[0]}-L.jpg`;
        }

        // Try Google Books by title to get a community rating
        let gbRating: number | null = null;
        let gbRatingsCount = 0;
        if (data.title) {
          try {
            const googleBooksKey = Deno.env.get('GOOGLE_BOOKS_API_KEY') || '';
            const gbTitleUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(`intitle:${data.title}`)}&maxResults=5&printType=books${googleBooksKey ? `&key=${googleBooksKey}` : ''}`;
            const gbRes = await fetch(gbTitleUrl);
            if (gbRes.ok) {
              const gbData = await gbRes.json();
              const match = (gbData.items || []).find((item: any) => item.volumeInfo?.averageRating);
              if (match) {
                gbRating = match.volumeInfo.averageRating;
                gbRatingsCount = match.volumeInfo.ratingsCount || 0;
              }
            }
          } catch { /* silent */ }
        }

        mediaDetails = {
          title: data.title,
          type: 'Book',
          creator: authorData?.name || data.by_statement || 'Unknown Author',
          artwork: coverUrl,
          description: stripHtml(typeof data.description === 'string' ? data.description : data.description?.value),
          rating: gbRating ? gbRating.toFixed(1) : '4.2',
          google_books_rating: gbRating,
          google_books_ratings_count: gbRatingsCount,
          releaseDate: data.first_publish_date || data.publish_date,
          category: data.subjects?.[0] || 'Fiction',
          language: 'English',
          totalEpisodes: 0,
          subscribers: '0',
          averageLength: 'N/A',
          subjects: data.subjects?.slice(0, 5) || [],
          platforms: [
            {
              name: 'Amazon',
              logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Amazon_logo.svg/200px-Amazon_logo.svg.png',
              url: `https://www.amazon.com/s?k=${encodeURIComponent(data.title)}`
            },
            {
              name: 'Goodreads',
              logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1a/Goodreads_logo.svg/200px-Goodreads_logo.svg.png',
              url: `https://www.goodreads.com/search?q=${encodeURIComponent(data.title)}`
            },
            {
              name: 'Open Library',
              logo: 'https://openlibrary.org/static/images/openlibrary-logo-tighter.svg',
              url: isISBN ? `https://openlibrary.org/isbn/${externalId}` : `https://openlibrary.org/works/${externalId}`
            }
          ]
        };
      }
    }

    if (!mediaDetails) {
      return new Response(JSON.stringify({ error: 'Media not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (isBookSource(source) && (isBookType(mediaType) || isBookType(mediaDetails.type))) {
      const choice = await resolveBookCover({
        media_type: "book", external_source: source, external_id: externalId,
        title: mediaDetails.title || "", creator: mediaDetails.creator, image_url: mediaDetails.artwork || "",
      }, {
        mode: "missing", originalEdition: originalArtworkEdition,
        googleBooksKey: Deno.env.get("GOOGLE_BOOKS_API_KEY"),
      });
      mediaDetails.artwork = choice.image_url;
      mediaDetails.artwork_status = choice.cover_status;
      mediaDetails.artwork_resolution_version = 1;
    }

    return new Response(JSON.stringify(mediaDetails), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('Get media details error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500
    });
  }
});

async function getSpotifyToken() {
  const clientId = Deno.env.get('SPOTIFY_CLIENT_ID');
  const clientSecret = Deno.env.get('SPOTIFY_CLIENT_SECRET');
  
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Authorization': 'Basic ' + btoa(clientId + ':' + clientSecret)
    },
    body: 'grant_type=client_credentials'
  });

  const data = await response.json();
  return data.access_token;
}
