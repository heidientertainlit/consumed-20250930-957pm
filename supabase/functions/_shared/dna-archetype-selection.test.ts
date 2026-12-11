import assert from "node:assert/strict";
import test from "node:test";
import { DNA_ARCHETYPES } from "./dna-taxonomy.ts";
import {
  ARCHETYPE_DISPLAY_VARIANTS,
  scoreArchetypesFromEvidence,
  resolveArchetypeAndLabel,
  getUnlockedEarnedVariants,
} from "./dna-archetype-selection.ts";

test("all 18 core families have 5 unique curated display variants (90 total: 3 defaults + 2 earned each)", () => {
  assert.equal(DNA_ARCHETYPES.length, 18);
  const allLabels = new Set<string>();
  for (const arch of DNA_ARCHETYPES) {
    const variants = ARCHETYPE_DISPLAY_VARIANTS[arch.key];
    assert.ok(variants, `Missing variants for ${arch.key}`);
    assert.equal(variants.length, 5, `${arch.key} should have 5 variants`);
    assert.equal(variants.filter((v) => v.tier === "default").length, 3);
    assert.equal(variants.filter((v) => v.tier === "earned").length, 2);
    for (const v of variants) {
      assert.ok(!allLabels.has(v.label), `Duplicate display label: ${v.label}`);
      allLabels.add(v.label);
    }
  }
  assert.equal(allLabels.size, 90);
});

test("open paragraph 'I love horror and creepy 80s slashers' scores dark_season_devotee #1 and unlocks Midnight Horror Devotee", () => {
  const loveNote = "I love horror and creepy 80s slashers";
  const scores = scoreArchetypesFromEvidence({
    signals: [],
    surveyText: "Q: Genres\nA: Horror, Thriller",
    loveNote,
  });
  const top = Object.entries(scores).sort(([, a], [, b]) => b - a)[0][0];
  assert.equal(top, "dark_season_devotee");

  const unlocked = getUnlockedEarnedVariants("dark_season_devotee", loveNote);
  assert.ok(unlocked.some((v) => v.label === "The Midnight Horror Devotee"));

  const resolved = resolveArchetypeAndLabel({
    userId: "user-horror-1",
    scores,
    aiCoreArchetype: "dark_season_devotee",
    aiDisplayLabel: "The Midnight Horror Devotee",
    evidenceText: loveNote,
  });
  assert.equal(resolved.coreArchetype, "dark_season_devotee");
  assert.equal(resolved.displayLabel, "The Midnight Horror Devotee");
});

test("unearned specific display names are blocked when the user did not mention or log that lane", () => {
  const scores = scoreArchetypesFromEvidence({
    signals: [],
    surveyText: "Q: Formats\nA: Movies, TV Shows",
    loveNote: "I like good stories with interesting characters.",
  });
  const resolved = resolveArchetypeAndLabel({
    userId: "user-general-1",
    scores,
    aiCoreArchetype: "dark_season_devotee",
    aiDisplayLabel: "The Midnight Horror Devotee", // AI tried an unearned specific!
    evidenceText: "I like good stories with interesting characters.",
  });
  assert.notEqual(resolved.displayLabel, "The Midnight Horror Devotee");
  const validDefaults = ARCHETYPE_DISPLAY_VARIANTS.dark_season_devotee
    .filter((v) => v.tier === "default")
    .map((v) => v.label);
  assert.ok(validDefaults.includes(resolved.displayLabel));
});

test("friends with identical minimal day-1 answers get spread across distinct defaults while each user stays stable", () => {
  const scores = scoreArchetypesFromEvidence({
    signals: [],
    surveyText: "Q: Genres\nA: Drama, Comedy",
    loveNote: "",
  });
  const labels = new Set<string>();
  const friendIds = ["friend-1", "friend-2", "friend-3", "friend-4", "friend-5", "friend-6", "friend-7", "friend-8"];
  for (const uid of friendIds) {
    const first = resolveArchetypeAndLabel({
      userId: uid,
      scores,
      aiCoreArchetype: "emotional_binger",
      aiDisplayLabel: "The Emotional Binger",
      evidenceText: "Drama, Comedy",
    });
    const second = resolveArchetypeAndLabel({
      userId: uid,
      scores,
      aiCoreArchetype: "emotional_binger",
      aiDisplayLabel: "The Emotional Binger",
      evidenceText: "Drama, Comedy",
    });
    assert.equal(first.displayLabel, second.displayLabel, "Same user must get stable label");
    labels.add(first.displayLabel);
  }
  assert.ok(labels.size >= 2, `Expected friends to spread across defaults, got only: ${Array.from(labels).join(", ")}`);
});

test("routine refresh stays sticky when scores are close, preventing random jumping", () => {
  const scores = scoreArchetypesFromEvidence({
    signals: [],
    surveyText: "Q: Genres\nA: Drama, Romance",
    loveNote: "",
  });
  const kept = resolveArchetypeAndLabel({
    userId: "user-sticky-1",
    scores,
    aiCoreArchetype: "mood_matcher",
    aiDisplayLabel: "The Vibe-First Picker",
    evidenceText: "Drama, Romance",
    previousArchetype: "emotional_binger",
    previousLabel: "The Late-Night Devotee",
    isRoutineRefresh: true,
    explicitAdjustment: false,
  });
  assert.equal(kept.keptPrevious, true);
  assert.equal(kept.coreArchetype, "emotional_binger");
  assert.equal(kept.displayLabel, "The Late-Night Devotee");
});

