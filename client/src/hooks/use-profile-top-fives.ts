import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { validateTopFive, type TopFivePick, type TopFiveRow, type TopFiveType } from "@/lib/profile-top-five";

function topFiveError(error: { code?: string; message?: string }) {
  if (["42P01", "42883", "PGRST202", "PGRST205"].includes(error.code || "")) {
    return new Error("Top 5 needs its database setup before picks can be loaded or saved.");
  }
  if (error.code === "40001") return new Error("Your picks changed in another window. They've been reloaded; please try again.");
  return new Error(error.message || "Couldn't save your Top 5. Please try again.");
}

export function useProfileTopFives(userId: string, enabled: boolean) {
  const queryClient = useQueryClient();
  const key = ["profile-top-fives", userId];
  const query = useQuery({
    queryKey: key,
    enabled: enabled && !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profile_top_fives")
        .select("user_id,media_type,picks,revision")
        .eq("user_id", userId);
      if (error) throw topFiveError(error);
      return (data || []) as TopFiveRow[];
    },
  });
  const save = useMutation({
    mutationFn: async ({ category, picks, revision }: { category: TopFiveType; picks: TopFivePick[]; revision: number }) => {
      validateTopFive(picks, category);
      const { data, error } = await supabase.rpc("save_profile_top_five", {
        p_media_type: category,
        p_picks: picks,
        p_expected_revision: revision,
      });
      if (error) throw topFiveError(error);
      if (!data) throw new Error("The server didn't confirm your saved picks.");
      return data as TopFiveRow;
    },
    onSuccess: (row) => {
      queryClient.setQueryData<TopFiveRow[]>(key, current => [
        ...(current || []).filter(item => item.media_type !== row.media_type),
        row,
      ]);
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  return { query, save };
}
