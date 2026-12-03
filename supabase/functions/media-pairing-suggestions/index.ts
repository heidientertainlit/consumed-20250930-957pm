import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createPairingHandler } from "../_shared/media-pairing-handler.ts";
import { createSimilarityProviders } from "../_shared/media-similarity-providers.ts";

// Gateway verification is disabled in config; every request authenticates here.
// This endpoint only writes its own private contribution table, never catalog,
// tracking, rating, Top 5, DNA, or automatic recommendation data.
Deno.serve(async (req: Request) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } });
  const query = () => db.from("media_pairing_suggestions").select(
    "id,suggested_title,suggested_media_type,suggested_external_source,suggested_external_id",
  ).eq("source_media_type", "tv").eq("source_external_source", "tmdb").eq("source_external_id", "244447");
  return createPairingHandler({
    async authenticate(token) {
      const { data: { user }, error } = await db.auth.getUser(token);
      if (error || !user) return null;
      const account = await db.from("users").select("id,is_persona").eq("id", user.id).maybeSingle();
      if (account.error) throw new Error("Account validation unavailable");
      return account.data && account.data.is_persona === false ? user.id : null;
    },
    async list(userId) {
      const { data, error } = await query().eq("user_id", userId).order("created_at", { ascending: false }).limit(100);
      if (error) throw new Error("Contribution storage unavailable");
      return data || [];
    },
    async verify(target) {
      // Provider reads only: no models, embeddings, shared search, canonical
      // writes, or catalog preparation jobs are triggered.
      const work = await createSimilarityProviders(Deno.env.get).details(target.source, target.externalId, target.type);
      if (!work.source_verified) throw new Error("Unverified catalog result");
      return { title: work.title, type: work.media_type, source: work.external_source, externalId: work.external_id };
    },
    async save(userId, item) {
      const { error } = await db.rpc("submit_media_pairing_pilot", {
        p_user_id: userId, p_title: item.title, p_type: item.type,
        p_source: item.source, p_external_id: item.externalId,
      });
      if (error) throw new Error(error.message?.includes("pairing_limit") ? "pairing_limit"
        : error.message?.includes("pairing_self") ? "pairing_self" : "Contribution save failed");
    },
    async remove(userId, target) {
      const { error } = await db.from("media_pairing_suggestions").delete()
        .eq("user_id", userId).eq("source_external_source", "tmdb").eq("source_external_id", "244447")
        .eq("source_media_type", "tv").eq("suggested_external_source", target.source)
        .eq("suggested_external_id", target.externalId).eq("suggested_media_type", target.type);
      if (error) throw new Error("Contribution removal failed");
    },
  })(req);
});