test("'Not quite you?' explicit adjustment steers away from rejected label and respects feedback", () => {
  const feedback = "Way more into reality TV chaos and Bravo than serious drama";
  const scores = scoreArchetypesFromEvidence({
    signals: [],
    surveyText: "Q: Genres\nA: Drama",
    loveNote: "",
    feedback,
  });
  const top = Object.entries(scores).sort(([, a], [, b]) => b - a)[0][0];
  assert.equal(top, "chaos_watcher");

  const adjusted = resolveArchetypeAndLabel({
    userId: "user-adjust-1",
    scores,
    aiCoreArchetype: "chaos_watcher",
    aiDisplayLabel: "The Reality Chaos Connoisseur",
    evidenceText: feedback,
    previousArchetype: "emotional_binger",
    previousLabel: "The Emotional Binger",
    explicitAdjustment: true,
    rejectedLabel: "The Emotional Binger",
  });
  assert.equal(adjusted.coreArchetype, "chaos_watcher");
  assert.equal(adjusted.displayLabel, "The Reality Chaos Connoisseur");
  assert.notEqual(adjusted.displayLabel, "The Emotional Binger");
});

test("20 diverse day-1 personas spread cleanly across families and display names (dry run)", () => {
  const personas = [
    { id: "p01", note: "I love horror and creepy 80s slashers" },
    { id: "p02", note: "Give me Bravo, Real Housewives, and Love Island chaos" },
    { id: "p03", note: "Obsessed with fantasy worldbuilding, dragons, and Tolkein lore" },
    { id: "p04", note: "I rewatch Gilmore Girls and The Office every fall for comfort" },
    { id: "p05", note: "True crime documentaries and cold case mysteries all day" },
    { id: "p06", note: "A24 movies, Oscar contenders, and sharp literary writing" },
    { id: "p07", note: "Slow-burn historical dramas and quiet character studies" },
    { id: "p08", note: "Indie arthouse films and obscure cult classics nobody knows" },
    { id: "p09", note: "I love debating hot takes in my group chat and book club" },
    { id: "p10", note: "I'm picky and DNF fast if the pilot doesn't hook me" },
    { id: "p11", note: "I go down documentary and podcast rabbit holes in total phases" },
    { id: "p12", note: "I love curating five-star lists and cinematography" },
    { id: "p13", note: "If I start a trilogy I have to finish every book and season" },
    { id: "p14", note: "Opening weekend at the movie theater, always tracking pop culture" },
    { id: "p15", note: "90s throwbacks, Pixar, and childhood nostalgia favorites" },
    { id: "p16", note: "Cozy rom-coms and Hallmark Christmas movies" },
    { id: "p17", note: "Heartbreaking dramas and tearjerkers that make me cry" },
    { id: "p18", note: "Albums, playlists, and vinyl soundtracks for whatever mood I'm in" },
    { id: "p19", note: "Sci-fi space operas and cyberpunk, I mostly stick to my lane" },
    { id: "p20", note: "Psychological thrillers and dark noir suspense" },
  ];

  const families = new Set<string>();
  const labels = new Set<string>();
  const summary: string[] = [];

  for (const p of personas) {
    const scores = scoreArchetypesFromEvidence({ signals: [], surveyText: "", loveNote: p.note });
    const topFamily = Object.entries(scores).sort(([, a], [, b]) => b - a)[0][0];
    const res = resolveArchetypeAndLabel({
      userId: p.id,
      scores,
      aiCoreArchetype: topFamily,
      aiDisplayLabel: null,
      evidenceText: p.note,
    });
    families.add(res.coreArchetype);
    labels.add(res.displayLabel);
    summary.push(`${p.id}: [${res.coreArchetype}] ${res.displayLabel}`);
  }

  console.log("Dry-run 20-persona results:\n" + summary.join("\n"));
  assert.ok(families.size >= 14, `Expected >=14 families represented, got ${families.size}`);
  assert.ok(labels.size >= 16, `Expected >=16 unique labels, got ${labels.size}`);
});

test("picking Action/Comedy/Horror + Stranger Things (TMDB 'Sci-Fi & Fantasy') NEVER unlocks The Fantasy Worldbuilder", () => {
  const userAnswersOnly = "TV Shows, Movies\nAction, Comedy, Horror\nStranger Things, The Last of Us, The Office, Severance";
  const unlocked = getUnlockedEarnedVariants("lore_diver", `${userAnswersOnly}\nSci-Fi & Fantasy`);
  assert.ok(
    !unlocked.some((v) => v.label === "The Fantasy Worldbuilder"),
    `Should not unlock Fantasy Worldbuilder without explicit Fantasy answer, got: ${unlocked.map((v) => v.label).join(", ")}`,
  );

  const scores = scoreArchetypesFromEvidence({
    signals: [{ signal_type: "genre", signal_value: "Sci-Fi & Fantasy", strength: 1 }],
    surveyText: userAnswersOnly,
    loveNote: "",
  });
  const resolved = resolveArchetypeAndLabel({
    userId: "user-stranger-things",
    scores,
    aiCoreArchetype: "lore_diver",
    aiDisplayLabel: "The Fantasy Worldbuilder",
    evidenceText: userAnswersOnly,
  });
  assert.notEqual(resolved.displayLabel, "The Fantasy Worldbuilder");
});
