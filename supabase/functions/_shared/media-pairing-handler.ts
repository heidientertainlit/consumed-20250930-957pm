import { pairingTarget, type PairingIdentity, type PairingCommunityItem } from "../../../shared/media-pairing.ts";

export type PairingCatalogItem = {
  title: string;
  type: string;
  source: string;
  externalId: string;
  poster_url?: string;
};
export type PairingDependencies = {
  authenticate: (token: string) => Promise<string | null>;
  list: (userId: string, source: PairingIdentity) => Promise<unknown[]>;
  verify: (target: PairingIdentity) => Promise<PairingCatalogItem>;
  save: (userId: string, item: PairingCatalogItem, publish: boolean, source: PairingCatalogItem) => Promise<void>;
  remove: (userId: string, target: PairingIdentity, source: PairingIdentity) => Promise<void>;
  community: (source: PairingIdentity) => Promise<PairingCommunityItem[]>;
  publicationAllowed: (target: PairingIdentity) => Promise<boolean>;
};
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { headers, status });

export function createPairingHandler(deps: PairingDependencies) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { headers });
    if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
    try {
      const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
      if (!token) return json({ error: "Sign in to suggest a title." }, 401);
      const userId = await deps.authenticate(token);
      if (!userId) return json({ error: "Sign in to suggest a title." }, 401);
      if (Number(req.headers.get("content-length")) > 4096)
        return json({ error: "Suggestion request is too large." }, 413);
      // Bound streamed bodies too; do not trust Content-Length.
      const reader = req.body?.getReader();
      if (!reader) return json({ error: "Invalid suggestion request." }, 400);
      const chunks: Uint8Array[] = [];
      let length = 0;
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        length += part.value.length;
        if (length > 4096) {
          await reader.cancel();
          return json({ error: "Suggestion request is too large." }, 413);
        }
        chunks.push(part.value);
      }
      const bytes = new Uint8Array(length);
      let offset = 0;
      for (const part of chunks) { bytes.set(part, offset); offset += part.length; }
      let body: any;
      try { body = JSON.parse(new TextDecoder().decode(bytes)); }
      catch { return json({ error: "Invalid suggestion request." }, 400); }
      let source: PairingIdentity;
      try { source = pairingTarget(body?.source); }
      catch { return json({ error: "Choose a supported catalog media page." }, 400); }
      if (!["list", "submit", "publish", "remove", "community"].includes(body.action))
        return json({ error: "Invalid suggestion action." }, 400);
      if (body.action === "community") return json({ community: await deps.community(source) });
      if (body.action !== "list") {
        let target: PairingIdentity;
        try { target = pairingTarget(body.target); }
        catch (e) { return json({ error: (e as Error).message }, 400); }
        if (target.source === source.source && target.type === source.type && target.externalId === source.externalId)
          return json({ error: "Choose a different title, not this title itself." }, 400);
        if (body.action === "remove") await deps.remove(userId, target, source);
        else {
          // Existing submissions are idempotent and do not need provider work.
          const existing = await deps.list(userId, source);
          const duplicate = existing.some((row: any) =>
            row.suggested_external_source === target.source &&
            row.suggested_external_id === target.externalId &&
            row.suggested_media_type === target.type &&
            (body.action !== "publish" || row.is_public === true));
          if (!duplicate) {
            if (body.action === "publish" && (!await deps.publicationAllowed(target) || !await deps.publicationAllowed(source)))
              return json({ error: "That title isn't available to share right now. Please try another title or retry later." }, 422);
            let item: PairingCatalogItem, sourceItem: PairingCatalogItem;
            try { [item, sourceItem] = await Promise.all([deps.verify(target), deps.verify(source)]); }
            catch { return json({ error: "We couldn't verify that catalog title. Please try again or choose another result." }, 422); }
            if (!item.title.trim() || item.title.length > 500 || item.source !== target.source ||
              item.externalId !== target.externalId || item.type !== target.type ||
              !sourceItem.title.trim() || sourceItem.title.length > 500 || sourceItem.source !== source.source ||
              sourceItem.externalId !== source.externalId || sourceItem.type !== source.type)
              return json({ error: "The catalog returned a different title identity. Please choose another result." }, 422);
            await deps.save(userId, item, body.action === "publish", sourceItem);
          }
        }
      }
      const suggestions = await deps.list(userId, source);
      return json(body.action === "list" || body.action === "submit"
        ? { suggestions } : { suggestions, community: await deps.community(source) });
    } catch (e) {
      const message = (e as Error).message;
      if (message?.includes("pairing_limit"))
        return json({ error: "You've reached the suggestion limit. Please try later." }, 429);
      if (message === "pairing_self")
        return json({ error: "Choose a different title, not another listing of this title." }, 400);
      // No raw DB/provider/session details in client errors.
      return json({ error: "Suggestions are unavailable right now. Your submission hasn't been confirmed. Please retry." }, 503);
    }
  };
}
