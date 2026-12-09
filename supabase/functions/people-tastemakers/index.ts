import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "OPTIONS, POST",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const MEDIA_LABEL: Record<string, string> = {
  book: "Books",
  movie: "Movies",
  tv: "Television",
  music: "Music",
  podcast: "Podcasts",
  youtube: "YouTube",
  game: "Games",
};

function formatDisplayName(u: any): string {
  const first = String(u.first_name || "").trim();
  const last = String(u.last_name || "").trim();
  if (first && last) return `${first} ${last[0].toUpperCase()}.`;
  if (u.display_name && String(u.display_name).trim()) return String(u.display_name).trim();
  if (first) return first;
  return String(u.user_name || "Consumed Member");
}

function buildTagline(user: any, typeCounts?: Map<string, number>): string {
  if (user.tastemaker_tagline && String(user.tastemaker_tagline).trim()) {
    return String(user.tastemaker_tagline).trim();
  }
  const topTypes: string[] = [];
  if (typeCounts && typeCounts.size > 0) {
    const ranked = [...typeCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([type]) => MEDIA_LABEL[type])
      .filter(Boolean);
    for (const label of ranked) {
      if (!topTypes.includes(label)) topTypes.push(label);
      if (topTypes.length >= 2) break;
    }
  }
  if (topTypes.length < 2 && Array.isArray(user.computed_favorite_media_types)) {
    for (const t of user.computed_favorite_media_types) {
      const label = MEDIA_LABEL[String(t || "").toLowerCase()];
      if (label && !topTypes.includes(label)) topTypes.push(label);
      if (topTypes.length >= 2) break;
    }
  }
  if (topTypes.length === 2) return `${topTypes[0]} & ${topTypes[1].toLowerCase()}`;
  if (topTypes.length === 1) return topTypes[0];
  return "Entertainment tastemaker";
}

