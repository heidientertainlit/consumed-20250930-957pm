import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useLocation } from "wouter";
import { Trophy, Medal, BarChart3, CornerUpRight, ChevronRight } from "lucide-react";
import { DnaShareExperience } from "@/components/dna-share-experience";
import { resolveFirstName } from "@/components/feed-identity-name";
import { DnaCompletionPrompt } from "@/components/dna-completion-prompt";

interface DnaBits {
  label: string | null;
  tagline: string | null;
  flavor_notes: string[] | null;
  favorite_genres: string[] | null;
  secondary_archetypes: string[] | null;
}

export function FeedIdentityHero() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();

  const [dna, setDna] = useState<DnaBits | null>(null);
  const [points, setPoints] = useState<number | null>(null);
  const [tracked, setTracked] = useState<number>(0);
  const [globalRank, setGlobalRank] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [firstNameResolvedForUser, setFirstNameResolvedForUser] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    const uid = user.id;
    let cancelled = false;

    (async () => {
      const [dnaRes, trackedRes, profileRes] = await Promise.all([
        supabase
          .from("dna_profiles")
          .select("label, tagline, flavor_notes, favorite_genres, secondary_archetypes")
          .eq("user_id", uid)
          .single(),
        supabase
          .from("list_items")
          .select("id", { count: "exact", head: true })
          .eq("user_id", uid),
        supabase
          .from("users")
          .select("first_name")
          .eq("id", uid)
          .maybeSingle(),
      ]);

      if (cancelled) return;
      if (dnaRes.data) setDna(dnaRes.data as DnaBits);
      if (typeof trackedRes.count === "number") setTracked(trackedRes.count);
      setFirstName(resolveFirstName(profileRes.data?.first_name, user?.user_metadata));
      setFirstNameResolvedForUser(uid);
      setLoading(false);

      // All-time points & global leaderboard rank (same source as profile — best-effort)
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/calculate-user-points?user_id=${uid}`,
          { headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" } }
        );
        const data = await res.json();
        const totalPoints = data?.points?.all_time;
        const rank = data?.rank?.global;
        if (!cancelled && typeof totalPoints === "number") setPoints(totalPoints);
        if (!cancelled && typeof rank === "number") setGlobalRank(rank);
      } catch {
        /* leave points/rank as fallback */
      }
    })();

    return () => { cancelled = true; };
  }, [user?.id]);


  const isFirstTimeIdentity = !dna?.label && tracked === 0;

  // Keep the full archetype inline; longer names can still wrap by whole word.
  const headline = dna?.label
    || (isFirstTimeIdentity
      ? (firstName ? `Welcome to Consumed, ${firstName}` : "Welcome to Consumed")
      : (firstName ? `Welcome back ${firstName}` : "Welcome back"));
  const headlineWords = headline.trim().split(/\s+/);
  const headlineContent = headlineWords.map((word, index) => (
    <span key={`${word}-${index}`}>
      {index > 0 && " "}
      <span
        className="inline-block"
        style={{ maxWidth: "100%", overflowWrap: "break-word" }}
      >
        {word}
        {dna?.label && index === headlineWords.length - 1 && (
          <ChevronRight
            size={16}
            strokeWidth={2}
            className="ml-1 inline-block align-baseline text-violet-200/70"
            aria-hidden="true"
          />
        )}
      </span>
    </span>
  ));

  const purpleText: React.CSSProperties = {
    background: "linear-gradient(90deg, #a855f7 0%, #d946ef 100%)",
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
    WebkitTextFillColor: "transparent",
  };

  const stats: { Icon: typeof Trophy; color: string; value: string; label: string; href?: string; onClick?: () => void }[] = [
    { Icon: Trophy, color: "#fbbf24", value: points !== null ? points.toLocaleString() : "—", label: "Points", href: "/points" },
    { Icon: Medal, color: "#d8b4fe", value: globalRank ? `#${globalRank}` : "—", label: "Leaderboard", href: "/leaderboard" },
    { Icon: BarChart3, color: "#c4b5fd", value: tracked.toLocaleString(), label: "Tracked" },
  ];

  if (loading || firstNameResolvedForUser !== user?.id) {
    return <div className="rounded-3xl animate-pulse" style={{ height: 280, background: "rgba(255,255,255,0.05)" }} />;
  }

  return (
    <>
      <div>
        {/* ── Identity card ── */}
        <div
          className="relative overflow-hidden rounded-3xl p-6"
          style={{
            background: "linear-gradient(155deg, #302452 0%, #1c1630 100%)",
            border: "1px solid rgba(255,255,255,0.1)",
            boxShadow: "0 10px 40px rgba(124,58,237,0.12)",
          }}
        >
          {/* soft glow accents */}
          <div
            className="absolute -top-16 -right-12 w-48 h-48 rounded-full pointer-events-none"
            style={{ background: "radial-gradient(circle, rgba(168,85,247,0.16), transparent 70%)" }}
          />
          <div
            className="absolute -bottom-20 -left-10 w-44 h-44 rounded-full pointer-events-none"
            style={{ background: "radial-gradient(circle, rgba(217,70,239,0.09), transparent 70%)" }}
          />

          <div className="relative flow-root">
            <div className="mb-1 flex items-center justify-between gap-3">
              {dna?.label && (
                <p
                  className="min-w-0 text-[11px] sm:text-[12px] font-bold uppercase leading-snug"
                  style={{ color: "rgba(192,160,255,0.9)", letterSpacing: "0.08em", overflowWrap: "anywhere" }}
                  data-testid="dna-greeting"
                >
                  <span
                    data-testid="dna-greeting-gradient"
                    style={{
                      backgroundImage: "linear-gradient(90deg, #60a5fa 0%, #a78bfa 55%, #c084fc 100%)",
                      backgroundClip: "text",
                      WebkitBackgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                    }}
                  >
                    Your Entertainment DNA<sup className="text-[0.65em] leading-none">™</sup> Profile
                  </span>
                </p>
              )}
            </div>
            <h1 className={`font-bold tracking-tight leading-[1.12] text-white ${dna?.label ? "text-2xl sm:text-[28px]" : "text-[clamp(1.5rem,7vw,1.75rem)]"}`}>
              {dna?.label ? (
                <button
                  type="button"
                  onClick={() => setLocation("/profile?tab=dna")}
                  aria-label={`${headline} — View your DNA`}
                  data-testid="feed-dna-title"
                  className="block max-w-full rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300"
                >
                  {headlineContent}
                </button>
              ) : headlineContent}
            </h1>
          </div>

          {/* DNA completion nudge — finishing the integrated flow always generates a profile,
              so "no profile label yet" is the reliable "hasn't completed DNA" signal. */}
          {!dna?.label && (
            <DnaCompletionPrompt
              onClick={() => setLocation("/onboarding?resume=dna")}
              isFirstTimeIdentity={isFirstTimeIdentity}
            />
          )}

          {/* Divider */}
          <div className={`relative ${dna?.label ? "my-3" : "my-5"} h-px`} style={{ background: "rgba(255,255,255,0.08)" }} />

          {/* Stats row */}
          <div className={`relative grid items-end ${dna?.label && stats.length === 3 ? "grid-cols-4" : "grid-cols-3"}`} data-testid="feed-dna-stats">
            {stats.map((s, idx) => {
              const inner = (
                <div className="flex min-w-0 max-w-full flex-col items-center px-1 text-center">
                  <div className="flex h-6 max-w-full flex-nowrap items-center justify-center gap-1">
                    <s.Icon size={15} className="shrink-0" color={s.color} />
                    <p className="whitespace-nowrap font-serif text-[16px] sm:text-[20px] font-medium leading-none tracking-[-.04em] text-white">{s.value}</p>
                  </div>
                  <p className="mt-1.5 whitespace-nowrap text-[7px] font-bold uppercase tracking-[.06em] sm:text-[8px]" style={{ color: "rgba(255,255,255,0.68)" }}>{s.label}</p>
                </div>
              );
              const borderStyle = idx > 0 ? { borderLeft: "1px solid rgba(255,255,255,0.08)" } : {};
              return (s.href || s.onClick) ? (
                <button
                  key={s.label}
                  onClick={() => (s.onClick ? s.onClick() : setLocation(s.href!))}
                  className="flex justify-center active:scale-95 transition-transform"
                  style={borderStyle}
                >
                  {inner}
                </button>
              ) : (
                <div key={s.label} className="flex justify-center" style={borderStyle}>
                  {inner}
                </div>
              );
            })}
            {dna?.label && (
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                aria-label="Share DNA"
                className="flex min-w-0 flex-col items-center justify-end border-l border-white/[0.08] px-1 text-violet-200/80 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300"
              >
                <span className="flex h-6 items-center justify-center">
                  <CornerUpRight size={18} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="mt-1.5 whitespace-nowrap text-[7px] font-bold uppercase tracking-[.06em] sm:text-[8px]">Share DNA</span>
              </button>
            )}
          </div>
        </div>

      </div>

      {shareOpen && user?.id && (
        <DnaShareExperience userId={user.id} onClose={() => setShareOpen(false)} />
      )}
    </>
  );
}

export { IdentityFace } from "@/components/identity-face";

export { HeroCTAButtons } from "@/components/now-hero-actions";
