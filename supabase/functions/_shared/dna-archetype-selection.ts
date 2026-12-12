// ============================================================
// Consumed Entertainment DNA — 54 Genre-Free Display Variants,
// Signal+Survey Scoring, and Stability / Tie-Breaking Logic
// ============================================================
// Keeps the 18 core_archetype keys untouched for friend matching,
// Tribes, and DNA Compare while giving each family 3 safe, witty,
// genre-free personality titles (54 total) so users never get
// pigeonholed into a single genre.
// ============================================================

import { DNA_ARCHETYPES, getArchetype } from "./dna-taxonomy.ts";

export interface ArchetypeDisplayVariant {
  key: string;
  label: string;
}

export const ARCHETYPE_DISPLAY_VARIANTS: Record<string, ArchetypeDisplayVariant[]> = {
  theory_crafter: [
    { key: "theory_crafter_base", label: "The Theory Crafter" },
    { key: "clue_collector", label: "The Clue Collector" },
    { key: "plot_twist_detective", label: "The Plot-Twist Detective" },
  ],
  comfort_rewatcher: [
    { key: "comfort_rewatcher_base", label: "The Comfort Rewatcher" },
    { key: "familiar_favorite", label: "The Familiar Favorite" },
    { key: "cozy_classicist", label: "The Cozy Classicist" },
  ],
  prestige_detective: [
    { key: "prestige_detective_base", label: "The Prestige Detective" },
    { key: "sharp_writing_seeker", label: "The Sharp-Writing Seeker" },
    { key: "subtext_reader", label: "The Subtext Reader" },
  ],
  emotional_binger: [
    { key: "emotional_binger_base", label: "The Emotional Binger" },
    { key: "late_night_devotee", label: "The Late-Night Devotee" },
    { key: "heart_first_viewer", label: "The Heart-First Viewer" },
  ],
  first_episode_judge: [
    { key: "first_episode_judge_base", label: "The First Episode Judge" },
    { key: "instant_decider", label: "The Instant Decider" },
    { key: "high_standards_sampler", label: "The High-Standards Sampler" },
  ],
  hidden_gem_hunter: [
    { key: "hidden_gem_hunter_base", label: "The Hidden Gem Hunter" },
    { key: "deep_cut_finder", label: "The Deep-Cut Finder" },
    { key: "off_radar_explorer", label: "The Off-Radar Explorer" },
  ],
  dark_season_devotee: [
    { key: "dark_season_devotee_base", label: "The Dark Season Devotee" },
    { key: "midnight_mood_seeker", label: "The Midnight Mood Seeker" },
    { key: "heavy_story_fan", label: "The Heavy-Story Fan" },
  ],
  story_sharer: [
    { key: "story_sharer_base", label: "The Story Sharer" },
    { key: "group_chat_narrator", label: "The Group-Chat Narrator" },
    { key: "watch_party_starter", label: "The Watch-Party Starter" },
  ],
  slow_burn_devotee: [
    { key: "slow_burn_devotee_base", label: "The Slow Burn Devotee" },
    { key: "patient_immersionist", label: "The Patient Immersionist" },
    { key: "atmosphere_seeker", label: "The Atmosphere Seeker" },
  ],
  genre_loyalist: [
    { key: "genre_loyalist_base", label: "The Genre Loyalist" },
    { key: "home_lane_expert", label: "The Home-Lane Expert" },
    { key: "devoted_specialist", label: "The Devoted Specialist" },
  ],
  era_hopper: [
    { key: "era_hopper_base", label: "The Era Hopper" },
    { key: "phase_chaser", label: "The Phase Chaser" },
    { key: "all_in_explorer", label: "The All-In Explorer" },
  ],
  taste_signaler: [
    { key: "taste_signaler_base", label: "The Taste Signaler" },
    { key: "selective_curator", label: "The Selective Curator" },
    { key: "five_star_gatekeeper", label: "The Five-Star Gatekeeper" },
  ],
  chaos_watcher: [
    { key: "chaos_watcher_base", label: "The Chaos Watcher" },
    { key: "high_drama_devotee", label: "The High-Drama Devotee" },
    { key: "messy_plot_enthusiast", label: "The Messy-Plot Enthusiast" },
  ],
  lore_diver: [
    { key: "lore_diver_base", label: "The Lore Diver" },
    { key: "universe_builder", label: "The Universe Builder" },
    { key: "deep_canon_fan", label: "The Deep-Canon Fan" },
  ],
  completionist: [
    { key: "completionist_base", label: "The Completionist" },
    { key: "loop_closer", label: "The Loop Closer" },
    { key: "full_arc_finisher", label: "The Full-Arc Finisher" },
  ],
  mood_matcher: [
    { key: "mood_matcher_base", label: "The Mood Matcher" },
    { key: "vibe_first_picker", label: "The Vibe-First Picker" },
    { key: "moment_curator", label: "The Moment Curator" },
  ],
  culture_tracker: [
    { key: "culture_tracker_base", label: "The Culture Tracker" },
    { key: "zeitgeist_watcher", label: "The Zeitgeist Watcher" },
    { key: "in_the_room_fan", label: "The In-The-Room Fan" },
  ],
  nostalgia_keeper: [
    { key: "nostalgia_keeper_base", label: "The Nostalgia Keeper" },
    { key: "throwback_loyalist", label: "The Throwback Loyalist" },
    { key: "time_capsule_fan", label: "The Time-Capsule Fan" },
  ],
};