async function requireAdmin(db: any, userId: string | null): Promise<boolean> {
  if (!userId) return false;
  const { data } = await db.from("users").select("is_admin").eq("id", userId).maybeSingle();
  return data?.is_admin === true;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const db = createClient(
      Deno.env.get("SUPABASE_URL") || "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") || "";
    let myId: string | null = null;
    if (token) {
      const { data: { user } } = await db.auth.getUser(token);
      if (user?.id) myId = user.id;
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "load");

    // --- Admin-only Featured Tastemaker controls ---
    if (action === "admin_list_featured" || action === "admin_search_users" || action === "admin_set_featured") {
      if (!(await requireAdmin(db, myId))) {
        return json({ error: "Admin access required." }, 403);
      }

      if (action === "admin_list_featured") {
        const { data, error } = await db
          .from("users")
          .select("id,user_name,display_name,first_name,last_name,avatar,is_featured_tastemaker,tastemaker_tagline")
          .eq("is_featured_tastemaker", true)
          .order("display_name", { ascending: true });
        if (error) return json({ error: error.message }, 500);
        return json({
          featured: (data || []).map((u: any) => ({
            id: u.id,
            user_name: u.user_name,
            display_name: u.display_name || formatDisplayName(u),
            avatar: u.avatar || null,
            is_featured_tastemaker: !!u.is_featured_tastemaker,
            tastemaker_tagline: u.tastemaker_tagline || "",
          })),
        });
      }

      if (action === "admin_search_users") {
        const q = String(body?.query || "").trim();
        if (q.length < 2) return json({ users: [] });
        const escaped = q.replace(/[%_]/g, "");
        const { data, error } = await db
          .from("users")
          .select("id,user_name,display_name,first_name,last_name,avatar,is_featured_tastemaker,tastemaker_tagline,is_persona")
          .or(`user_name.ilike.%${escaped}%,display_name.ilike.%${escaped}%,first_name.ilike.%${escaped}%`)
          .limit(20);
        if (error) return json({ error: error.message }, 500);
        return json({
          users: (data || []).map((u: any) => ({
            id: u.id,
            user_name: u.user_name,
            display_name: u.display_name || formatDisplayName(u),
            avatar: u.avatar || null,
            is_featured_tastemaker: !!u.is_featured_tastemaker,
            tastemaker_tagline: u.tastemaker_tagline || "",
            is_persona: !!u.is_persona,
          })),
        });
      }

      if (action === "admin_set_featured") {
        const targetId = String(body?.user_id || "");
        if (!UUID_RE.test(targetId)) return json({ error: "Invalid user_id" }, 400);
        const isFeatured = Boolean(body?.is_featured);
        const rawTagline = typeof body?.tagline === "string" ? body.tagline.trim().slice(0, 80) : null;
        const { data, error } = await db
          .from("users")
          .update({
            is_featured_tastemaker: isFeatured,
            tastemaker_tagline: rawTagline || null,
          })
          .eq("id", targetId)
          .select("id,user_name,display_name,first_name,last_name,avatar,is_featured_tastemaker,tastemaker_tagline")
          .single();
        if (error) return json({ error: error.message }, 500);
        return json({
          ok: true,
          user: {
            id: data.id,
            user_name: data.user_name,
            display_name: data.display_name || formatDisplayName(data),
            avatar: data.avatar || null,
            is_featured_tastemaker: !!data.is_featured_tastemaker,
            tastemaker_tagline: data.tastemaker_tagline || "",
          },
        });
      }
    }

    // Load blocked user IDs in either direction when authenticated
    const blockedIds = new Set<string>();
    if (myId) {
      const { data: blocks } = await db
        .from("user_blocks")
        .select("blocker_id,blocked_id")
        .or(`blocker_id.eq.${myId},blocked_id.eq.${myId}`);
      for (const b of blocks || []) {
        if (b.blocker_id && b.blocker_id !== myId) blockedIds.add(b.blocker_id);
        if (b.blocked_id && b.blocked_id !== myId) blockedIds.add(b.blocked_id);
      }
    }

    if (action === "follow" || action === "unfollow") {
      if (!myId) return json({ error: "Sign in to follow tastemakers." }, 401);
      const targetId = String(body?.tastemaker_id || "");
      if (!UUID_RE.test(targetId) || targetId === myId) {
        return json({ error: "Invalid tastemaker_id" }, 400);
      }
      if (blockedIds.has(targetId)) {
        return json({ error: "This account is unavailable." }, 403);
      }
      if (action === "follow") {
        const { data: target, error: targetErr } = await db
          .from("users")
          .select("id,people_discoverable,is_featured_tastemaker,is_persona")
          .eq("id", targetId)
          .maybeSingle();
        if (targetErr || !target || (!target.people_discoverable && !target.is_featured_tastemaker) || target.is_persona) {
          return json({ error: "Tastemaker not found." }, 404);
        }
        const { error: upsertErr } = await db
          .from("tastemaker_follows")
          .upsert(
            { follower_id: myId, tastemaker_id: targetId },
            { onConflict: "follower_id,tastemaker_id", ignoreDuplicates: true },
          );
        if (upsertErr) return json({ error: upsertErr.message }, 500);
      } else {
        const { error: delErr } = await db
          .from("tastemaker_follows")
          .delete()
          .eq("follower_id", myId)
          .eq("tastemaker_id", targetId);
        if (delErr) return json({ error: delErr.message }, 500);
      }

      return json({
        ok: true,
        tastemaker_id: targetId,
        is_following: action === "follow",
      });
    }

    if (action === "profile_preview") {
      const targetId = String(body?.target_user_id || "");
      if (!UUID_RE.test(targetId)) return json({ allowed: false }, 200);
      if (blockedIds.has(targetId)) return json({ allowed: false }, 200);

      const [userRes, dnaRes, listsRes, pointsRes, followRes] = await Promise.all([
        db
          .from("users")
          .select("id,user_name,display_name,first_name,last_name,avatar,people_discoverable,is_featured_tastemaker,tastemaker_tagline,computed_favorite_genres,computed_favorite_media_types,is_persona")
          .eq("id", targetId)
          .maybeSingle(),
        db
          .from("dna_profiles")
          .select("favorite_genres,favorite_media_types,is_private,label,core_archetype")
          .eq("user_id", targetId)
          .maybeSingle(),
        db
          .from("lists")
          .select("id,title,is_private,visibility")
          .eq("user_id", targetId),
        db
          .from("user_points")
          .select("all_time")
          .eq("user_id", targetId)
          .maybeSingle(),
        myId && myId !== targetId
          ? db
              .from("tastemaker_follows")
              .select("tastemaker_id")
              .eq("follower_id", myId)
              .eq("tastemaker_id", targetId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      const targetUser = userRes.data;
      if (!targetUser || targetUser.is_persona) return json({ allowed: false }, 200);

      const isHeidiTop = String(targetUser.user_name || "").trim().toLowerCase() === "heidiisconsumed";
      const isEligible = Boolean(
        targetUser.people_discoverable || targetUser.is_featured_tastemaker || isHeidiTop,
      );
      if (!isEligible) return json({ allowed: false }, 200);

      // Respect explicit DNA privacy unless account is an official featured partner
      if (dnaRes.data?.is_private === true && !targetUser.is_featured_tastemaker) {
        return json({ allowed: false }, 200);
      }

      const privateListIds = new Set<string>();
      const listTierById = new Map<string, number>();
      for (const l of listsRes.data || []) {
        if (l.is_private === true || String(l.visibility || "").toLowerCase() === "private") {
          privateListIds.add(String(l.id));
        }
        const lt = String(l.title || "").trim().toLowerCase();
        if (lt === "did not finish" || lt === "dnf") listTierById.set(String(l.id), 99);
        else if (lt === "favorites" || lt === "favorite") listTierById.set(String(l.id), 1);
        else if (lt === "currently" || lt === "finished") listTierById.set(String(l.id), 2);
        else if (lt === "want to" || lt === "queue") listTierById.set(String(l.id), 3);
        else listTierById.set(String(l.id), 2);
      }

      // Fetch recent list_items and public count (excluding private lists)
      const { data: rawItems } = await db
        .from("list_items")
        .select("id,list_id,title,creator,image_url,media_type,external_id,external_source,created_at")
        .eq("user_id", targetId)
        .order("created_at", { ascending: false })
        .limit(400);

      const publicItems = (rawItems || []).filter(
        (item: any) => !item.list_id || !privateListIds.has(String(item.list_id)),
      );

      // Prioritize Favorites -> Currently/Finished -> Want To, excluding Did Not Finish
      const rankedPreviewItems = [...publicItems]
        .filter((item: any) => (item.list_id ? (listTierById.get(String(item.list_id)) ?? 2) : 2) < 99)
        .sort((a: any, b: any) => {
          const tierA = a.list_id ? (listTierById.get(String(a.list_id)) ?? 2) : 2;
          const tierB = b.list_id ? (listTierById.get(String(b.list_id)) ?? 2) : 2;
          if (tierA !== tierB) return tierA - tierB;
          const hasArtA = a.image_url && !String(a.image_url).includes("books.google.com/books/content") ? 1 : 0;
          const hasArtB = b.image_url && !String(b.image_url).includes("books.google.com/books/content") ? 1 : 0;
          if (hasArtA !== hasArtB) return hasArtB - hasArtA;
          return String(b.created_at || "").localeCompare(String(a.created_at || ""));
        });

      const seenTitles = new Set<string>();
      const recentItems: Array<{
        id: string;
        title: string;
        media_type: string;
        image_url: string | null;
        external_id: string | null;
        external_source: string | null;
        creator: string;
      }> = [];

      for (const item of rankedPreviewItems) {
        const title = String(item.title || "").trim();
        if (!title) continue;
        const key = `${String(item.media_type || "").toLowerCase()}:${title.toLowerCase()}`;
        if (seenTitles.has(key)) continue;
        seenTitles.add(key);
        recentItems.push({
          id: String(item.id),
          title,
          media_type: String(item.media_type || "movie").toLowerCase(),
          image_url: item.image_url || null,
          external_id: item.external_id || null,
          external_source: item.external_source || null,
          creator: String(item.creator || ""),
        });
        if (recentItems.length >= 8) break;
      }

      const rawGenres: string[] = [
        ...(Array.isArray(dnaRes.data?.favorite_genres) ? dnaRes.data.favorite_genres : []),
        ...(Array.isArray(targetUser.computed_favorite_genres) ? targetUser.computed_favorite_genres : []),
      ]
        .map((g: any) => String(g || "").trim())
        .filter(Boolean);
      const favoriteGenres = [...new Set(rawGenres)].slice(0, 6);

      const rawTypes: string[] = [
        ...(Array.isArray(targetUser.computed_favorite_media_types) ? targetUser.computed_favorite_media_types : []),
        ...(Array.isArray(dnaRes.data?.favorite_media_types) ? dnaRes.data.favorite_media_types : []),
      ]
        .map((t: any) => MEDIA_LABEL[String(t || "").toLowerCase()] || "")
        .filter(Boolean);
      const favoriteMediaTypes = [...new Set(rawTypes)].slice(0, 4);

      return json({
        allowed: true,
        preview: {
          id: targetUser.id,
          user_name: targetUser.user_name,
          display_name: targetUser.is_featured_tastemaker && targetUser.display_name
            ? String(targetUser.display_name).trim()
            : formatDisplayName(targetUser),
          avatar: targetUser.avatar || null,
          tagline: buildTagline(targetUser),
          archetype_label: dnaRes.data?.label || dnaRes.data?.core_archetype || null,
          is_featured: !!targetUser.is_featured_tastemaker,
          is_following: Boolean(followRes.data),
          items_tracked: publicItems.length,
          total_points: Number(pointsRes.data?.all_time || 0),
          favorite_genres: favoriteGenres,
          favorite_media_types: favoriteMediaTypes,
          recent_items: recentItems,
        },
      });
    }

    if (action !== "load") {
      return json({ error: "Unsupported action" }, 400);
    }

    const queryText = String(body?.query || "").trim().toLowerCase();

    // Load featured + discoverable users, follows, and behind-the-scenes organic credits
    const [
      { data: users, error: usersErr },
      { data: follows, error: followsErr },
      creditsRes,
    ] = await Promise.all([
      db
        .from("users")
        .select("id,user_name,display_name,first_name,last_name,avatar,is_featured_tastemaker,tastemaker_tagline,computed_favorite_media_types,computed_favorite_genres,people_discoverable,is_persona")
        .or("people_discoverable.eq.true,is_featured_tastemaker.eq.true")
        .or("is_persona.is.null,is_persona.eq.false")
        .limit(300),
      db
        .from("tastemaker_follows")
        .select("follower_id,tastemaker_id"),
      db
        .from("tastemaker_credits")
        .select("tastemaker_user_id,media_type"),
    ]);

    if (usersErr) return json({ error: `Could not load tastemakers: ${usersErr.message}` }, 500);
    if (followsErr) return json({ error: `Could not load follows: ${followsErr.message}` }, 500);

    // Tally organic tastemaker credits behind the scenes (never exposed as public numbers)
    const creditCountByUser = new Map<string, number>();
    const creditMediaTypesByUser = new Map<string, Map<string, number>>();
    if (!creditsRes.error && Array.isArray(creditsRes.data)) {
      for (const row of creditsRes.data) {
        const uid = row.tastemaker_user_id;
        if (!uid) continue;
        creditCountByUser.set(uid, (creditCountByUser.get(uid) || 0) + 1);
        const mt = String(row.media_type || "").toLowerCase();
        if (mt && MEDIA_LABEL[mt]) {
          if (!creditMediaTypesByUser.has(uid)) creditMediaTypesByUser.set(uid, new Map());
          const map = creditMediaTypesByUser.get(uid)!;
          map.set(mt, (map.get(mt) || 0) + 1);
        }
      }
    }

    const myFollowingIds = new Set<string>();
    for (const f of follows || []) {
      if (myId && f.follower_id === myId) myFollowingIds.add(f.tastemaker_id);
    }

    const eligibleUsers = (users || []).filter((u: any) =>
      u.id && !blockedIds.has(u.id),
    );

    // 1. Featured Tastemakers — manually designated, independent of organic ranking
    const featuredUsers = eligibleUsers
      .filter((u: any) => u.is_featured_tastemaker === true)
      .sort((a: any, b: any) => String(a.display_name || a.user_name || "").localeCompare(String(b.display_name || b.user_name || "")));

    // 2. Top Tastemakers — organically earned from tastemaker_credits, plus @heidiisconsumed
    //    always included as an active top poster while organic credits build up.
    //    (Featured status never boosts organic ranking.)
    const isAlwaysTopPoster = (u: any) =>
      String(u.user_name || "").trim().toLowerCase() === "heidiisconsumed";

    const topUsers = eligibleUsers
      .filter((u: any) => {
        if (isAlwaysTopPoster(u)) return true;
        return u.id !== myId && u.people_discoverable && (creditCountByUser.get(u.id) || 0) > 0;
      })
      .sort((a: any, b: any) => {
        const diff = (creditCountByUser.get(b.id) || 0) - (creditCountByUser.get(a.id) || 0);
        if (diff !== 0) return diff;
        return Number(isAlwaysTopPoster(b)) - Number(isAlwaysTopPoster(a));
      })
      .slice(0, 15);

    // Enrich visible Tastemakers with real taste signals (top genres + 3 favorite/finished public posters)
    const visibleUserIds = [...new Set([...featuredUsers, ...topUsers].map((u: any) => u.id))];
    const dnaByUser = new Map<string, any>();
    const recentPostersByUser = new Map<string, Array<{ title: string; media_type: string; image_url: string | null }>>();
    const posterContextByUser = new Map<string, "favorites" | "recent" | "want_to">();

    if (visibleUserIds.length > 0) {
      const [dnaRowsRes, listRowsRes, itemRowsRes] = await Promise.all([
        db
          .from("dna_profiles")
          .select("user_id,favorite_genres,favorite_media_types,label,core_archetype,is_private")
          .in("user_id", visibleUserIds),
        db
          .from("lists")
          .select("id,user_id,title,is_private,visibility")
          .in("user_id", visibleUserIds),
        db
          .from("list_items")
          .select("user_id,list_id,title,media_type,image_url,created_at")
          .in("user_id", visibleUserIds)
          .order("created_at", { ascending: false })
          .limit(600),
      ]);

      for (const row of dnaRowsRes.data || []) {
        dnaByUser.set(row.user_id, row);
      }

      const privateListIds = new Set<string>();
      const listTierById = new Map<string, number>();
      for (const l of listRowsRes.data || []) {
        if (l.is_private === true || String(l.visibility || "").toLowerCase() === "private") {
          privateListIds.add(String(l.id));
        }
        const lt = String(l.title || "").trim().toLowerCase();
        if (lt === "did not finish" || lt === "dnf") listTierById.set(String(l.id), 99);
        else if (lt === "favorites" || lt === "favorite") listTierById.set(String(l.id), 1);
        else if (lt === "currently" || lt === "finished") listTierById.set(String(l.id), 2);
        else if (lt === "want to" || lt === "queue") listTierById.set(String(l.id), 3);
        else listTierById.set(String(l.id), 2);
      }

      const itemsByUser = new Map<string, any[]>();
      for (const item of itemRowsRes.data || []) {
        if (item.list_id && privateListIds.has(String(item.list_id))) continue;
        const tier = item.list_id ? (listTierById.get(String(item.list_id)) ?? 2) : 2;
        if (tier >= 99) continue; // exclude Did Not Finish
        const uid = item.user_id;
        if (!uid || !String(item.title || "").trim()) continue;
        if (!itemsByUser.has(uid)) itemsByUser.set(uid, []);
        itemsByUser.get(uid)!.push({ ...item, _tier: tier });
      }

      for (const [uid, items] of itemsByUser.entries()) {
        items.sort((a, b) => {
          if (a._tier !== b._tier) return a._tier - b._tier;
          const goodArtA = a.image_url && !String(a.image_url).includes("books.google.com/books/content") ? 1 : 0;
          const goodArtB = b.image_url && !String(b.image_url).includes("books.google.com/books/content") ? 1 : 0;
          if (goodArtA !== goodArtB) return goodArtB - goodArtA;
          return String(b.created_at || "").localeCompare(String(a.created_at || ""));
        });

        const seen = new Set<string>();
        const picked: Array<{ title: string; media_type: string; image_url: string | null }> = [];
        let bestTier = 3;
        for (const item of items) {
          const title = String(item.title || "").trim();
          const key = `${String(item.media_type || "").toLowerCase()}:${title.toLowerCase()}`;
          if (seen.has(key)) continue;
          seen.add(key);
          if (picked.length === 0) bestTier = item._tier;
          picked.push({
            title,
            media_type: String(item.media_type || "movie").toLowerCase(),
            image_url: item.image_url || null,
          });
          if (picked.length >= 3) break;
        }
        recentPostersByUser.set(uid, picked);
        posterContextByUser.set(uid, bestTier === 1 ? "favorites" : bestTier === 2 ? "recent" : "want_to");
      }
    }

    const toPublicTastemaker = (u: any) => {
      const dna = dnaByUser.get(u.id);
      const isPrivateDna = dna?.is_private === true && !u.is_featured_tastemaker;
      const rawGenres: string[] = isPrivateDna
        ? []
        : [
            ...(Array.isArray(dna?.favorite_genres) ? dna.favorite_genres : []),
            ...(Array.isArray(u.computed_favorite_genres) ? u.computed_favorite_genres : []),
          ]
            .map((g: any) => String(g || "").trim())
            .filter(Boolean);
      const favorite_genres = [...new Set(rawGenres)].slice(0, 3);
      const archetype_label = isPrivateDna ? null : (dna?.label || dna?.core_archetype || null);
      const recent_posters = isPrivateDna ? [] : (recentPostersByUser.get(u.id) || []);
      const poster_context = isPrivateDna ? "recent" : (posterContextByUser.get(u.id) || "recent");
      const tagline =
        (u.tastemaker_tagline && String(u.tastemaker_tagline).trim()) ||
        (favorite_genres.length > 0 ? favorite_genres.join(" · ") : buildTagline(u, creditMediaTypesByUser.get(u.id)));

      return {
        id: u.id,
        user_name: u.user_name,
        display_name: u.is_featured_tastemaker && u.display_name ? String(u.display_name).trim() : formatDisplayName(u),
        avatar: u.avatar || null,
        tagline,
        archetype_label,
        favorite_genres,
        recent_posters,
        poster_context,
        is_featured: !!u.is_featured_tastemaker,
        is_following: myFollowingIds.has(u.id),
      };
    };

    const featured = featuredUsers.map(toPublicTastemaker);
    const topTastemakers = topUsers.map(toPublicTastemaker);

    const search_results = queryText.length >= 2
      ? eligibleUsers
          .filter((u: any) => u.id !== myId)
          .map(toPublicTastemaker)
          .filter((t) =>
            t.display_name.toLowerCase().includes(queryText) ||
            String(t.user_name || "").toLowerCase().includes(queryText) ||
            t.tagline.toLowerCase().includes(queryText),
          )
          .sort((a, b) => Number(b.is_featured) - Number(a.is_featured) || (creditCountByUser.get(b.id) || 0) - (creditCountByUser.get(a.id) || 0))
          .slice(0, 12)
      : null;

    return json({
      featured,
      tastemakers: topTastemakers,
      search_results,
      following_ids: [...myFollowingIds],
    });
  } catch (err: any) {
    console.error("people-tastemakers error:", err);
    return json({ error: err?.message || "Unexpected error" }, 500);
  }
});
