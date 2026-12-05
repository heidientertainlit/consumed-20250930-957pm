import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createPairingHandler } from "../_shared/media-pairing-handler.ts";
import { createSimilarityProviders } from "../_shared/media-similarity-providers.ts";
import { createCatalogVideoGate } from "../_shared/catalog-video-classification.ts";

// Reuse the existing movie/TV exclusion policy. Search clearance cannot be
// inferred from a client-picked ID; direct publication must not bypass it.
const publicationGate = createCatalogVideoGate({
  tmdbKey: () => Deno.env.get("TMDB_API_KEY"),
  modelKey: () => Deno.env.get("OPENAI_API_KEY"),
});

// Gateway verification is disabled in config; every request authenticates here.
// This endpoint only writes its own contribution table, never catalog,
// tracking, rating, Top 5, DNA, or automatic recommendation data.
Deno.serve(async (req: Request) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } });
  const query = (source: { type: string; source: string; externalId: string }) => db.from("media_pairing_suggestions").select(
    "id,suggested_title,suggested_media_type,suggested_external_source,suggested_external_id,is_public",
  ).eq("source_media_type", source.type).eq("source_external_source", source.source).eq("source_external_id", source.externalId);
  return createPairingHandler({
    async authenticate(token) {
      const { data: { user }, error } = await db.auth.getUser(token);
      if (error || !user) return null;
      const account = await db.from("users").select("id,is_persona").eq("id", user.id).maybeSingle();
      if (account.error) throw new Error("Account validation unavailable");
      return account.data && account.data.is_persona === false ? user.id : null;
    },
    async list(userId, source) {
      const { data, error } = await query(source).eq("user_id", userId).order("created_at", { ascending: false }).limit(100);
      if (error) throw new Error("Contribution storage unavailable");
      return data || [];
    },
    async verify(target) {
      // Catalog reads only. Publication screening is separate below.
      // No embeddings, shared-search mutation, or catalog preparation jobs.
      const work = await createSimilarityProviders(Deno.env.get).details(target.source, target.externalId, target.type);
      if (!work.source_verified) throw new Error("Unverified catalog result");
      const artwork = work.source_metadata?.poster_url;
      // Only provider-verified HTTPS artwork; no client-supplied URL is used.
      let poster_url = "";
      if (typeof artwork === "string" && artwork.length <= 2048) {
        try {
          const url = new URL(artwork);
          if (url.protocol === "https:" && !url.username && !url.password) poster_url = url.href;
        } catch { /* A verified title can use the existing artwork fallback. */ }
      }
      return { title: work.title, type: work.media_type, source: work.external_source, externalId: work.external_id, poster_url };
    },
    async save(userId, item, publish, source) {
      const { error } = await db.rpc("save_media_pairing", {
        p_user_id: userId, p_title: item.title, p_type: item.type,
        p_source: item.source, p_external_id: item.externalId,
        p_poster_url: item.poster_url || "", p_publish: publish,
        p_origin_title: source.title, p_origin_type: source.type,
        p_origin_source: source.source, p_origin_id: source.externalId,
      });
      if (error) throw new Error(error.message?.includes("pairing_limit") ? "pairing_limit"
        : error.message?.includes("pairing_self") ? "pairing_self" : "Contribution save failed");
    },
    async remove(userId, target, source) {
      const { error } = await db.from("media_pairing_suggestions").delete()
        .eq("user_id", userId).eq("source_external_source", source.source).eq("source_external_id", source.externalId)
        .eq("source_media_type", source.type).eq("suggested_external_source", target.source)
        .eq("suggested_external_id", target.externalId).eq("suggested_media_type", target.type);
      if (error) throw new Error("Contribution removal failed");
    },
    async community(source) {
      const { data, error } = await db.rpc("get_media_pairing_community", {
        p_origin_type: source.type, p_origin_source: source.source, p_origin_id: source.externalId,
      });
      if (error) throw new Error("Community suggestions unavailable");
      return data || [];
    },
    async publicationAllowed(target) {
      if (target.type !== "movie" && target.type !== "tv") return true;
      if (target.source !== "tmdb") return false;
      const decisions = await publicationGate.assess([{ type: target.type, id: target.externalId }]);
      return decisions.get(`${target.type}:${target.externalId}`) === "allow";
    },
  })(req);
});