export function getDisplayVariants(archetypeKey: string): ArchetypeDisplayVariant[] {
  return ARCHETYPE_DISPLAY_VARIANTS[archetypeKey] || [
    {
      key: `${archetypeKey}_base`,
      label: getArchetype(archetypeKey)?.displayName || "Entertainment DNA",
    },
  ];
}

/** Deterministic non-negative hash so tie-breaking is stable per userId but spreads across friends. */
export function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Rebalanced archetype scoring combining behavioral signals AND onboarding survey/open-paragraph text.
 * Designed so all 18 core families can win naturally on day 1 instead of clustering into 3 buckets.
 */
export function scoreArchetypesFromEvidence({
  signals,
  surveyText = "",
  loveNote = "",
  feedback = "",
}: {
  signals: any[];
  surveyText?: string;
  loveNote?: string;
  feedback?: string;
}): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const a of DNA_ARCHETYPES) scores[a.key] = 0;

  const byType = (type: string) => (signals || []).filter((s) => s.signal_type === type);
  const genreSignals = byType("genre");
  const mediaTypeSignals = byType("media_type");
  const showSignals = byType("show");
  const engagementSignals = byType("engagement");

  const eng = (val: string) =>
    engagementSignals.find((s) => s.signal_value === val)?.source_count || 0;

  const triviaCorrect = eng("trivia_correct");
  const triviaAttempts = eng("trivia_attempts");
  const pollVotes = eng("poll_votes");
  const ratingsGiven = eng("ratings_given");
  const itemsTracked = eng("items_tracked");
  const triviaAccuracy = triviaAttempts > 0 ? triviaCorrect / triviaAttempts : 0;

  const ratedHigh = (signals || []).reduce((sum, s) => sum + ((s.sources as any)?.rated_high || 0), 0);

  const sortedGenres = [...genreSignals].sort((a, b) => b.strength - a.strength);
  const topGenres = sortedGenres.slice(0, 8).map((s) => String(s.signal_value || "").toLowerCase());

  const genreVariety = genreSignals.length;
  const showVariety = showSignals.length;
  const mediaVariety = mediaTypeSignals.length;

  const totalGenreStrength = genreSignals.reduce((s, g) => s + (g.strength || 0), 0);
  const topGenreConcentration =
    totalGenreStrength > 0 && sortedGenres.length > 0
      ? sortedGenres[0].strength / totalGenreStrength
      : 0;

  const hasGenre = (...names: string[]) => names.some((n) => topGenres.includes(n));

  // Behavioral scoring
  if (triviaAccuracy > 0.7) scores.theory_crafter += 2.5;
  else if (triviaAccuracy > 0.5) scores.theory_crafter += 1;
  if (triviaCorrect > 20) scores.theory_crafter += 1.5;
  if (hasGenre("mystery", "thriller", "crime")) scores.theory_crafter += 1.5;

  if (hasGenre("comedy", "romance", "family")) scores.comfort_rewatcher += 1.5;
  if (genreVariety > 0 && genreVariety < 4 && itemsTracked > 10) scores.comfort_rewatcher += 2;
  if (ratedHigh > 10 && topGenreConcentration > 0.5) scores.comfort_rewatcher += 1.5;

  if (hasGenre("drama", "documentary")) scores.prestige_detective += 1.5;
  if (ratedHigh > 15) scores.prestige_detective += 1.5;
  if (triviaAccuracy > 0.6) scores.prestige_detective += 1;

  if (hasGenre("drama", "romance", "biography")) scores.emotional_binger += 1.5;
  if (itemsTracked > 20 && ratingsGiven > 10) scores.emotional_binger += 1.5;

  if (ratingsGiven > 10 && ratedHigh / Math.max(ratingsGiven, 1) < 0.35) scores.first_episode_judge += 3;
  if (ratingsGiven > itemsTracked * 0.8 && itemsTracked > 5) scores.first_episode_judge += 1;

  if (genreVariety >= 6) scores.hidden_gem_hunter += 2;
  if (showVariety >= 10) scores.hidden_gem_hunter += 2;

  if (hasGenre("horror", "thriller", "crime", "mystery")) scores.dark_season_devotee += 2.5;

  if (pollVotes > 20) scores.story_sharer += 2;
  if (ratingsGiven > 20) scores.story_sharer += 1;
  if (triviaAttempts > 30) scores.story_sharer += 1;

  if (hasGenre("drama", "history", "documentary", "biography")) scores.slow_burn_devotee += 1.5;
  if (itemsTracked > 10 && ratingsGiven / Math.max(itemsTracked, 1) > 0.7) scores.slow_burn_devotee += 2;

  if (topGenreConcentration > 0.6 && itemsTracked > 8) scores.genre_loyalist += 3.5;
  else if (topGenreConcentration > 0.45 && itemsTracked > 4) scores.genre_loyalist += 2;

  if (genreVariety >= 8) scores.era_hopper += 3;
  else if (genreVariety >= 6) scores.era_hopper += 1.5;
  if (showVariety >= 15) scores.era_hopper += 2;

  if (ratedHigh > 10 && ratedHigh / Math.max(ratingsGiven, 1) > 0.6) scores.taste_signaler += 2.5;
  if (ratingsGiven > 15) scores.taste_signaler += 1;

  if (hasGenre("reality", "competition", "talk show", "game show")) scores.chaos_watcher += 4;
  if (pollVotes > 15) scores.chaos_watcher += 1;

  if (hasGenre("science fiction", "fantasy", "adventure")) scores.lore_diver += 2.5;
  if (showVariety > 5 && hasGenre("science fiction", "fantasy")) scores.lore_diver += 2;

  if (itemsTracked > 20) scores.completionist += 2;
  if (itemsTracked > 40) scores.completionist += 2;
  if (itemsTracked > 5 && ratingsGiven / Math.max(itemsTracked, 1) > 0.8) scores.completionist += 2;

  if (mediaVariety >= 3) scores.mood_matcher += 1.5;
  if (genreVariety >= 5 && mediaVariety >= 3) scores.mood_matcher += 1.5;

  if (pollVotes > 25) scores.culture_tracker += 2;
  if (ratingsGiven > 25) scores.culture_tracker += 1;
  if (mediaVariety >= 4) scores.culture_tracker += 1;

  if (hasGenre("animation", "classic", "vintage", "family")) scores.nostalgia_keeper += 3;
  if (itemsTracked > 10 && ratedHigh > 5 && hasGenre("animation", "classic", "family")) scores.nostalgia_keeper += 1;

  // Explicit survey / open-paragraph / "Not quite you?" feedback boosts
  const combinedSurvey = `${surveyText}\n${loveNote}\n${feedback}`;
  const strongNote = `${loveNote}\n${feedback}`;

  const boostIf = (key: string, pattern: RegExp, surveyPts: number, ownWordsPts: number) => {
    if (pattern.test(strongNote)) scores[key] += ownWordsPts;
    else if (pattern.test(combinedSurvey)) scores[key] += surveyPts;
  };

  boostIf("dark_season_devotee", /\b(horror|slasher|scary|creepy|spooky|noir|psychological thriller|dark|macabre|gothic)\b/i, 2.5, 4.5);
  boostIf("chaos_watcher", /\b(reality|bravo|housewives|bachelor|love island|love is blind|traitors|survivor|messy|guilty pleasure|chaos|soapy?)\b/i, 2.5, 4.5);
  boostIf("lore_diver", /\b(fantasy|romantasy|sci[\s-]?fi|science fiction|world[\s-]?build|lore|canon|anime|star wars|marvel|tolkien|dragon|gaming)\b/i, 2.5, 4.0);
  boostIf("nostalgia_keeper", /\b(nostalg|throwback|childhood|grew up|80s|90s|2000s|y2k|retro|vintage|classic|disney|pixar|ghibli)\b/i, 2.5, 4.0);
  boostIf("theory_crafter", /\b(true[\s-]?crime|theory|theories|plot[\s-]?twist|twist|mystery|whodunit|clue|predict|puzzle|detective)\b/i, 2.0, 3.5);
  boostIf("comfort_rewatcher", /\b(rewatch|comfort|cozy|sitcom|rom[\s-]?com|feel[\s-]?good|familiar|gilmore girls|the office|friends)\b/i, 2.0, 3.5);
  boostIf("prestige_detective", /\b(prestige|a24|oscar|awards?|literary|smart writing|subtext|morally gray|morally complicated|cinema)\b/i, 2.0, 3.5);
  boostIf("slow_burn_devotee", /\b(slow[\s-]?burn|atmosphere|character[\s-]?study|memoir|historical|patience|layered|quiet)\b/i, 2.0, 3.5);
  boostIf("hidden_gem_hunter", /\b(indie|hidden gem|under[\s-]?the[\s-]?radar|obscure|cult classic|underrated|arthouse|deep[\s-]?cut)\b/i, 2.0, 3.5);
  boostIf("story_sharer", /\b(talk about|group chat|book club|recommend|debate|hot take|discuss|watch party)\b/i, 2.0, 3.5);
  boostIf("first_episode_judge", /\b(picky|dnf|quit fast|first episode|pilot|hook me|tough critic|short attention)\b/i, 2.0, 3.5);
  boostIf("era_hopper", /\b(phase|obsess|hyperfixat|rabbit hole|documentar|podcast|non[\s-]?fiction|all over the place)\b/i, 2.0, 3.5);
  boostIf("taste_signaler", /\b(curat|tastemaker|selective|critic|cinematography|five stars|standards)\b/i, 2.0, 3.5);
  boostIf("completionist", /\b(finish everything|trilog|every season|complete|catalog|filmography|discography)\b/i, 2.0, 3.5);
  boostIf("culture_tracker", /\b(pop culture|trending|new release|opening weekend|zeitgeist|everyone is talking|current)\b/i, 2.0, 3.5);
  boostIf("emotional_binger", /\b(cry|cried|tear[\s-]?jerker|heartbreak|devastat|feel something|emotional|binge|cliffhanger)\b/i, 1.5, 3.0);
  boostIf("mood_matcher", /\b(mood|vibe|escape|escapism|unwind|music|album|soundtrack|whatever fits)\b/i, 1.5, 3.0);
  boostIf("genre_loyalist", /\b(mostly only|stick to|loyal to|die[\s-]?hard|obsessed with one genre)\b/i, 2.0, 3.5);

  return scores;
}

