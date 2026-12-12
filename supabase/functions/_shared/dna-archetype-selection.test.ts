import assert from "node:assert/strict";
import test from "node:test";
import { DNA_ARCHETYPES } from "./dna-taxonomy.ts";
import {
  ARCHETYPE_DISPLAY_VARIANTS,
  scoreArchetypesFromEvidence,
  resolveArchetypeAndLabel,
} from "./dna-archetype-selection.ts";

test("all 18 core families have 3 unique genre-free personality variants (54 total)", () => {
  assert.equal(DNA_ARCHETYPES.length, 18);
  const allLabels = new Set<string>();
  for (const arch of DNA_ARCHETYPES) {
    const variants = ARCHETYPE_DISPLAY_VARIANTS[arch.key];
    assert.ok(variants, `Missing variants for ${arch.key}`);
    assert.equal(variants.length, 3, `${arch.key} should have 3 genre-free variants`);
    for (const v of variants) {
      assert.ok(!allLabels.has(v.label), `Duplicate display label: ${v.label}`);
      allLabels.add(v.label);
    }
  }
  assert.equal(allLabels.size, 54);
});

test("genre-specific titles like 'The Fantasy Worldbuilder' or 'The Sitcom Regular' are never returned", () => {
  const scores = scoreArchetypesFromEvidence({
    signals: [{ signal_type: "genre", signal_value: "Sci-Fi & Fantasy", strength: 1 }],
    surveyText: "TV Shows, Movies\nAction, Comedy, Horror\nStranger Things, The Last of Us, The Office, Severance",
    loveNote: "",
  });

  const loreResolved = resolveArchetypeAndLabel({
    userId: "user-ryan",
    scores,
    aiCoreArchetype: "lore_diver",
    aiDisplayLabel: "The Fantasy Worldbuilder",
  });
  assert.notEqual(loreResolved.displayLabel, "The Fantasy Worldbuilder");
  assert.ok(ARCHETYPE_DISPLAY_VARIANTS.lore_diver.some((v) => v.label === loreResolved.displayLabel));

  const comfortResolved = resolveArchetypeAndLabel({
    userId: "user-ryan",
    scores,
    aiCoreArchetype: "comfort_rewatcher",
    aiDisplayLabel: "The Sitcom Regular",
  });
  assert.notEqual(comfortResolved.displayLabel, "The Sitcom Regular");
  assert.ok(ARCHETYPE_DISPLAY_VARIANTS.comfort_rewatcher.some((v) => v.label === comfortResolved.displayLabel));
});

test("friends with identical minimal day-1 answers get spread across distinct genre-free titles while each user stays stable", () => {
  const scores = scoreArchetypesFromEvidence({
    signals: [],
    surveyText: "Drama, Comedy",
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
    });
    const second = resolveArchetypeAndLabel({
      userId: uid,
      scores,
      aiCoreArchetype: "emotional_binger",
      aiDisplayLabel: "The Emotional Binger",
    });
    assert.equal(first.displayLabel, second.displayLabel, "Same user must get stable label");
    labels.add(first.displayLabel);
  }
  assert.ok(labels.size >= 2, `Expected friends to spread across variants, got only: ${Array.from(labels).join(", ")}`);
});

test("routine refresh stays sticky when scores are close, preventing random jumping", () => {
  const scores = scoreArchetypesFromEvidence({
    signals: [],
    surveyText: "Drama, Romance",
    loveNote: "",
  });
  const kept = resolveArchetypeAndLabel({
    userId: "user-sticky-1",
    scores,
    aiCoreArchetype: "mood_matcher",
    aiDisplayLabel: "The Vibe-First Picker",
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
  const feedback = "Way more into messy drama and big reactions than serious slow stuff";
  const scores = scoreArchetypesFromEvidence({
    signals: [],
    surveyText: "Drama",
    loveNote: "",
    feedback,
  });
  const top = Object.entries(scores).sort(([, a], [, b]) => b - a)[0][0];
  assert.equal(top, "chaos_watcher");

  const adjusted = resolveArchetypeAndLabel({
    userId: "user-adjust-1",
    scores,
    aiCoreArchetype: "chaos_watcher",
    aiDisplayLabel: "The High-Drama Devotee",
    previousArchetype: "emotional_binger",
    previousLabel: "The Emotional Binger",
    explicitAdjustment: true,
    rejectedLabel: "The Emotional Binger",
  });
  assert.equal(adjusted.coreArchetype, "chaos_watcher");
  assert.equal(adjusted.displayLabel, "The High-Drama Devotee");
  assert.notEqual(adjusted.displayLabel, "The Emotional Binger");
});

test("20 diverse day-1 personas spread cleanly across families and 54 genre-free titles (dry run)", () => {
  const personas = [
    { id: "p01", note: "I love horror and creepy 80s slashers" },
    { id: "p02", note: "Give me Bravo, Real Housewives, and Love Island chaos" },
    { id: "p03", note: "Obsessed with fantasy worldbuilding, dragons, and Tolkien lore" },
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
    });
    families.add(res.coreArchetype);
    labels.add(res.displayLabel);
    summary.push(`${p.id}: [${res.coreArchetype}] ${res.displayLabel}`);
  }

  console.log("Dry-run 20-persona genre-free results:\n" + summary.join("\n"));
  assert.ok(families.size >= 14, `Expected >=14 families represented, got ${families.size}`);
  assert.ok(labels.size >= 15, `Expected >=15 unique labels, got ${labels.size}`);
});
