// ============================================================
// Consumed Entertainment DNA — Two-Tier Display Variants,
// Signal+Survey Scoring, and Stability / Tie-Breaking Logic
// ============================================================
// Keeps the 18 core_archetype keys untouched for friend matching,
// Tribes, and DNA Compare while expanding display titles to 90
// curated variants (3 Safe & Witty Defaults + 2 Earned Specifics
// per core family).
// ============================================================

import { DNA_ARCHETYPES, getArchetype } from "./dna-taxonomy.ts";

export interface ArchetypeDisplayVariant {
  key: string;
  label: string;
  tier: "default" | "earned";
  /** Human-readable unlock criteria shown to the AI prompt. */
  earnedReason?: string;
  /** Case-insensitive keyword patterns that unlock this earned variant. */
  earnedPatterns?: RegExp[];
}

export const ARCHETYPE_DISPLAY_VARIANTS: Record<string, ArchetypeDisplayVariant[]> = {
  theory_crafter: [
    { key: "theory_crafter_base", label: "The Theory Crafter", tier: "default" },
    { key: "clue_collector", label: "The Clue Collector", tier: "default" },
    { key: "plot_twist_detective", label: "The Plot-Twist Detective", tier: "default" },
    {
      key: "true_crime_investigator",
      label: "The True-Crime Investigator",
      tier: "earned",
      earnedReason: "Explicit true crime, murder mystery, or investigative documentary interest",
      earnedPatterns: [/\btrue[\s-]?crime\b/i, /\bserial killer/i, /\bcold case/i, /\bmurder doc/i, /\bforensic/i, /\bcrime doc/i],
    },
    {
      key: "twist_predictor",
      label: "The Twist Predictor",
      tier: "earned",
      earnedReason: "Explicitly mentions twists, predictions, puzzles, or whodunits",
      earnedPatterns: [/\bplot[\s-]?twist/i, /\btwis?ts?\b/i, /\bwhodunit\b/i, /\bpredict(ing|ions?)?\b/i, /\bmystery\b/i],
    },
  ],

  comfort_rewatcher: [
    { key: "comfort_rewatcher_base", label: "The Comfort Rewatcher", tier: "default" },
    { key: "familiar_favorite", label: "The Familiar Favorite", tier: "default" },
    { key: "cozy_classicist", label: "The Cozy Classicist", tier: "default" },
    {
      key: "sitcom_regular",
      label: "The Sitcom Regular",
      tier: "earned",
      earnedReason: "Explicit sitcom or comfort comedy favorites",
      earnedPatterns: [/\bsitcom/i, /\bthe office\b/i, /\bfriends\b/i, /\bparks and rec/i, /\bgilmore girls\b/i, /\bseinfeld\b/i, /\bnew girl\b/i, /\bschitt/i],
    },
    {
      key: "rom_com_devotee",
      label: "The Rom-Com Devotee",
      tier: "earned",
      earnedReason: "Explicit rom-com or cozy romance interest",
      earnedPatterns: [/\brom[\s-]?com/i, /\bromantic comedy/i, /\bcozy romance\b/i, /\bchristmas romance/i, /\bhallmark\b/i],
    },
  ],

  prestige_detective: [
    { key: "prestige_detective_base", label: "The Prestige Detective", tier: "default" },
    { key: "sharp_writing_seeker", label: "The Sharp-Writing Seeker", tier: "default" },
    { key: "subtext_reader", label: "The Subtext Reader", tier: "default" },
    {
      key: "awards_season_purist",
      label: "The Awards-Season Purist",
      tier: "earned",
      earnedReason: "Explicit awards, Oscar, Emmy, A24, or prestige cinema interest",
      earnedPatterns: [/\boscar/i, /\bemmy\b/i, /\bawards?\b/i, /\ba24\b/i, /\bprestige\b/i, /\bcinema\b/i, /\bcannes\b/i, /\bfestival\b/i],
    },
    {
      key: "literary_maximalist",
      label: "The Literary Maximalist",
      tier: "earned",
      earnedReason: "Explicit literary fiction, classic novels, or book-first storytelling",
      earnedPatterns: [/\bliterary\b/i, /\bprose\b/i, /\bclassic novel/i, /\bbookworm\b/i, /\bliterature\b/i],
    },
  ],

  emotional_binger: [
    { key: "emotional_binger_base", label: "The Emotional Binger", tier: "default" },
    { key: "late_night_devotee", label: "The Late-Night Devotee", tier: "default" },
    { key: "heart_first_viewer", label: "The Heart-First Viewer", tier: "default" },
    {
      key: "tearjerker_devotee",
      label: "The Tearjerker Devotee",
      tier: "earned",
      earnedReason: "Explicitly loves crying, heartbreaking stories, or emotional romance/melodrama",
      earnedPatterns: [/\btear[\s-]?jerker/i, /\bmake me cry\b/i, /\bcried\b/i, /\bheartbreak/i, /\bdevastat/i, /\bsobbing\b/i, /\bweepy\b/i],
    },
    {
      key: "finale_chaser",
      label: "The Finale Chaser",
      tier: "earned",
      earnedReason: "Explicitly mentions binging, cliffhangers, or staying up for finales",
      earnedPatterns: [/\bcliffhanger/i, /\bfinale/i, /\bbinge/i, /\bone more episode/i, /\bstay up late\b/i],
    },
  ],

  first_episode_judge: [
    { key: "first_episode_judge_base", label: "The First Episode Judge", tier: "default" },
    { key: "instant_decider", label: "The Instant Decider", tier: "default" },
    { key: "high_standards_sampler", label: "The High-Standards Sampler", tier: "default" },
    {
      key: "tough_critic",
      label: "The Tough Critic",
      tier: "earned",
      earnedReason: "Explicitly selective, harsh grader, or mentions dropping things quickly",
      earnedPatterns: [/\bpicky\b/i, /\bharsh critic\b/i, /\bhard to please\b/i, /\bdnf\b/i, /\bquit fast\b/i, /\bdid not finish\b/i],
    },
    {
      key: "pilot_purist",
      label: "The Pilot Purist",
      tier: "earned",
      earnedReason: "Explicitly mentions TV pilots or first-episode hooks",
      earnedPatterns: [/\bpilot\b/i, /\bfirst episode\b/i, /\bhook me\b/i, /\bfirst 10 minutes\b/i],
    },
  ],

  hidden_gem_hunter: [
    { key: "hidden_gem_hunter_base", label: "The Hidden Gem Hunter", tier: "default" },
    { key: "deep_cut_finder", label: "The Deep-Cut Finder", tier: "default" },
    { key: "off_radar_explorer", label: "The Off-Radar Explorer", tier: "default" },
    {
      key: "indie_scout",
      label: "The Indie Scout",
      tier: "earned",
      earnedReason: "Explicit indie film, indie music, or underground art interest",
      earnedPatterns: [/\bindie\b/i, /\bunderground\b/i, /\barthouse\b/i, /\bsundance\b/i, /\bindependent film/i],
    },
    {
      key: "cult_classic_finder",
      label: "The Cult-Classic Finder",
      tier: "earned",
      earnedReason: "Explicit cult classics, obscure favorites, or niche discoveries",
      earnedPatterns: [/\bcult classic/i, /\bobscure\b/i, /\bweird movie/i, /\bunderrated\b/i, /\bhidden gem/i],
    },
  ],

  dark_season_devotee: [
    { key: "dark_season_devotee_base", label: "The Dark Season Devotee", tier: "default" },
    { key: "midnight_mood_seeker", label: "The Midnight Mood Seeker", tier: "default" },
    { key: "heavy_story_fan", label: "The Heavy-Story Fan", tier: "default" },
    {
      key: "midnight_horror_devotee",
      label: "The Midnight Horror Devotee",
      tier: "earned",
      earnedReason: "Explicit horror, slasher, scary movies, ghosts, or creepy stories",
      earnedPatterns: [/\bhorror\b/i, /\bslasher/i, /\bscary\b/i, /\bspooky\b/i, /\bcreepy\b/i, /\bhaunted\b/i, /\bzombie/i, /\bgothic\b/i],
    },
    {
      key: "psychological_thriller_addict",
      label: "The Psychological Thriller Addict",
      tier: "earned",
      earnedReason: "Explicit psychological thriller, noir, or dark suspense interest",
      earnedPatterns: [/\bpsychological thriller/i, /\bthriller/i, /\bnoir\b/i, /\bsuspense\b/i, /\bdark drama\b/i, /\bdystopian\b/i],
    },
  ],

  story_sharer: [
    { key: "story_sharer_base", label: "The Story Sharer", tier: "default" },
    { key: "group_chat_narrator", label: "The Group-Chat Narrator", tier: "default" },
    { key: "watch_party_starter", label: "The Watch-Party Starter", tier: "default" },
    {
      key: "hot_take_host",
      label: "The Hot-Take Host",
      tier: "earned",
      earnedReason: "Explicitly loves debating, hot takes, or unpacking episodes with others",
      earnedPatterns: [/\bhot take/i, /\bdebate/i, /\bargue\b/i, /\bdiscuss/i, /\btalk about\b/i, /\bbook club\b/i],
    },
    {
      key: "chief_recommender",
      label: "The Chief Recommender",
      tier: "earned",
      earnedReason: "Explicitly loves recommending titles to friends",
      earnedPatterns: [/\brecommend/i, /\bsend.*friends\b/i, /\bput people on\b/i, /\bgroup chat\b/i],
    },
  ],

  slow_burn_devotee: [
    { key: "slow_burn_devotee_base", label: "The Slow Burn Devotee", tier: "default" },
    { key: "patient_immersionist", label: "The Patient Immersionist", tier: "default" },
    { key: "atmosphere_seeker", label: "The Atmosphere Seeker", tier: "default" },
    {
      key: "character_study_purist",
      label: "The Character-Study Purist",
      tier: "earned",
      earnedReason: "Explicit character-study, memoir, or quiet prestige drama interest",
      earnedPatterns: [/\bcharacter[\s-]?stud/i, /\bmemoir\b/i, /\bbiograph/i, /\bslow[\s-]?burn\b/i, /\batmospher/i],
    },
    {
      key: "long_read_loyalist",
      label: "The Long-Read Loyalist",
      tier: "earned",
      earnedReason: "Explicitly loves long books, historical epics, or deep reading",
      earnedPatterns: [/\bbook\b/i, /\breading\b/i, /\bhistorical fiction\b/i, /\bepic novel/i, /\blong book/i],
    },
  ],

  genre_loyalist: [
    { key: "genre_loyalist_base", label: "The Genre Loyalist", tier: "default" },
    { key: "home_lane_expert", label: "The Home-Lane Expert", tier: "default" },
    { key: "devoted_specialist", label: "The Devoted Specialist", tier: "default" },
    {
      key: "sci_fi_purist",
      label: "The Sci-Fi Purist",
      tier: "earned",
      earnedReason: "Explicit science fiction, space opera, or speculative fiction focus",
      earnedPatterns: [/\bsci[\s-]?fi\b/i, /\bscience fiction\b/i, /\bspace opera\b/i, /\bcyberpunk\b/i, /\btime travel\b/i],
    },
    {
      key: "mystery_buff",
      label: "The Mystery Buff",
      tier: "earned",
      earnedReason: "Explicit mystery, detective, or crime fiction focus",
      earnedPatterns: [/\bmystery\b/i, /\bdetective\b/i, /\bcrime fiction\b/i, /\bcozy mystery\b/i, /\bagatha christie\b/i],
    },
  ],

  era_hopper: [
    { key: "era_hopper_base", label: "The Era Hopper", tier: "default" },
    { key: "phase_chaser", label: "The Phase Chaser", tier: "default" },
    { key: "all_in_explorer", label: "The All-In Explorer", tier: "default" },
    {
      key: "obsession_collector",
      label: "The Obsession Collector",
      tier: "earned",
      earnedReason: "Explicitly mentions going through phases, hyperfixations, or obsessions",
      earnedPatterns: [/\bobsess/i, /\bhyperfixat/i, /\bphase\b/i, /\ball in\b/i, /\bdeep dive\b/i],
    },
    {
      key: "rabbit_hole_diver",
      label: "The Rabbit-Hole Diver",
      tier: "earned",
      earnedReason: "Explicit documentary, podcast, history, or nonfiction curiosity",
      earnedPatterns: [/\bdocumentar/i, /\bpodcast/i, /\bnon[\s-]?fiction\b/i, /\brabbit hole\b/i, /\bhistory\b/i, /\bvideo essay/i],
    },
  ],

  taste_signaler: [
    { key: "taste_signaler_base", label: "The Taste Signaler", tier: "default" },
    { key: "selective_curator", label: "The Selective Curator", tier: "default" },
    { key: "five_star_gatekeeper", label: "The Five-Star Gatekeeper", tier: "default" },
    {
      key: "trusted_tastemaker",
      label: "The Trusted Tastemaker",
      tier: "earned",
      earnedReason: "Explicitly curates lists, tracks carefully, or guides friends' taste",
      earnedPatterns: [/\bcurat/i, /\btastemaker\b/i, /\bfriends ask me\b/i, /\brank(ing|s)?\b/i],
    },
    {
      key: "discerning_critic",
      label: "The Discerning Critic",
      tier: "earned",
      earnedReason: "Explicitly cares about craft, cinematography, direction, or thoughtful reviews",
      earnedPatterns: [/\bcritiqu/i, /\bcinematography\b/i, /\bdirector\b/i, /\bcraft\b/i, /\bwriting\b/i, /\bfive stars\b/i],
    },
  ],

  chaos_watcher: [
    { key: "chaos_watcher_base", label: "The Chaos Watcher", tier: "default" },
    { key: "high_drama_devotee", label: "The High-Drama Devotee", tier: "default" },
    { key: "messy_plot_enthusiast", label: "The Messy-Plot Enthusiast", tier: "default" },
    {
      key: "reality_chaos_connoisseur",
      label: "The Reality Chaos Connoisseur",
      tier: "earned",
      earnedReason: "Explicit reality TV, dating shows, Housewives, Bravo, or competition shows",
      earnedPatterns: [/\breality\b/i, /\bbravo\b/i, /\bhousewives\b/i, /\bbachelor/i, /\blove island\b/i, /\blove is blind\b/i, /\bsurvivor\b/i, /\btraitors\b/i],
    },
    {
      key: "unhinged_ensemble_fan",
      label: "The Unhinged Ensemble Fan",
      tier: "earned",
      earnedReason: "Explicitly loves messy drama, soapy plots, or chaotic ensembles",
      earnedPatterns: [/\bguilty pleasure/i, /\bmessy\b/i, /\bsoapy?\b/i, /\bchaos\b/i, /\bunhinged\b/i, /\bdrama\b/i],
    },
  ],

  lore_diver: [
    { key: "lore_diver_base", label: "The Lore Diver", tier: "default" },
    { key: "universe_builder", label: "The Universe Builder", tier: "default" },
    { key: "deep_canon_fan", label: "The Deep-Canon Fan", tier: "default" },
    {
      key: "fantasy_worldbuilder",
      label: "The Fantasy Worldbuilder",
      tier: "earned",
      earnedReason: "Explicit fantasy, romantasy, magic systems, or epic worlds",
      earnedPatterns: [/\bfantasy\b/i, /\bromantasy\b/i, /\bworld[\s-]?build/i, /\bmagic\b/i, /\bdragon/i, /\btolkien\b/i, /\blotr\b/i, /\bbrand(on)? sanderson\b/i],
    },
    {
      key: "franchise_historian",
      label: "The Franchise Historian",
      tier: "earned",
      earnedReason: "Explicit franchise, gaming, anime, Star Wars, Marvel, or lore-heavy fandom",
      earnedPatterns: [/\bstar wars\b/i, /\bmarvel\b/i, /\banime\b/i, /\bgaming\b/i, /\bvideo game/i, /\bfranchise\b/i, /\blore\b/i, /\bcanon\b/i],
    },
  ],

  completionist: [
    { key: "completionist_base", label: "The Completionist", tier: "default" },
    { key: "loop_closer", label: "The Loop Closer", tier: "default" },
    { key: "full_arc_finisher", label: "The Full-Arc Finisher", tier: "default" },
    {
      key: "series_finisher",
      label: "The Series Finisher",
      tier: "earned",
      earnedReason: "Explicitly finishes full book series, trilogies, or multi-season TV arcs",
      earnedPatterns: [/\btrilog/i, /\bseries\b/i, /\bevery season\b/i, /\bfinish everything\b/i, /\bcomplete\b/i],
    },
    {
      key: "catalog_sweeper",
      label: "The Catalog Sweeper",
      tier: "earned",
      earnedReason: "Explicitly works through an author's, director's, or artist's full catalog",
      earnedPatterns: [/\bfilmography\b/i, /\bdiscography\b/i, /\bevery book by\b/i, /\bfull catalog\b/i, /\bbacklist\b/i],
    },
  ],

  mood_matcher: [
    { key: "mood_matcher_base", label: "The Mood Matcher", tier: "default" },
    { key: "vibe_first_picker", label: "The Vibe-First Picker", tier: "default" },
    { key: "moment_curator", label: "The Moment Curator", tier: "default" },
    {
      key: "escapist_curator",
      label: "The Escapist Curator",
      tier: "earned",
      earnedReason: "Explicitly watches/reads to escape, unwind, or reset their mood",
      earnedPatterns: [/\bescap(e|ism|ist)\b/i, /\bunwind\b/i, /\bturn my brain off\b/i, /\bfeel[\s-]?good\b/i, /\bcozy\b/i],
    },
    {
      key: "soundtrack_of_life_listener",
      label: "The Soundtrack-of-Life Listener",
      tier: "earned",
      earnedReason: "Explicit music, albums, playlists, or podcast-first identity",
      earnedPatterns: [/\bmusic\b/i, /\balbums?\b/i, /\bplaylist/i, /\bsoundtrack\b/i, /\bconcert/i, /\bvinyl\b/i],
    },
  ],

  culture_tracker: [
    { key: "culture_tracker_base", label: "The Culture Tracker", tier: "default" },
    { key: "zeitgeist_watcher", label: "The Zeitgeist Watcher", tier: "default" },
    { key: "in_the_room_fan", label: "The In-The-Room Fan", tier: "default" },
    {
      key: "opening_weekend_regular",
      label: "The Opening-Weekend Regular",
      tier: "earned",
      earnedReason: "Explicitly loves new releases, theaters, or opening-weekend drops",
      earnedPatterns: [/\bopening weekend\b/i, /\bnew release/i, /\bmovie theater/i, /\bday one\b/i, /\bpremiere\b/i],
    },
    {
      key: "discourse_insider",
      label: "The Discourse Insider",
      tier: "earned",
      earnedReason: "Explicit pop culture, trending, or cultural-moment interest",
      earnedPatterns: [/\bpop culture\b/i, /\btrending\b/i, /\bzeitgeist\b/i, /\beveryone is talking\b/i, /\bviral\b/i],
    },
  ],

  nostalgia_keeper: [
    { key: "nostalgia_keeper_base", label: "The Nostalgia Keeper", tier: "default" },
    { key: "throwback_loyalist", label: "The Throwback Loyalist", tier: "default" },
    { key: "time_capsule_fan", label: "The Time-Capsule Fan", tier: "default" },
    {
      key: "nineties_2000s_classicist",
      label: "The 90s/2000s Classicist",
      tier: "earned",
      earnedReason: "Explicit 80s, 90s, 2000s, retro, or vintage favorites",
      earnedPatterns: [/\b(70s|80s|90s|2000s|y2k)\b/i, /\bretro\b/i, /\bvintage\b/i, /\bthrowback\b/i, /\bclassic\b/i],
    },
    {
      key: "childhood_fandom_keeper",
      label: "The Childhood-Fandom Keeper",
      tier: "earned",
      earnedReason: "Explicit childhood favorites, Disney, Pixar, animation, or growing-up nostalgia",
      earnedPatterns: [/\bchildhood\b/i, /\bgrew up\b/i, /\bnostalg/i, /\bdisney\b/i, /\bpixar\b/i, /\bghibli\b/i, /\banimat(ed|ion)\b/i],
    },
  ],
};

