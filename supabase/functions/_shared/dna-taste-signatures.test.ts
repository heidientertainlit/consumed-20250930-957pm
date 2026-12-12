import assert from "node:assert/strict";
import test from "node:test";
import {
  APPROVED_TONES,
  TASTE_SIGNATURES,
  scoreTonesFromEvidence,
  resolveTasteSignature,
} from "./dna-taste-signatures.ts";

test("all 100 Taste Signatures have unique IDs, unique names, unique unordered tone combos, valid tones, and <=75 char taglines", () => {
  assert.equal(TASTE_SIGNATURES.length, 100);
  const validToneSet = new Set<string>(APPROVED_TONES);
  const ids = new Set<string>();
  const names = new Set<string>();
  const combos = new Set<string>();

  for (const sig of TASTE_SIGNATURES) {
    assert.ok(!ids.has(sig.id), `Duplicate id: ${sig.id}`);
    ids.add(sig.id);
    assert.ok(!names.has(sig.name), `Duplicate name: ${sig.name}`);
    names.add(sig.name);
    assert.ok(sig.tagline.length <= 75, `Tagline >75 chars for ${sig.name}: ${sig.tagline.length}`);
    assert.ok(sig.tones.length === 2 || sig.tones.length === 3, `Invalid tone count for ${sig.name}`);
    for (const t of sig.tones) {
      assert.ok(validToneSet.has(t), `Invalid tone '${t}' on ${sig.name}`);
    }
    const comboKey = [...sig.tones].sort().join("+");
    assert.ok(!combos.has(comboKey), `Duplicate tone combo ${comboKey} on ${sig.name}`);
    combos.add(comboKey);
    assert.equal(sig.tastePills.length, 3, `Expected 3 taste pills on ${sig.name}`);
  }
});

test("2-tone vs 3-tone rule: limited evidence picks a 2-tone signature instead of fabricating a 3rd tone", () => {
  const toneScores = scoreTonesFromEvidence({
    surveyAnswers: "Comedy, Cozy",
    loveNote: "",
    titles: [],
  });
  // Only funny + warm have evidence -> should pick a 2-tone signature (Heart & Humor)
  const res = resolveTasteSignature({ toneScores });
  assert.equal(res.signature.tones.length, 2);
  assert.equal(res.signature.name, "Heart & Humor");
});

test("Ryan Stirling's real picks produce an accurate, cool Taste Signature (not a fake habit or wrong genre)", () => {
  const toneScores = scoreTonesFromEvidence({
    surveyAnswers: "Movies, TV Shows, Gaming, YouTube\nAction, Comedy, Horror\nHave fun and unwind",
    titles: ["Ted Lasso", "The Last of Us", "Stranger Things", "The White Lotus", "The Office", "Severance"],
  });
  const res = resolveTasteSignature({ toneScores });
  assert.ok(!/^The\s+/i.test(res.signature.name), `Should be a Taste Signature, not 'The ...': ${res.signature.name}`);
  assert.equal(res.isProvisional, false);
});

test("routine refresh stays sticky when scores are close", () => {
  const toneScores = scoreTonesFromEvidence({
    surveyAnswers: "Comedy, Mystery",
    titles: ["Knives Out", "The Office"],
  });
  const first = resolveTasteSignature({ toneScores });
  const sticky = resolveTasteSignature({
    toneScores: { ...toneScores, dark: toneScores.dark + 0.5 },
    previousLabel: first.signature.name,
    isRoutineRefresh: true,
    explicitAdjustment: false,
  });
  assert.equal(sticky.keptPrevious, true);
  assert.equal(sticky.signature.name, first.signature.name);
});

test("'Not quite you?' explicit adjustment returns a different evidence-backed Taste Signature", () => {
  const toneScores = scoreTonesFromEvidence({
    surveyAnswers: "Comedy, Mystery, Drama",
    titles: ["Severance", "The White Lotus", "The Office"],
  });
  const first = resolveTasteSignature({ toneScores });
  const adjusted = resolveTasteSignature({
    toneScores,
    previousLabel: first.signature.name,
    explicitAdjustment: true,
    rejectedLabel: first.signature.name,
  });
  assert.notEqual(adjusted.signature.name, first.signature.name);
});
