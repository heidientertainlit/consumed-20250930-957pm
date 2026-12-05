import { supabase } from "@/lib/supabase";
import type { PairingAction, PairingSubmission, PairingCommunityItem, PairingSnapshot } from "../../../shared/media-pairing";
export { isPairingPilot, supportsMediaPairings, pairingTarget, PAIRING_PILOT } from "../../../shared/media-pairing";
export type { PairingIdentity, PairingSubmission, PairingCommunityItem, PairingSnapshot } from "../../../shared/media-pairing";

export async function requestPairingSuggestions(body: PairingAction): Promise<PairingSubmission[]> {
  return (await requestPairing(body, "suggestions")).suggestions;
}

export async function requestPairingCommunity(source: PairingAction["source"]): Promise<PairingCommunityItem[]> {
  return (await requestPairing({ action: "community", source }, "community")).community;
}

export async function requestPairingUpdate(body: PairingAction): Promise<PairingSnapshot> {
  return requestPairing(body, "both");
}

async function requestPairing(body: PairingAction, expected: "suggestions" | "community" | "both"): Promise<PairingSnapshot> {
  const { data, error } = await supabase.functions.invoke("media-pairing-suggestions", { body });
  if (error || !data || (expected !== "community" && !Array.isArray(data.suggestions)) ||
      (expected !== "suggestions" && !Array.isArray(data.community))) {
    let message = "Suggestions couldn't connect. Nothing has been confirmed saved. Please try again.";
    // Function errors may include a safe, user-facing response. Never show raw
    // database errors or treat an unavailable endpoint as a successful save.
    if (error?.context instanceof Response) {
      const payload = await error.context.clone().json().catch(() => null);
      if (typeof payload?.error === "string") message = payload.error;
    }
    throw new Error(message);
  }
  return { suggestions: data.suggestions || [], community: data.community || [] };
}
