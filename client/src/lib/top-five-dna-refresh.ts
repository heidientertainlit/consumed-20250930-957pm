import type { TopFiveRow } from "./profile-top-five";

type Invoke = (name: string, options: { body: Record<string, unknown> }) =>
  PromiseLike<{ data: any; error: any }>;

// Coalesce edits made during a refresh into one subsequent run. Never run
// profile generation concurrently or return a result superseded by a new edit.
export function createTopFiveDnaRefreshQueue<T>(refresh: () => Promise<T>) {
  let pending: Promise<T> | null = null;
  let requested = 0;
  return () => {
    requested++;
    if (pending) return pending;
    pending = (async () => {
      while (true) {
        const version = requested;
        try {
          const result = await refresh();
          if (version === requested) return result;
        } catch (error) {
          if (version === requested) throw error;
        }
      }
    })().finally(() => { pending = null; });
    return pending;
  };
}

// Reordering the same favorites should not trigger another AI generation.
export function topFiveDnaSignature(rows: TopFiveRow[]) {
  return JSON.stringify(rows.flatMap(row => row.picks.map(pick => [
    row.media_type, pick.external_source, pick.external_id, pick.title, pick.creator || "",
  ])).map(value => JSON.stringify(value)).sort());
}

export async function refreshTopFiveDna(invoke: Invoke, hasDnaProfile: boolean) {
  const extracted = await invoke("extract-dna-signals", { body: {} });
  if (extracted.error) throw new Error("Your picks are saved, but your DNA couldn't update. Please retry.");
  if (!extracted.data?.success || extracted.data?.top_five_supported !== true) {
    throw new Error("Your picks are saved. Top 5 DNA updates aren't available yet.");
  }
  if (!hasDnaProfile) return { state: "signals_updated" as const };
  const generated = await invoke("generate-dna-profile-v2", { body: { refresh_existing_only: true } });
  if (generated.error || generated.data?.top_five_supported !== true) {
    throw new Error("Your picks are saved, but your DNA profile couldn't refresh. Please retry.");
  }
  if (generated.data?.skipped) return { state: "signals_updated" as const };
  if (!generated.data?.id) throw new Error("Your picks are saved, but the DNA update wasn't confirmed. Please retry.");
  return { state: "profile_updated" as const, profile: generated.data };
}
