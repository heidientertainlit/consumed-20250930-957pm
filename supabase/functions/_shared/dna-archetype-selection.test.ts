import assert from "node:assert/strict";
import test from "node:test";
import { DNA_ARCHETYPES } from "./dna-taxonomy.ts";
import {
  scoreArchetypesFromEvidence,
  resolveArchetypeAndLabel,
} from "./dna-archetype-selection.ts";

const CANONICAL_18_LABELS = new Set(DNA_ARCHETYPES.map((a) => a.displayName));

test("only the original 18 canonical archetype display names are ever returned", () => {
  assert.equal(DNA_ARCHETYPES.length, 18);
  const scores = scoreArchetypesFromEvidence({
    signals: [{ signal_type: "genre", signal_value: "Sci-Fi & Fantasy", strength: 1 }],
    surveyText: "TV Shows, Movies\nAction, Comedy, Horror\nStranger Things, The Last of Us, The Office, Severance",
    loveNote: "",
  });

  const resolved = resolveArchetypeAndLabel({
    userId: "user-ryan",
    scores,
    aiCoreArchetype: "lore_diver",
    aiDisplayLabel: "The Fantasy Worldbuilder",
  });
  assert.equal(resolved.displayLabel, "The Lore Diver");
  assert.ok(CANONICAL_18_LABELS.has(resolved.displayLabel));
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
    previousArchetype: "emotional_binger",
    previousLabel: "The Emotional Binger",
    isRoutineRefresh: true,
    explicitAdjustment: false,
  });
  assert.equal(kept.keptPrevious, true);
  assert.equal(kept.coreArchetype, "emotional_binger");
  assert.equal(kept.displayLabel, "The Emotional Binger");
});

test("'Not quite you?' explicit adjustment switches to a different archetype from the 18", () => {
  const scores = scoreArchetypesFromEvidence({
    signals: [],
    surveyText: "Drama",
    loveNote: "",
    feedback: "More into messy reality drama",
  });

  const adjusted = resolveArchetypeAndLabel({
    userId: "user-adjust-1",
    scores,
    aiCoreArchetype: "emotional_binger", // even if AI repeats the rejected one
    previousArchetype: "emotional_binger",
    previousLabel: "The Emotional Binger",
    explicitAdjustment: true,
    rejectedLabel: "The Emotional Binger",
  });
  assert.notEqual(adjusted.displayLabel, "The Emotional Binger");
  assert.ok(CANONICAL_18_LABELS.has(adjusted.displayLabel));
});

test("20 diverse day-1 personas spread cleanly across the original 18 archetypes (dry run)", () => {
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

  const labels = new Set<string>();
  for (const p of personas) {
    const scores = scoreArchetypesFromEvidence({ signals: [], surveyText: "", loveNote: p.note });
    const topFamily = Object.entries(scores).sort(([, a], [, b]) => b - a)[0][0];
    const res = resolveArchetypeAndLabel({
      userId: p.id,
      scores,
      aiCoreArchetype: topFamily,
    });
    assert.ok(CANONICAL_18_LABELS.has(res.displayLabel));
    labels.add(res.displayLabel);
  }
  assert.ok(labels.size >= 14, `Expected >=14 of the 18 archetypes represented, got ${labels.size}`);
});
