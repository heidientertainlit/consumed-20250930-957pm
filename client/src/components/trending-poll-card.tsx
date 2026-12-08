import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { incrementActivityCount } from "@/components/dna-survey-nudge";
import { trackEvent } from "@/lib/posthog";

export interface TrendingPollOption {
  label: string;
  image_url?: string | null;
}

interface TrendingPoll {
  id: string;
  title: string;
  options: TrendingPollOption[];
  pointsReward: number;
  hasImages: boolean;
}

function normalizeOptions(raw: unknown): TrendingPollOption[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry): TrendingPollOption | null => {
      if (typeof entry === "string" && entry.trim()) {
        return { label: entry.trim() };
      }
      if (entry && typeof entry === "object") {
        const obj = entry as Record<string, unknown>;
        const label = String(obj.label ?? obj.text ?? obj.title ?? obj.name ?? "").trim();
        const imageUrl = typeof obj.image_url === "string"
          ? obj.image_url.trim()
          : typeof obj.imageUrl === "string"
            ? obj.imageUrl.trim()
            : typeof obj.image === "string"
              ? obj.image.trim()
              : "";
        if (!label) return null;
        return { label, image_url: imageUrl || null };
      }
      return null;
    })
    .filter((opt): opt is TrendingPollOption => Boolean(opt));
}

interface TrendingPollCardProps {
  mode?: "featured" | "trending";
}

