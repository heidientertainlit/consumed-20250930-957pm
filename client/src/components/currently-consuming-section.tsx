import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { CurrentlyConsumingCard } from "@/components/currently-consuming-card";
import { showMediaAdded, type MediaAddedInput } from "@/lib/media-added-confirmation";

const functionsUrl = `${import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co"}/functions/v1`;

export function CurrentlyConsumingSection() {
  const { user, session } = useAuth();
  const queryClient = useQueryClient();
  const token = session?.access_token;
  const lists = useQuery({
    queryKey: ["user-lists-with-media", "currently-consuming", user?.id],
    enabled: !!user?.id && !!token,
    queryFn: async ({ signal }) => {
      const response = await fetch(`${functionsUrl}/get-user-lists-with-media?user_id=${encodeURIComponent(user!.id)}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal,
      });
      if (!response.ok) throw new Error("Couldn't load your currently consuming titles.");
      const data = await response.json();
      if (!Array.isArray(data.lists)) throw new Error("Couldn't load your currently consuming titles.");
      return (data.lists.find((list: any) => list.title === "Currently")?.items || []).slice(0, 10) as any[];
    },
  });

  const update = useMutation({
    mutationFn: async ({ endpoint, body }: { endpoint: string; body: Record<string, unknown>; moment?: MediaAddedInput }) => {
      if (!token) throw new Error("Please sign in to update your media.");
      const response = await fetch(`${functionsUrl}/${endpoint}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...body, client_event_id: crypto.randomUUID() }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Couldn't save your update. Please try again.");
      }
      return response.json();
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["user-lists-with-media"] });
      if (variables?.moment) showMediaAdded(variables.moment);
    },
  });

  if (!user || !token || lists.isPending) return null;
  if (!lists.isError && !lists.data?.length) return null;

  return (
    <section className="mb-6" aria-label="Currently Consuming" data-testid="add-currently-consuming">
      <h2 className="px-5 mb-3 text-sm font-bold text-gray-900">Currently Consuming</h2>
      {lists.isError ? (
        <div className="px-5 text-sm text-red-700" role="alert">
          Couldn't load your currently consuming titles.{" "}
          <button type="button" className="font-semibold underline" onClick={() => void lists.refetch()}>
            Try again
          </button>
        </div>
      ) : (
        <div
          className="flex gap-3 overflow-x-auto px-5 pb-1"
          style={{ scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}
          onTouchStart={(event) => event.stopPropagation()}
        >
          {lists.data?.map((item: any) => (
            <CurrentlyConsumingCard
              key={item.id}
              item={item}
              onUpdateProgress={(progress, total, mode) => update.mutate({
                endpoint: "update-item-progress",
                body: {
                  item_id: item.id,
                  progress,
                  progress_total: total,
                  progress_mode: mode,
                },
              })}
              onMoveToList={(targetList, listName, rating) => update.mutate({
                endpoint: "move-item-to-list",
                body: { item_id: item.id, target_list: targetList },
                moment: { title: item.title, listName, media: item, rating },
              })}
              isUpdating={update.isPending}
            />
          ))}
        </div>
      )}
      {update.isError && (
        <p className="px-5 mt-2 text-sm text-red-700" role="alert">{update.error.message}</p>
      )}
    </section>
  );
}
