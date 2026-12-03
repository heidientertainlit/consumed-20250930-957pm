import { supabase } from "@/lib/supabase";
import type { PairingAction, PairingSubmission } from "../../../shared/media-pairing";
export { isPairingPilot, pairingTarget, PAIRING_PILOT } from "../../../shared/media-pairing";
export type { PairingIdentity, PairingSubmission } from "../../../shared/media-pairing";

export async function requestPairingSuggestions(body: PairingAction): Promise<PairingSubmission[]> {
  const { data, error } = await supabase.functions.invoke("media-pairing-suggestions", { body });
  if (error || !data || !Array.isArray(data.suggestions)) {
    let message = "Suggestions couldn't connect. Nothing has been confirmed saved. Please try again.";
    // Function errors may include a safe, user-facing response. Never show raw
    // database errors or treat an unavailable endpoint as a successful save.
    if (error?.context instanceof Response) {
      const payload = await error.context.clone().json().catch(() => null);
      if (typeof payload?.error === "string") message = payload.error;
    }
    throw new Error(message);
  }
  return data.suggestions as PairingSubmission[];
}
