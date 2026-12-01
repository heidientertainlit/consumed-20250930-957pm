import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { validateTopFive, type TopFivePick, type TopFiveRow, type TopFiveType } from "@/lib/profile-top-five";
import { createTopFiveDnaRefreshQueue, refreshTopFiveDna, topFiveDnaSignature } from "@/lib/top-five-dna-refresh";

function topFiveError(error: { code?: string; message?: string }) {
  if (["42P01", "42883", "PGRST202", "PGRST205"].includes(error.code || "")) {
    return new Error("Top 5 needs its database setup before picks can be loaded or saved.");
  }
  if (error.code === "40001") return new Error("Your picks changed in another window. They've been reloaded; please try again.");
  return new Error(error.message || "Couldn't save your Top 5. Please try again.");
}

export function useProfileTopFives(userId: string, enabled: boolean, options: {
  hasDnaProfile?: boolean;
  onDnaUpdated?: (profile: Record<string, unknown>) => void;
} = {}) {
  const queryClient = useQueryClient();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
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
  const latestOptions = useRef(options);
  latestOptions.current = options;
  const queuedRefresh = useRef<(() => ReturnType<typeof refreshTopFiveDna>) | null>(null);
  if (!queuedRefresh.current) queuedRefresh.current = createTopFiveDnaRefreshQueue(() => refreshTopFiveDna(
      (name, args) => supabase.functions.invoke(name, args),
      Boolean(latestOptions.current.hasDnaProfile),
    ));
  const dnaRefresh = useMutation({
    mutationFn: () => queuedRefresh.current!(),
    retry: false,
    onSuccess: result => {
      if (!mounted.current) return;
      if (result.state === "profile_updated" && result.profile.user_id === userId) {
        options.onDnaUpdated?.(result.profile);
      }
      void queryClient.invalidateQueries({ queryKey: ["dna-profile"] });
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
      const current = queryClient.getQueryData<TopFiveRow[]>(key) || [];
      const next = [
        ...current.filter(item => item.media_type !== row.media_type),
        row,
      ];
      queryClient.setQueryData<TopFiveRow[]>(key, next);
      if (mounted.current && topFiveDnaSignature(current) !== topFiveDnaSignature(next)) {
        dnaRefresh.mutate();
      }
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  return { query, save, dnaRefresh };
}