/**
 * Resolve the final core_archetype + genre-free display label with:
 * 1. Routine-refresh stickiness (prevents random jumping on background updates)
 * 2. Strict whitelist of the 54 genre-free personality titles (3 per family)
 * 3. Deterministic userId-based spreading across the 3 variants so friends get variety while staying stable
 * 4. Explicit rejection avoidance when the user taps "Not quite you?"
 */
export function resolveArchetypeAndLabel({
  userId,
  scores,
  aiCoreArchetype,
  aiDisplayLabel,
  previousArchetype,
  previousLabel,
  isRoutineRefresh = false,
  explicitAdjustment = false,
  rejectedLabel = null,
}: {
  userId: string;
  scores: Record<string, number>;
  aiCoreArchetype?: string | null;
  aiDisplayLabel?: string | null;
  evidenceText?: string;
  previousArchetype?: string | null;
  previousLabel?: string | null;
  isRoutineRefresh?: boolean;
  explicitAdjustment?: boolean;
  rejectedLabel?: string | null;
}): { coreArchetype: string; displayLabel: string; keptPrevious: boolean } {
  const validKeys = new Set(DNA_ARCHETYPES.map((a) => a.key));
  const sorted = Object.entries(scores).sort(([, a], [, b]) => b - a);
  const topScoredKey = sorted[0]?.[0] || "mood_matcher";
  const topScore = sorted[0]?.[1] ?? 0;

  let chosenCore =
    aiCoreArchetype && validKeys.has(aiCoreArchetype) ? aiCoreArchetype : topScoredKey;

  // 1. Stability ("stickiness"): on routine background refreshes (not explicit adjustments),
  // keep the user's previous core archetype & display label unless the new winner clearly
  // outperforms the old one by at least 2.5 points.
  if (
    isRoutineRefresh &&
    !explicitAdjustment &&
    previousArchetype &&
    validKeys.has(previousArchetype) &&
    previousLabel
  ) {
    const prevScore = scores[previousArchetype] ?? 0;
    const chosenScore = scores[chosenCore] ?? 0;
    if (chosenCore === previousArchetype || chosenScore - prevScore < 2.5) {
      return {
        coreArchetype: previousArchetype,
        displayLabel: previousLabel,
        keptPrevious: true,
      };
    }
  }

  if (!explicitAdjustment && topScore === 0 && !aiCoreArchetype) {
    const idx = stableHash(`${userId}:core`) % DNA_ARCHETYPES.length;
    chosenCore = DNA_ARCHETYPES[idx].key;
  }

  const normalizedRejected = (rejectedLabel || "").trim().toLowerCase();
  const variants = getDisplayVariants(chosenCore);
  const isNotRejected = (label: string) =>
    !normalizedRejected || label.trim().toLowerCase() !== normalizedRejected;

  const nonRejected = variants.filter((v) => isNotRejected(v.label));
  const pool = nonRejected.length > 0 ? nonRejected : variants;

  const aiLabelNorm = (aiDisplayLabel || "").trim().toLowerCase();
  const matchedVariant = pool.find((v) => v.label.toLowerCase() === aiLabelNorm);
  const baseFamilyName = (getArchetype(chosenCore)?.displayName || "").toLowerCase();

  // Honor an explicit non-base variant pick from the AI
  if (matchedVariant && matchedVariant.label.toLowerCase() !== baseFamilyName) {
    return { coreArchetype: chosenCore, displayLabel: matchedVariant.label, keptPrevious: false };
  }

  // Spread deterministically across the 3 genre-free personality variants using userId
  const salt = explicitAdjustment ? `${userId}:adj:${normalizedRejected}` : `${userId}:def:${chosenCore}`;
  const chosen = pool[stableHash(salt) % pool.length];
  return {
    coreArchetype: chosenCore,
    displayLabel: chosen?.label || getArchetype(chosenCore)?.displayName || "Entertainment DNA",
    keptPrevious: false,
  };
}

/** Format all 18 families + their 3 genre-free display titles for the GPT prompt. */
export function formatArchetypeVariantsForPrompt(): string {
  return DNA_ARCHETYPES.map((a) => {
    const labels = getDisplayVariants(a.key).map((v) => `"${v.label}"`).join(", ");
    return `- ${a.displayName} [key: ${a.key}]: ${a.oneLiner}\n  Display titles: ${labels}`;
  }).join("\n");
}
