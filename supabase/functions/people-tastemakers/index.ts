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
  const fromComputed = Array.isArray(user.computed_favorite_media_types)
    ? user.computed_favorite_media_types
        .map((t: unknown) => MEDIA_LABEL[String(t || "").toLowerCase()])
        .filter(Boolean)
    : [];
  const topTypes: string[] = [...new Set(fromComputed)].slice(0, 2);
  if (topTypes.length < 2 && typeCounts && typeCounts.size > 0) {
    const ranked = [...typeCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([type]) => MEDIA_LABEL[type])
      .filter(Boolean);
    for (const label of ranked) {
      if (!topTypes.includes(label)) topTypes.push(label);
      if (topTypes.length >= 2) break;
    }
  }
  if (topTypes.length === 2) return `${topTypes[0]} & ${topTypes[1].toLowerCase()}`;
  if (topTypes.length === 1) return topTypes[0];
  return "Entertainment tastemaker";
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
          .select("id,people_discoverable,is_persona")
          .eq("id", targetId)
          .maybeSingle();
        if (targetErr || !target || !target.people_discoverable || target.is_persona) {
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

      const { count } = await db
        .from("tastemaker_follows")
        .select("id", { count: "exact", head: true })
        .eq("tastemaker_id", targetId);

      return json({
        ok: true,
        tastemaker_id: targetId,
        is_following: action === "follow",
        follower_count: count ?? 0,
      });
    }

    if (action !== "load") {
      return json({ error: "Unsupported action" }, 400);
    }

    const queryText = String(body?.query || "").trim().toLowerCase();

    const [{ data: users, error: usersErr }, { data: follows, error: followsErr }] = await Promise.all([
      db
        .from("users")
        .select("id,user_name,display_name,first_name,last_name,avatar,is_featured_tastemaker,tastemaker_tagline,computed_favorite_media_types,people_discoverable,is_persona")
        .eq("people_discoverable", true)
        .or("is_persona.is.null,is_persona.eq.false")
        .limit(200),
      db
        .from("tastemaker_follows")
        .select("follower_id,tastemaker_id"),
    ]);

    if (usersErr) return json({ error: `Could not load tastemakers: ${usersErr.message}` }, 500);
    if (followsErr) return json({ error: `Could not load follows: ${followsErr.message}` }, 500);

    const eligibleUsers = (users || []).filter((u: any) =>
      u.id && u.id !== myId && !blockedIds.has(u.id),
    );
    const eligibleIds = eligibleUsers.map((u: any) => u.id);

    // Fetch recent public post counts & top media types for eligible users
    const postCountByUser = new Map<string, number>();
    const mediaTypesByUser = new Map<string, Map<string, number>>();
    if (eligibleIds.length > 0) {
      const { data: recentPosts } = await db
        .from("social_posts")
        .select("user_id,media_type")
        .in("user_id", eligibleIds.slice(0, 100))
        .order("created_at", { ascending: false })
        .limit(1000);
      for (const p of recentPosts || []) {
        if (!p.user_id) continue;
        postCountByUser.set(p.user_id, (postCountByUser.get(p.user_id) || 0) + 1);
        const mt = String(p.media_type || "").toLowerCase();
        if (mt && MEDIA_LABEL[mt]) {
          if (!mediaTypesByUser.has(p.user_id)) mediaTypesByUser.set(p.user_id, new Map());
          const map = mediaTypesByUser.get(p.user_id)!;
          map.set(mt, (map.get(mt) || 0) + 1);
        }
      }
    }

    const followerCountByUser = new Map<string, number>();
    const myFollowingIds = new Set<string>();
    for (const f of follows || []) {
      followerCountByUser.set(f.tastemaker_id, (followerCountByUser.get(f.tastemaker_id) || 0) + 1);
      if (myId && f.follower_id === myId) myFollowingIds.add(f.tastemaker_id);
    }

    const mapped = eligibleUsers.map((u: any) => {
      const followerCount = followerCountByUser.get(u.id) || 0;
      const postCount = postCountByUser.get(u.id) || 0;
      return {
        id: u.id,
        user_name: u.user_name,
        display_name: formatDisplayName(u),
        avatar: u.avatar || null,
        tagline: buildTagline(u, mediaTypesByUser.get(u.id)),
        is_featured: !!u.is_featured_tastemaker,
        follower_count: followerCount,
        post_count: postCount,
        is_following: myFollowingIds.has(u.id),
      };
    });

    const rankScore = (t: (typeof mapped)[number]) => t.follower_count * 5 + t.post_count;

    const featured = mapped
      .filter((t) => t.is_featured)
      .sort((a, b) => rankScore(b) - rankScore(a));

    const tastemakers = mapped
      .filter((t) => !t.is_featured && (t.post_count > 0 || t.follower_count > 0))
      .sort((a, b) => rankScore(b) - rankScore(a))
      .slice(0, 15);

    const search_results = queryText.length >= 2
      ? mapped
          .filter((t) =>
            t.display_name.toLowerCase().includes(queryText) ||
            String(t.user_name || "").toLowerCase().includes(queryText) ||
            t.tagline.toLowerCase().includes(queryText),
          )
          .sort((a, b) => rankScore(b) - rankScore(a))
          .slice(0, 12)
      : null;

    return json({
      featured,
      tastemakers,
      search_results,
      following_ids: [...myFollowingIds],
    });
  } catch (err: any) {
    console.error("people-tastemakers error:", err);
    return json({ error: err?.message || "Unexpected error" }, 500);
  }
});
