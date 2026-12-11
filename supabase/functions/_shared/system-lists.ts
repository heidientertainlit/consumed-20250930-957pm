import { SYSTEM_LIST_TITLES, isSystemListTitle, systemListTitle } from "../../../shared/system-lists.ts";
import { checkBlockingRelationship } from "./block-relationships.ts";
import { isProfileId } from "./public-profile-access.ts";
export { SYSTEM_LIST_TITLES, isSystemListTitle, systemListTitle };

/** Check both directions before using a service client for a member's library. */
export async function canReadFriendLists(db: any, viewerId: string, ownerId: string) {
  if (!isProfileId(viewerId) || !isProfileId(ownerId) || viewerId === ownerId) return false;
  const [friendship, blocked] = await Promise.all([
    db.from("friendships").select("id").eq("status", "accepted")
      .or(`and(user_id.eq.${viewerId},friend_id.eq.${ownerId}),and(user_id.eq.${ownerId},friend_id.eq.${viewerId})`)
      .limit(1),
    checkBlockingRelationship(db, viewerId, ownerId),
  ]);
  return !blocked && !friendship.error && Array.isArray(friendship.data) && friendship.data.length > 0;
}

/** Missing or conflicting privacy fields must not disclose a friend's list. */
export function isVisibleToFriend(list: { is_private?: boolean | null; visibility?: string | null }) {
  return list.is_private === false && (list.visibility === "public" || list.visibility === "friends");
}

function isMissingSystemListsRpcError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code || "");
  const message = String(error.message || "");
  return code === "PGRST202" || /Could not find the function public\.ensure_standard_system_lists/i.test(message);
}

/**
 * Fallback when the production database does not yet have public.ensure_standard_system_lists.
 * Uses the caller's own scoped db client so owner RLS still applies.
 */
async function restoreSystemListsDirect(db: any, userId: string) {
  const fetchDefaultLists = async () => {
    const { data, error } = await db
      .from("lists")
      .select("id, user_id, title, is_default, is_private, visibility")
      .eq("user_id", userId)
      .eq("is_default", true);
    if (error) {
      throw new Error(`System lists could not be restored: ${error.message || error.code || "Unknown database error"}`);
    }
    return Array.isArray(data) ? data : [];
  };

  let lists = await fetchDefaultLists();
  const hasTitle = (title: string) => lists.some((list: any) => list.user_id === userId && list.title === title && list.is_default === true);
  let mutated = false;

  for (const title of SYSTEM_LIST_TITLES) {
    if (hasTitle(title)) continue;
    if (title === "Want To") {
      const legacyQueue = lists.find((list: any) => list.user_id === userId && list.title === "Queue" && list.is_default === true);
      if (legacyQueue) {
        const { error: renameError } = await db
          .from("lists")
          .update({ title: "Want To" })
          .eq("id", legacyQueue.id)
          .eq("user_id", userId);
        if (renameError) {
          throw new Error(`System lists could not be restored: ${renameError.message || renameError.code || "Failed to rename Queue list"}`);
        }
        mutated = true;
        continue;
      }
    }

    const { error: insertError } = await db
      .from("lists")
      .insert({ user_id: userId, title, is_default: true, is_private: false });
    if (insertError && insertError.code !== "23505") {
      throw new Error(`System lists could not be restored: ${insertError.message || insertError.code || "Failed to create standard list"}`);
    }
    mutated = true;
  }

  if (mutated) {
    lists = await fetchDefaultLists();
  }
  return lists.filter((list: any) => isSystemListTitle(list.title));
}

/** Restoration is an owner-authorized, serialized transaction in the EXISTING lists store. */
export async function restoreSystemLists(db: {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: any }>;
  from?: (table: string) => any;
}, userId: string) {
  let { data, error } = await db.rpc("ensure_standard_system_lists", { p_user_id: userId });
  if (error && isMissingSystemListsRpcError(error) && typeof db.from === "function") {
    data = await restoreSystemListsDirect(db, userId);
    error = null;
  }
  if (error) throw new Error(`System lists could not be restored: ${error.message || error.code || "Unknown database error"}`);
  if (!Array.isArray(data) || SYSTEM_LIST_TITLES.some(title =>
    data.filter(list => list.user_id === userId && list.title === title && list.is_default === true).length !== 1)) {
    throw new Error("System lists could not be restored: incomplete or duplicate standard lists");
  }
  return data;
}

/** Import parsers have a historical "want-to" shelf token, not a database title. */
export function importSystemListId(
  lists: Array<{ id: string; user_id: string; title: string; is_default: boolean }>,
  userId: string,
  shelf: string,
) {
  const title = systemListTitle(shelf === "want-to" ? "want_to" : shelf);
  const matches = lists.filter(list => list.user_id === userId &&
    list.is_default === true && list.title === title);
  if (!title || matches.length !== 1) {
    throw new Error(`Import standard destination unavailable: ${shelf}`);
  }
  return matches[0].id;
}