export function TrendingPollCard({ mode = "trending" }: TrendingPollCardProps) {
  const isFeatured = mode === "featured";
  const { user, session } = useAuth();
  const [, setLocation] = useLocation();
  const [activeIdx, setActiveIdx] = useState(0);
  const [votedMap, setVotedMap] = useState<
    Record<string, { vote: string; stats: Record<string, number>; total: number }>
  >({});

  const { data: polls = [], isLoading } = useQuery<TrendingPoll[]>({
    queryKey: ["trending-page-polls", mode],
    staleTime: 60_000,
    queryFn: async () => {
      const now = new Date().toISOString();

      if (isFeatured) {
        const { data: featured } = await supabase
          .from("prediction_pools")
          .select("id, title, options, points_reward, created_at, participants")
          .eq("type", "vote")
          .eq("status", "open")
          .eq("play_context", "trending_featured")
          .or(`publish_at.is.null,publish_at.lte.${now}`)
          .order("created_at", { ascending: false })
          .limit(3);

        return (featured || [])
          .map((pool: any) => {
            const options = normalizeOptions(pool.options);
            const hasImages = options.length >= 2 && options.every((opt) => Boolean(opt.image_url));
            return {
              id: String(pool.id),
              title: String(pool.title || ""),
              options,
              pointsReward: Number(pool.points_reward) || 2,
              hasImages,
            };
          })
          .filter((p) => p.title && p.options.length >= 2);
      }

      // 1. Curated trending polls first (play_context = 'trending' or category = 'trending')
      const { data: curated } = await supabase
        .from("prediction_pools")
        .select("id, title, options, points_reward, created_at, participants, play_context")
        .eq("type", "vote")
        .eq("status", "open")
        .or("play_context.eq.trending,category.eq.trending")
        .or(`publish_at.is.null,publish_at.lte.${now}`)
        .order("created_at", { ascending: false })
        .limit(8);

      let rows = (curated || []).filter((r: any) => r.play_context !== "trending_featured");

      // 2. Fallback to most-active open non-media/non-room polls so section is never empty
      if (rows.length === 0) {
        const { data: fallback } = await supabase
          .from("prediction_pools")
          .select("id, title, options, points_reward, created_at, participants, play_context")
          .eq("type", "vote")
          .eq("status", "open")
          .is("media_external_id", null)
          .is("partner_tag", null)
          .or(`publish_at.is.null,publish_at.lte.${now}`)
          .order("participants", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false })
          .limit(8);
        rows = (fallback || [])
          .filter((r: any) => r.play_context !== "trending_featured")
          .slice(0, 5);
      }

      return rows
        .map((pool: any) => {
          const options = normalizeOptions(pool.options);
          const hasImages = options.length >= 2 && options.every((opt) => Boolean(opt.image_url));
          return {
            id: String(pool.id),
            title: String(pool.title || ""),
            options,
            pointsReward: Number(pool.points_reward) || 2,
            hasImages,
          };
        })
        .filter((p) => p.title && p.options.length >= 2);
    },
  });

  // Load existing user votes & percentages for displayed polls
  useEffect(() => {
    let cancelled = false;
    if (!user?.id || polls.length === 0) return;

    (async () => {
      const poolIds = polls.map((p) => p.id);
      const { data: myVotes } = await supabase
        .from("user_predictions")
        .select("pool_id, prediction")
        .eq("user_id", user.id)
        .in("pool_id", poolIds);

      if (cancelled || !myVotes || myVotes.length === 0) return;

      const votedIds = Array.from(new Set(myVotes.map((v) => v.pool_id)));
      const { data: allVotes } = await supabase
        .from("user_predictions")
        .select("pool_id, prediction")
        .in("pool_id", votedIds);

      if (cancelled) return;

      const byPool: Record<string, string[]> = {};
      for (const row of allVotes || []) {
        if (!byPool[row.pool_id]) byPool[row.pool_id] = [];
        byPool[row.pool_id].push(row.prediction);
      }

      const next: Record<string, { vote: string; stats: Record<string, number>; total: number }> = {};
      for (const mine of myVotes) {
        const poll = polls.find((p) => p.id === mine.pool_id);
        if (!poll) continue;
        const votes = byPool[mine.pool_id] || [];
        const total = votes.length || 1;
        const stats: Record<string, number> = {};
        for (const opt of poll.options) {
          stats[opt.label] = Math.round((votes.filter((v) => v === opt.label).length / total) * 100);
        }
        next[mine.pool_id] = { vote: mine.prediction, stats, total: votes.length };
      }

      setVotedMap((prev) => ({ ...prev, ...next }));
    })();

    return () => {
      cancelled = true;
    };
  }, [polls, user?.id]);

  const voteMutation = useMutation({
    mutationFn: async ({ poll, optionLabel }: { poll: TrendingPoll; optionLabel: string }) => {
      if (!user?.id) throw new Error("Not signed in");

      const { data: existing } = await supabase
        .from("user_predictions")
        .select("id")
        .eq("user_id", user.id)
        .eq("pool_id", poll.id)
        .maybeSingle();

      if (!existing) {
        const { error } = await supabase.from("user_predictions").insert({
          user_id: user.id,
          pool_id: poll.id,
          prediction: optionLabel,
          points_earned: poll.pointsReward,
        });
        if (error) throw error;
      }

      const { data: allVotes } = await supabase
        .from("user_predictions")
        .select("prediction")
        .eq("pool_id", poll.id);

      const total = allVotes?.length || 1;
      const stats: Record<string, number> = {};
      for (const opt of poll.options) {
        stats[opt.label] = Math.round(
          ((allVotes || []).filter((v) => v.prediction === opt.label).length / total) * 100
        );
      }
      return { pollId: poll.id, vote: optionLabel, stats, total: allVotes?.length || 1, points: poll.pointsReward };
    },
    onSuccess: (res) => {
      setVotedMap((prev) => ({
        ...prev,
        [res.pollId]: { vote: res.vote, stats: res.stats, total: res.total },
      }));
      incrementActivityCount();
      trackEvent("poll_voted", { poll_id: res.pollId, points_earned: res.points, surface: "trending" });
    },
  });

  if (isLoading || polls.length === 0) return null;

  const safeIdx = Math.min(activeIdx, polls.length - 1);
  const poll = polls[safeIdx];
  const voted = votedMap[poll.id];
  const isSubmitting = voteMutation.isPending && voteMutation.variables?.poll.id === poll.id;

  const handleOptionClick = (optionLabel: string) => {
    if (voted || isSubmitting) return;
    if (!session?.access_token || !user?.id) {
      setLocation("/login");
      return;
    }
    voteMutation.mutate({ poll, optionLabel });
  };

  const sectionLabel = isFeatured ? "Featured Poll" : "Trending Polls";

  return (
    <section
      className={
        isFeatured
          ? "relative mb-5 overflow-hidden rounded-[24px] border border-white/10 bg-[linear-gradient(135deg,#0d0d16_0%,#171429_55%,#2b1d4a_100%)] px-5 py-5 text-white shadow-[0_8px_24px_rgba(18,12,38,0.18)] sm:px-7 sm:py-6"
          : "relative mb-5 overflow-hidden rounded-[24px] border border-[#efe8f5] bg-white px-5 py-5 shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-7 sm:py-6"
      }
      aria-label={sectionLabel}
      data-testid={isFeatured ? "featured-trending-poll-card" : "trending-poll-card"}
    >
      {!isFeatured && (
        <svg
          aria-hidden="true"
          viewBox="0 0 220 180"
          fill="none"
          className="pointer-events-none absolute -right-4 -top-3 h-44 w-56 select-none text-[#7040dc]/[0.09] sm:h-52 sm:w-64"
        >
          <path
            d="M18 156L84 92L122 124L194 40M194 40H136M194 40V98"
            stroke="currentColor"
            strokeWidth="22"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <p className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${isFeatured ? "text-purple-300" : "text-[#7040dc]"}`}>
          {sectionLabel}
        </p>
        {polls.length > 1 && (
          <div className="flex items-center gap-1.5">
            <span className={`text-[11px] font-medium tabular-nums ${isFeatured ? "text-white/60" : "text-[#7b679d]"}`}>
              {safeIdx + 1}/{polls.length}
            </span>
            <button
              type="button"
              aria-label="Previous poll"
              disabled={safeIdx === 0}
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
              className={`flex h-6 w-6 items-center justify-center rounded-full transition disabled:opacity-35 ${
                isFeatured
                  ? "bg-white/10 text-white hover:bg-white/20"
                  : "bg-[#f4f1f8] text-[#5b3b96] hover:bg-[#eae3f3]"
              }`}
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              aria-label="Next poll"
              disabled={safeIdx === polls.length - 1}
              onClick={() => setActiveIdx((i) => Math.min(polls.length - 1, i + 1))}
              className={`flex h-6 w-6 items-center justify-center rounded-full transition disabled:opacity-35 ${
                isFeatured
                  ? "bg-white/10 text-white hover:bg-white/20"
                  : "bg-[#f4f1f8] text-[#5b3b96] hover:bg-[#eae3f3]"
              }`}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>

      <h2
        className={`relative z-10 mt-1.5 text-[20px] font-semibold leading-[1.2] tracking-[-0.02em] sm:text-[23px] ${
          isFeatured ? "text-white" : "text-[#1f1633]"
        }`}
        style={{ fontFamily: "Poppins, sans-serif" }}
      >
        {poll.title}
      </h2>

      {poll.hasImages ? (
        <div className={`relative z-10 mt-4 grid ${poll.options.length === 3 ? "grid-cols-3 gap-2.5 sm:gap-3" : "grid-cols-2 gap-3"}`}>
          {poll.options.slice(0, 3).map((opt) => {
            const isPicked = voted?.vote === opt.label;
            const pct = voted?.stats?.[opt.label] ?? 0;
            const isThreeUp = poll.options.length === 3;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => handleOptionClick(opt.label)}
                disabled={Boolean(voted) || isSubmitting}
                data-testid={`trending-poll-option-${opt.label}`}
                className="group flex flex-col gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a855f7] rounded-2xl disabled:cursor-default"
              >
                <div
                  className={`relative ${isThreeUp ? "aspect-[3/3.8]" : "aspect-[4/3.6]"} w-full overflow-hidden rounded-2xl ${isFeatured ? "bg-white/10 ring-1 ring-white/15" : "bg-[#e6dcf3]"} transition-transform duration-150 ${
                    !voted ? "group-hover:scale-[1.015] group-active:scale-[0.985]" : ""
                  } ${isPicked ? `ring-2 ring-[#a855f7] ring-offset-2 ${isFeatured ? "ring-offset-[#171429]" : "ring-offset-white"}` : ""}`}
                >
                  <img
                    src={opt.image_url || ""}
                    alt={opt.label}
                    className="h-full w-full object-cover object-top"
                    loading="lazy"
                  />
                  {voted && (
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/40 to-transparent px-2.5 pb-2 pt-5">
                      <span className={`${isThreeUp ? "text-base" : "text-lg"} font-bold text-white tabular-nums`}>{pct}%</span>
                    </div>
                  )}
                </div>

                <div
                  className={`relative flex min-h-10 w-full items-center justify-center gap-1 overflow-hidden rounded-full px-2.5 py-2 text-center font-semibold transition-all duration-150 ${
                    isThreeUp ? "text-[11px] leading-tight sm:text-[13px]" : "text-[13px] sm:text-[14px]"
                  } ${
                    isPicked
                      ? "bg-[linear-gradient(135deg,#7c3aed_0%,#4f46e5_55%,#2563eb_100%)] text-white shadow-[0_6px_18px_rgba(124,58,237,0.45)]"
                      : isFeatured
                        ? "border border-white/20 bg-white/[0.11] text-white backdrop-blur-md shadow-[0_4px_12px_rgba(0,0,0,0.22)] group-hover:border-purple-300/60 group-hover:bg-[linear-gradient(135deg,#7c3aed_0%,#4f46e5_55%,#2563eb_100%)]"
                        : "bg-white text-[#1f1633] shadow-[0_1px_2px_rgba(31,22,51,0.06)] group-hover:bg-[#faf8fd]"
                  }`}
                >
                  {isPicked && <Check size={13} strokeWidth={2.6} className="shrink-0" />}
                  <span className="line-clamp-2">{opt.label}</span>
                </div>
              </button>
            );
          })}
        </div>
      ) : !voted ? (
        <div className="relative z-10 mt-4 space-y-2.5">
          {poll.options.slice(0, 4).map((opt, idx) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => handleOptionClick(opt.label)}
              disabled={isSubmitting}
              data-testid={`trending-poll-option-${opt.label}`}
              className="flex w-full items-center gap-3 rounded-2xl border border-gray-200 bg-white px-3.5 py-3.5 text-left text-[15px] font-medium leading-tight text-gray-800 shadow-sm transition-all hover:bg-gray-50 disabled:opacity-60"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[12px] font-bold text-blue-600">
                {String.fromCharCode(65 + idx)}
              </span>
              <span className="flex-1">{opt.label}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-gray-300" />
            </button>
          ))}
        </div>
      ) : (
        <div className="relative z-10 mt-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            {poll.options.slice(0, 4).map((opt) => {
              const isUserVote = voted.vote === opt.label;
              const pct = voted.stats?.[opt.label] ?? 0;
              return (
                <div
                  key={opt.label}
                  data-testid={`trending-poll-result-${opt.label}`}
                  className={`relative flex min-h-[72px] flex-col items-center justify-center rounded-2xl border px-3 py-2 text-center leading-tight ${
                    isUserVote
                      ? "border-blue-500 bg-gradient-to-br from-slate-800 to-blue-900"
                      : "border-gray-200/80 bg-gray-50"
                  }`}
                >
                  {isUserVote && (
                    <Check className="absolute right-1.5 top-1.5 h-3 w-3 text-white" />
                  )}
                  <span className={`text-[12px] ${isUserVote ? "font-medium text-white" : "text-gray-700"}`}>
                    {opt.label}
                  </span>
                  <span className={`mt-1 text-[11px] font-bold tabular-nums ${isUserVote ? "text-white" : "text-gray-400"}`}>
                    {pct}%
                  </span>
                </div>
              );
            })}
          </div>
          {safeIdx < polls.length - 1 && (
            <button
              type="button"
              onClick={() => setActiveIdx((i) => Math.min(polls.length - 1, i + 1))}
              className="mt-1 w-full rounded-full bg-gradient-to-r from-blue-600 to-blue-700 py-3 text-sm font-semibold text-white transition hover:brightness-105 active:scale-[0.99]"
              data-testid="trending-poll-next-question"
            >
              Next question
            </button>
          )}
        </div>
      )}

      {isFeatured ? (
        <p className="relative z-10 mt-3.5 text-[12px] font-medium text-purple-300">
          {voted
            ? `Voted · +${poll.pointsReward} pts${voted.total > 1 ? ` · ${voted.total} votes` : ""}`
            : `Cast your vote · +${poll.pointsReward} pts`}
        </p>
      ) : (
        <div className="relative z-10 mt-4 flex items-center justify-between">
          {!voted && safeIdx < polls.length - 1 ? (
            <button
              type="button"
              onClick={() => setActiveIdx((i) => Math.min(polls.length - 1, i + 1))}
              className="ml-1 text-xs font-medium text-blue-500 transition-colors hover:text-blue-600"
            >
              Skip &gt;
            </button>
          ) : (
            <div />
          )}
          <div className="inline-flex items-center rounded-full bg-green-50 px-2.5 py-0.5 text-[11px] font-bold text-green-600">
            +{poll.pointsReward} pts
          </div>
        </div>
      )}
    </section>
  );
}