export function getDisplayVariants(archetypeKey: string): ArchetypeDisplayVariant[] {
  return ARCHETYPE_DISPLAY_VARIANTS[archetypeKey] || [
    {
      key: `${archetypeKey}_base`,
      label: getArchetype(archetypeKey)?.displayName || "Entertainment DNA",
      tier: "default",
    },
  ];
}

export function getUnlockedEarnedVariants(archetypeKey: string, explicitUserText: string): ArchetypeDisplayVariant[] {
  // Strip TMDB's bundled "Sci-Fi & Fantasy" compound tag so sci-fi shows like Stranger Things
  // never falsely unlock "The Fantasy Worldbuilder" when the user didn't pick Fantasy.
  const text = (explicitUserText || "").replace(/\bsci[\s-]?fi\s*&\s*fantasy\b/gi, "sci-fi");
  return getDisplayVariants(archetypeKey).filter(
    (v) => v.tier === "earned" && (v.earnedPatterns || []).some((pattern) => pattern.test(text)),
  );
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
 * Designed so all 18 core families can win naturally on day 1 instead of clustering 63% into 3 buckets.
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

  // Behavioral scoring (rebalanced so broad defaults don't drown out specific families)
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
  const strongNote = `${loveNote}\n${feedback}`; // higher weight for user's own words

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
 * Resolve the final core_archetype + curated display label with:
 * 1. Routine-refresh stickiness (prevents random jumping on background updates)
 * 2. Two-tier guardrails (Earned Specifics only unlock when supported by evidenceText)
 * 3. Deterministic userId-based spreading across the 3 default variants when no earned variant applies
 * 4. Explicit rejection avoidance when the user taps "Not quite you?"
 */
export function resolveArchetypeAndLabel({
  userId,
  scores,
  aiCoreArchetype,
  aiDisplayLabel,
  evidenceText,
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
  evidenceText: string;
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

  // If scores are completely flat (brand-new user with minimal signal) and AI picked one of
  // the 3 over-clustered defaults while another family tied at the same score, break ties deterministically.
  if (!explicitAdjustment && topScore === 0 && !aiCoreArchetype) {
    const idx = stableHash(`${userId}:core`) % DNA_ARCHETYPES.length;
    chosenCore = DNA_ARCHETYPES[idx].key;
  }

  const normalizedRejected = (rejectedLabel || "").trim().toLowerCase();
  const variants = getDisplayVariants(chosenCore);
  const defaultVariants = variants.filter((v) => v.tier === "default");
  const unlockedEarned = getUnlockedEarnedVariants(chosenCore, evidenceText);

  const isNotRejected = (label: string) =>
    !normalizedRejected || label.trim().toLowerCase() !== normalizedRejected;

  // 2. Check if the AI explicitly picked an unlocked Earned Specific (highest priority when earned).
  const aiLabelNorm = (aiDisplayLabel || "").trim().toLowerCase();
  const matchedEarned = unlockedEarned.find(
    (v) => v.label.toLowerCase() === aiLabelNorm && isNotRejected(v.label),
  );
  if (matchedEarned) {
    return { coreArchetype: chosenCore, displayLabel: matchedEarned.label, keptPrevious: false };
  }

  // If an Earned Specific is strongly unlocked by the user's explicit words (even if AI used the generic base name),
  // prefer the unlocked earned variant so "I love horror" actually lands on "The Midnight Horror Devotee".
  const nonRejectedEarned = unlockedEarned.filter((v) => isNotRejected(v.label));
  if (nonRejectedEarned.length > 0) {
    const pick = nonRejectedEarned[stableHash(`${userId}:earned:${chosenCore}`) % nonRejectedEarned.length];
    return { coreArchetype: chosenCore, displayLabel: pick.label, keptPrevious: false };
  }

  // 3. Otherwise choose from Safe & Witty Defaults (never an unearned specific!).
  const nonRejectedDefaults = defaultVariants.filter((v) => isNotRejected(v.label));
  const pool = nonRejectedDefaults.length > 0 ? nonRejectedDefaults : defaultVariants;

  const matchedDefault = pool.find((v) => v.label.toLowerCase() === aiLabelNorm);
  const baseFamilyName = (getArchetype(chosenCore)?.displayName || "").toLowerCase();

  // If AI picked one of the non-base default variants explicitly, honor it!
  if (matchedDefault && matchedDefault.label.toLowerCase() !== baseFamilyName) {
    return { coreArchetype: chosenCore, displayLabel: matchedDefault.label, keptPrevious: false };
  }

  // If AI picked the base family name (or an unearned/invalid name), spread deterministically
  // across the 3 Safe & Witty Defaults using userId so identical day-1 friends get distinct names
  // while staying 100% consistent for each individual user.
  const salt = explicitAdjustment ? `${userId}:adj:${normalizedRejected}` : `${userId}:def:${chosenCore}`;
  const chosenDefault = pool[stableHash(salt) % pool.length];
  return {
    coreArchetype: chosenCore,
    displayLabel: chosenDefault?.label || getArchetype(chosenCore)?.displayName || "Entertainment DNA",
    keptPrevious: false,
  };
}

/** Format all 18 families + their 5 variants for the GPT prompt. */
export function formatArchetypeVariantsForPrompt(evidenceText: string): string {
  return DNA_ARCHETYPES.map((a) => {
    const variants = getDisplayVariants(a.key);
    const defaults = variants.filter((v) => v.tier === "default").map((v) => `"${v.label}"`).join(", ");
    const unlocked = getUnlockedEarnedVariants(a.key, evidenceText);
    const earnedPart = unlocked.length > 0
      ? ` | EARNED SPECIFICS (unlocked by user's evidence): ${unlocked.map((v) => `"${v.label}"`).join(", ")}`
      : "";
    return `- ${a.displayName} [key: ${a.key}]: ${a.oneLiner}\n  Defaults: ${defaults}${earnedPart}`;
  }).join("\n");
}
