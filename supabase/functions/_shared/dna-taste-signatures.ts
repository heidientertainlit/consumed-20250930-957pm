// ============================================================
// Consumed Entertainment DNA — 100 Taste Signatures
// ============================================================
// "This is what makes your taste yours. Not this is who you are."
// Cool before cute. Describes combinations of entertainment taste
// using 14 approved tone tags — never rigid personality labels
// or unverified consumption habits.
// ============================================================

export const APPROVED_TONES = [
  "warm",
  "funny",
  "dark",
  "mysterious",
  "smart",
  "emotional",
  "romantic",
  "messy",
  "escapist",
  "nostalgic",
  "weird",
  "intense",
  "hopeful",
  "curious",
] as const;

export type TasteTone = (typeof APPROVED_TONES)[number];

export interface TasteSignature {
  id: string;
  name: string;
  tagline: string;
  tones: TasteTone[];
  tastePills: string[];
}

export const TASTE_SIGNATURES: TasteSignature[] = [
  {
    "id": "off_script",
    "name": "Off Script",
    "tagline": "Sharp humor. Strange ideas. Unexpected turns.",
    "tones": [
      "funny",
      "weird",
      "smart"
    ],
    "tastePills": [
      "Witty",
      "Offbeat",
      "Clever"
    ]
  },
  {
    "id": "against_the_grain",
    "name": "Against the Grain",
    "tagline": "Unconventional ideas with a little edge.",
    "tones": [
      "weird",
      "smart",
      "dark"
    ],
    "tastePills": [
      "Alternative",
      "Thoughtful",
      "Edgy"
    ]
  },
  {
    "id": "outside_the_lines",
    "name": "Outside the Lines",
    "tagline": "Imagination without the usual boundaries.",
    "tones": [
      "weird",
      "escapist",
      "curious"
    ],
    "tastePills": [
      "Inventive",
      "Unconventional",
      "Imaginative"
    ]
  },
  {
    "id": "wild_card",
    "name": "Wild Card",
    "tagline": "Unexpected twists and wonderfully unpredictable possibilities.",
    "tones": [
      "weird",
      "messy",
      "intense"
    ],
    "tastePills": [
      "Unpredictable",
      "Bold",
      "Dramatic"
    ]
  },
  {
    "id": "double_take",
    "name": "Double Take",
    "tagline": "Strange ideas that deserve a second look.",
    "tones": [
      "weird",
      "curious"
    ],
    "tastePills": [
      "Intriguing",
      "Unexpected",
      "Offbeat"
    ]
  },
  {
    "id": "unwritten_rules",
    "name": "Unwritten Rules",
    "tagline": "Complicated situations with unconventional answers.",
    "tones": [
      "weird",
      "smart",
      "messy"
    ],
    "tastePills": [
      "Clever",
      "Complex",
      "Alternative"
    ]
  },
  {
    "id": "alternate_frequencies",
    "name": "Alternate Frequencies",
    "tagline": "Familiar feelings on an entirely different wavelength.",
    "tones": [
      "weird",
      "nostalgic",
      "emotional"
    ],
    "tastePills": [
      "Alternative",
      "Sentimental",
      "Expressive"
    ]
  },
  {
    "id": "full_spectrum",
    "name": "Full Spectrum",
    "tagline": "A little heart, a little edge, plenty of discovery.",
    "tones": [
      "warm",
      "dark",
      "curious"
    ],
    "tastePills": [
      "Eclectic",
      "Contrasting",
      "Exploratory"
    ]
  },
  {
    "id": "mixed_signals",
    "name": "Mixed Signals",
    "tagline": "Big feelings and wonderfully strange complications.",
    "tones": [
      "emotional",
      "weird",
      "messy"
    ],
    "tastePills": [
      "Expressive",
      "Unpredictable",
      "Dramatic"
    ]
  },
  {
    "id": "uncommon_ground",
    "name": "Uncommon Ground",
    "tagline": "Unexpected ideas with surprisingly human connections.",
    "tones": [
      "weird",
      "warm",
      "smart"
    ],
    "tastePills": [
      "Thoughtful",
      "Human",
      "Unconventional"
    ]
  },
  {
    "id": "hidden_layers",
    "name": "Hidden Layers",
    "tagline": "There's always something interesting beneath the surface.",
    "tones": [
      "smart",
      "mysterious"
    ],
    "tastePills": [
      "Layered",
      "Intriguing",
      "Clever"
    ]
  },
  {
    "id": "no_easy_answers",
    "name": "No Easy Answers",
    "tagline": "Big questions without convenient conclusions.",
    "tones": [
      "smart",
      "dark",
      "emotional"
    ],
    "tastePills": [
      "Complex",
      "Reflective",
      "Provocative"
    ]
  },
  {
    "id": "mind_games",
    "name": "Mind Games",
    "tagline": "Clever twists and tension that keeps building.",
    "tones": [
      "smart",
      "mysterious",
      "intense"
    ],
    "tastePills": [
      "Psychological",
      "Gripping",
      "Clever"
    ]
  },
  {
    "id": "moral_ambiguity",
    "name": "Moral Ambiguity",
    "tagline": "Complicated choices in a world beyond right and wrong.",
    "tones": [
      "smart",
      "dark",
      "messy"
    ],
    "tastePills": [
      "Complex",
      "Gritty",
      "Thoughtful"
    ]
  },
  {
    "id": "deep_cuts",
    "name": "Deep Cuts",
    "tagline": "Unconventional ideas with substance beneath the surface.",
    "tones": [
      "smart",
      "curious",
      "weird"
    ],
    "tastePills": [
      "Thoughtful",
      "Exploratory",
      "Alternative"
    ]
  },
  {
    "id": "plot_thickens",
    "name": "Plot Thickens",
    "tagline": "Secrets, surprises and wonderfully tangled possibilities.",
    "tones": [
      "mysterious",
      "messy"
    ],
    "tastePills": [
      "Suspenseful",
      "Dramatic",
      "Intriguing"
    ]
  },
  {
    "id": "under_the_surface",
    "name": "Under the Surface",
    "tagline": "Hidden truths with genuine emotional depth.",
    "tones": [
      "mysterious",
      "emotional"
    ],
    "tastePills": [
      "Layered",
      "Moving",
      "Intriguing"
    ]
  },
  {
    "id": "human_nature",
    "name": "Human Nature",
    "tagline": "Fascinating ideas about complicated human experiences.",
    "tones": [
      "smart",
      "emotional"
    ],
    "tastePills": [
      "Reflective",
      "Human",
      "Thoughtful"
    ]
  },
  {
    "id": "bigger_picture",
    "name": "Bigger Picture",
    "tagline": "Interesting questions and possibilities beyond the obvious.",
    "tones": [
      "smart",
      "curious"
    ],
    "tastePills": [
      "Intellectual",
      "Exploratory",
      "Insightful"
    ]
  },
  {
    "id": "strange_but_true",
    "name": "Strange but True",
    "tagline": "Fascinating mysteries with an unconventional twist.",
    "tones": [
      "curious",
      "mysterious",
      "weird"
    ],
    "tastePills": [
      "Curious",
      "Uncanny",
      "Intriguing"
    ]
  },
  {
    "id": "high_stakes",
    "name": "High Stakes",
    "tagline": "Big risks, dark turns and powerful tension.",
    "tones": [
      "intense",
      "dark"
    ],
    "tastePills": [
      "Gripping",
      "Bold",
      "Atmospheric"
    ]
  },
  {
    "id": "after_hours",
    "name": "After Hours",
    "tagline": "Dark atmosphere with secrets in the shadows.",
    "tones": [
      "dark",
      "mysterious"
    ],
    "tastePills": [
      "Moody",
      "Suspenseful",
      "Atmospheric"
    ]
  },
  {
    "id": "dark_matter",
    "name": "Dark Matter",
    "tagline": "Big ideas in beautifully dark places.",
    "tones": [
      "dark",
      "smart"
    ],
    "tastePills": [
      "Intellectual",
      "Moody",
      "Complex"
    ]
  },
  {
    "id": "controlled_burn",
    "name": "Controlled Burn",
    "tagline": "Quiet complexity with intensity simmering underneath.",
    "tones": [
      "intense",
      "smart"
    ],
    "tastePills": [
      "Layered",
      "Gripping",
      "Thoughtful"
    ]
  },
  {
    "id": "pressure_points",
    "name": "Pressure Points",
    "tagline": "Complicated situations with everything on the line.",
    "tones": [
      "intense",
      "messy"
    ],
    "tastePills": [
      "Dramatic",
      "Tense",
      "Unpredictable"
    ]
  },
  {
    "id": "breaking_point",
    "name": "Breaking Point",
    "tagline": "Dark complications pushed to their limits.",
    "tones": [
      "dark",
      "intense",
      "messy"
    ],
    "tastePills": [
      "Gritty",
      "Dramatic",
      "Gripping"
    ]
  },
  {
    "id": "sharp_edges",
    "name": "Sharp Edges",
    "tagline": "Dark themes with a distinctly unconventional edge.",
    "tones": [
      "dark",
      "weird"
    ],
    "tastePills": [
      "Edgy",
      "Uncanny",
      "Alternative"
    ]
  },
  {
    "id": "quiet_intensity",
    "name": "Quiet Intensity",
    "tagline": "Powerful emotions without unnecessary noise.",
    "tones": [
      "intense",
      "emotional"
    ],
    "tastePills": [
      "Moving",
      "Powerful",
      "Reflective"
    ]
  },
  {
    "id": "dark_currents",
    "name": "Dark Currents",
    "tagline": "Unsettling mysteries with tension beneath the surface.",
    "tones": [
      "dark",
      "mysterious",
      "intense"
    ],
    "tastePills": [
      "Atmospheric",
      "Gripping",
      "Suspenseful"
    ]
  },
  {
    "id": "critical_mass",
    "name": "Critical Mass",
    "tagline": "Big ideas, high pressure and complicated outcomes.",
    "tones": [
      "smart",
      "intense",
      "messy"
    ],
    "tastePills": [
      "Complex",
      "Dramatic",
      "Bold"
    ]
  },
  {
    "id": "uncharted_territory",
    "name": "Uncharted Territory",
    "tagline": "Extraordinary possibilities and fascinating new discoveries.",
    "tones": [
      "escapist",
      "curious"
    ],
    "tastePills": [
      "Exploratory",
      "Adventurous",
      "Immersive"
    ]
  },
  {
    "id": "beyond_reality",
    "name": "Beyond Reality",
    "tagline": "Extraordinary worlds with wonderfully strange possibilities.",
    "tones": [
      "escapist",
      "weird"
    ],
    "tastePills": [
      "Imaginative",
      "Surreal",
      "Immersive"
    ]
  },
  {
    "id": "parallel_worlds",
    "name": "Parallel Worlds",
    "tagline": "Big ideas beyond the boundaries of reality.",
    "tones": [
      "escapist",
      "smart"
    ],
    "tastePills": [
      "Intellectual",
      "Imaginative",
      "Expansive"
    ]
  },
  {
    "id": "other_dimensions",
    "name": "Other Dimensions",
    "tagline": "Strange worlds with secrets waiting beneath the surface.",
    "tones": [
      "escapist",
      "mysterious",
      "weird"
    ],
    "tastePills": [
      "Surreal",
      "Intriguing",
      "Immersive"
    ]
  },
  {
    "id": "modern_mythology",
    "name": "Modern Mythology",
    "tagline": "Extraordinary worlds with timeless emotional depth.",
    "tones": [
      "escapist",
      "nostalgic",
      "emotional"
    ],
    "tastePills": [
      "Epic",
      "Timeless",
      "Moving"
    ]
  },
  {
    "id": "pure_escapism",
    "name": "Pure Escapism",
    "tagline": "Brighter possibilities somewhere beyond the everyday.",
    "tones": [
      "escapist",
      "hopeful"
    ],
    "tastePills": [
      "Imaginative",
      "Uplifting",
      "Immersive"
    ]
  },
  {
    "id": "cosmic_wonder",
    "name": "Cosmic Wonder",
    "tagline": "Big questions in even bigger worlds.",
    "tones": [
      "escapist",
      "smart",
      "curious"
    ],
    "tastePills": [
      "Expansive",
      "Thoughtful",
      "Exploratory"
    ]
  },
  {
    "id": "new_frontiers",
    "name": "New Frontiers",
    "tagline": "Extraordinary possibilities with something worth discovering.",
    "tones": [
      "escapist",
      "curious",
      "hopeful"
    ],
    "tastePills": [
      "Adventurous",
      "Optimistic",
      "Exploratory"
    ]
  },
  {
    "id": "larger_than_life",
    "name": "Larger Than Life",
    "tagline": "Extraordinary experiences with equally extraordinary stakes.",
    "tones": [
      "escapist",
      "intense"
    ],
    "tastePills": [
      "Epic",
      "Bold",
      "Immersive"
    ]
  },
  {
    "id": "cerebral_escapism",
    "name": "Cerebral Escapism",
    "tagline": "Complex ideas and mysteries beyond the everyday.",
    "tones": [
      "escapist",
      "smart",
      "mysterious"
    ],
    "tastePills": [
      "Intellectual",
      "Layered",
      "Imaginative"
    ]
  },
  {
    "id": "past_meets_future",
    "name": "Past Meets Future",
    "tagline": "Familiar eras meet extraordinary new possibilities.",
    "tones": [
      "nostalgic",
      "escapist"
    ],
    "tastePills": [
      "Retro",
      "Imaginative",
      "Timeless"
    ]
  },
  {
    "id": "cult_classics",
    "name": "Cult Classics",
    "tagline": "Retro charm with a wonderfully unconventional edge.",
    "tones": [
      "nostalgic",
      "weird"
    ],
    "tastePills": [
      "Vintage",
      "Offbeat",
      "Alternative"
    ]
  },
  {
    "id": "time_capsule",
    "name": "Time Capsule",
    "tagline": "Familiar moments with lasting emotional resonance.",
    "tones": [
      "nostalgic",
      "emotional"
    ],
    "tastePills": [
      "Sentimental",
      "Timeless",
      "Reflective"
    ]
  },
  {
    "id": "modern_nostalgia",
    "name": "Modern Nostalgia",
    "tagline": "Familiar feelings through a fresh lens.",
    "tones": [
      "nostalgic",
      "curious"
    ],
    "tastePills": [
      "Classic",
      "Fresh",
      "Exploratory"
    ]
  },
  {
    "id": "golden_era",
    "name": "Golden Era",
    "tagline": "Warmth, optimism and a little old-school charm.",
    "tones": [
      "nostalgic",
      "warm",
      "hopeful"
    ],
    "tastePills": [
      "Timeless",
      "Comforting",
      "Uplifting"
    ]
  },
  {
    "id": "timeless_appeal",
    "name": "Timeless Appeal",
    "tagline": "Familiar ideas with enduring intellectual depth.",
    "tones": [
      "nostalgic",
      "smart"
    ],
    "tastePills": [
      "Classic",
      "Thoughtful",
      "Layered"
    ]
  },
  {
    "id": "retro_future",
    "name": "Retro Future",
    "tagline": "Old-school atmosphere with an unconventional imagination.",
    "tones": [
      "nostalgic",
      "escapist",
      "weird"
    ],
    "tastePills": [
      "Retro",
      "Inventive",
      "Surreal"
    ]
  },
  {
    "id": "analog_soul",
    "name": "Analog Soul",
    "tagline": "Familiar comforts with genuine emotional substance.",
    "tones": [
      "nostalgic",
      "warm",
      "emotional"
    ],
    "tastePills": [
      "Heartfelt",
      "Familiar",
      "Sentimental"
    ]
  },
  {
    "id": "yesterday_s_tomorrow",
    "name": "Yesterday's Tomorrow",
    "tagline": "Echoes of the past with brighter possibilities ahead.",
    "tones": [
      "nostalgic",
      "escapist",
      "hopeful"
    ],
    "tastePills": [
      "Retro",
      "Dreamy",
      "Optimistic"
    ]
  },
  {
    "id": "familiar_frequencies",
    "name": "Familiar Frequencies",
    "tagline": "Old favorites in spirit, with warmth at their core.",
    "tones": [
      "nostalgic",
      "warm"
    ],
    "tastePills": [
      "Comforting",
      "Classic",
      "Familiar"
    ]
  },
  {
    "id": "dry_wit",
    "name": "Dry Wit",
    "tagline": "Clever ideas with a sharp sense of humor.",
    "tones": [
      "funny",
      "smart"
    ],
    "tastePills": [
      "Witty",
      "Intelligent",
      "Clever"
    ]
  },
  {
    "id": "comic_relief",
    "name": "Comic Relief",
    "tagline": "A brighter side to life's more ridiculous moments.",
    "tones": [
      "funny",
      "hopeful"
    ],
    "tastePills": [
      "Playful",
      "Optimistic",
      "Lighthearted"
    ]
  },
  {
    "id": "deadpan_drama",
    "name": "Deadpan & Drama",
    "tagline": "Sharp humor and wonderfully complicated situations.",
    "tones": [
      "funny",
      "messy",
      "smart"
    ],
    "tastePills": [
      "Witty",
      "Dramatic",
      "Clever"
    ]
  },
  {
    "id": "serious_fun",
    "name": "Serious Fun",
    "tagline": "High stakes without losing the sense of humor.",
    "tones": [
      "funny",
      "intense"
    ],
    "tastePills": [
      "Energetic",
      "Gripping",
      "Witty"
    ]
  },
  {
    "id": "beautiful_absurdity",
    "name": "Beautiful Absurdity",
    "tagline": "Strange ideas that don't take themselves too seriously.",
    "tones": [
      "funny",
      "weird"
    ],
    "tastePills": [
      "Quirky",
      "Absurd",
      "Playful"
    ]
  },
  {
    "id": "clever_nonsense",
    "name": "Clever Nonsense",
    "tagline": "Smart humor with wonderfully unexpected discoveries.",
    "tones": [
      "funny",
      "smart",
      "curious"
    ],
    "tastePills": [
      "Clever",
      "Playful",
      "Intriguing"
    ]
  },
  {
    "id": "dark_comedy",
    "name": "Dark Comedy",
    "tagline": "A sharp sense of humor with a darker edge.",
    "tones": [
      "funny",
      "dark"
    ],
    "tastePills": [
      "Dark Humor",
      "Edgy",
      "Witty"
    ]
  },
  {
    "id": "organized_chaos",
    "name": "Organized Chaos",
    "tagline": "Ridiculous situations and beautifully unpredictable outcomes.",
    "tones": [
      "funny",
      "messy"
    ],
    "tastePills": [
      "Chaotic",
      "Playful",
      "Dramatic"
    ]
  },
  {
    "id": "strange_days",
    "name": "Strange Days",
    "tagline": "Offbeat humor with an unmistakably dark undertone.",
    "tones": [
      "funny",
      "dark",
      "weird"
    ],
    "tastePills": [
      "Irreverent",
      "Uncanny",
      "Witty"
    ]
  },
  {
    "id": "reality_remix",
    "name": "Reality Remix",
    "tagline": "Imaginary worlds with a wonderfully absurd sense of humor.",
    "tones": [
      "funny",
      "escapist",
      "weird"
    ],
    "tastePills": [
      "Inventive",
      "Absurd",
      "Imaginative"
    ]
  },
  {
    "id": "heart_grit",
    "name": "Heart & Grit",
    "tagline": "Human stories with substance and a little edge.",
    "tones": [
      "emotional",
      "dark",
      "intense"
    ],
    "tastePills": [
      "Heartfelt",
      "Gritty",
      "Powerful"
    ]
  },
  {
    "id": "emotional_gravity",
    "name": "Emotional Gravity",
    "tagline": "Big feelings with ideas that carry real weight.",
    "tones": [
      "emotional",
      "smart",
      "intense"
    ],
    "tastePills": [
      "Moving",
      "Thoughtful",
      "Powerful"
    ]
  },
  {
    "id": "love_longing",
    "name": "Love & Longing",
    "tagline": "All the tenderness, chemistry and feelings in between.",
    "tones": [
      "romantic",
      "emotional"
    ],
    "tastePills": [
      "Romantic",
      "Tender",
      "Expressive"
    ]
  },
  {
    "id": "romantic_rebellion",
    "name": "Romantic Rebellion",
    "tagline": "Love and connection beyond the usual rules.",
    "tones": [
      "romantic",
      "weird",
      "emotional"
    ],
    "tastePills": [
      "Romantic",
      "Alternative",
      "Expressive"
    ]
  },
  {
    "id": "complicated_chemistry",
    "name": "Complicated Chemistry",
    "tagline": "Connection, secrets and wonderfully tangled relationships.",
    "tones": [
      "romantic",
      "mysterious",
      "messy"
    ],
    "tastePills": [
      "Romantic",
      "Dramatic",
      "Intriguing"
    ]
  },
  {
    "id": "beautiful_dysfunction",
    "name": "Beautiful Dysfunction",
    "tagline": "Imperfect relationships and beautifully complicated feelings.",
    "tones": [
      "romantic",
      "emotional",
      "messy"
    ],
    "tastePills": [
      "Dramatic",
      "Romantic",
      "Human"
    ]
  },
  {
    "id": "bittersweet_bliss",
    "name": "Bittersweet Bliss",
    "tagline": "The beautiful space between heartbreak and happiness.",
    "tones": [
      "emotional",
      "hopeful"
    ],
    "tastePills": [
      "Bittersweet",
      "Moving",
      "Uplifting"
    ]
  },
  {
    "id": "love_other_things",
    "name": "Love & Other Things",
    "tagline": "Connection, complicated feelings and a little humor.",
    "tones": [
      "romantic",
      "emotional",
      "funny"
    ],
    "tastePills": [
      "Romantic",
      "Witty",
      "Heartfelt"
    ]
  },
  {
    "id": "beautiful_tension",
    "name": "Beautiful Tension",
    "tagline": "Chemistry with an unmistakably intense edge.",
    "tones": [
      "romantic",
      "intense"
    ],
    "tastePills": [
      "Passionate",
      "Gripping",
      "Dramatic"
    ]
  },
  {
    "id": "unfinished_business",
    "name": "Unfinished Business",
    "tagline": "Familiar feelings with complicated emotions left unresolved.",
    "tones": [
      "emotional",
      "nostalgic",
      "messy"
    ],
    "tastePills": [
      "Reflective",
      "Sentimental",
      "Dramatic"
    ]
  },
  {
    "id": "heart_humor",
    "name": "Heart & Humor",
    "tagline": "Good laughs with even better heart.",
    "tones": [
      "warm",
      "funny"
    ],
    "tastePills": [
      "Heartfelt",
      "Witty",
      "Feel-Good"
    ]
  },
  {
    "id": "comfort_curiosity",
    "name": "Comfort & Curiosity",
    "tagline": "Familiar feelings meet fascinating new ideas.",
    "tones": [
      "warm",
      "curious"
    ],
    "tastePills": [
      "Comforting",
      "Thoughtful",
      "Intriguing"
    ]
  },
  {
    "id": "good_company",
    "name": "Good Company",
    "tagline": "Warmth, humor and the good in everyday things.",
    "tones": [
      "warm",
      "funny",
      "hopeful"
    ],
    "tastePills": [
      "Charming",
      "Playful",
      "Uplifting"
    ]
  },
  {
    "id": "cozy_chaos",
    "name": "Cozy Chaos",
    "tagline": "A little comfort, a little mystery, a dose of dysfunction.",
    "tones": [
      "warm",
      "mysterious",
      "messy"
    ],
    "tastePills": [
      "Comforting",
      "Suspenseful",
      "Dramatic"
    ]
  },
  {
    "id": "soft_sinister",
    "name": "Soft & Sinister",
    "tagline": "A little tenderness with a wonderfully dark edge.",
    "tones": [
      "warm",
      "dark"
    ],
    "tastePills": [
      "Heartfelt",
      "Moody",
      "Contrasting"
    ]
  },
  {
    "id": "quiet_wonder",
    "name": "Quiet Wonder",
    "tagline": "Gentle warmth with a touch of the extraordinary.",
    "tones": [
      "warm",
      "escapist"
    ],
    "tastePills": [
      "Dreamy",
      "Comforting",
      "Imaginative"
    ]
  },
  {
    "id": "everyday_magic",
    "name": "Everyday Magic",
    "tagline": "Ordinary moments with extraordinary possibilities.",
    "tones": [
      "warm",
      "escapist",
      "hopeful"
    ],
    "tastePills": [
      "Whimsical",
      "Uplifting",
      "Charming"
    ]
  },
  {
    "id": "brighter_days",
    "name": "Brighter Days",
    "tagline": "Human connection and the promise of something good.",
    "tones": [
      "warm",
      "hopeful"
    ],
    "tastePills": [
      "Optimistic",
      "Comforting",
      "Heartfelt"
    ]
  },
  {
    "id": "common_threads",
    "name": "Common Threads",
    "tagline": "Meaningful connections and deeply human experiences.",
    "tones": [
      "warm",
      "emotional"
    ],
    "tastePills": [
      "Human",
      "Moving",
      "Heartfelt"
    ]
  },
  {
    "id": "perfectly_imperfect",
    "name": "Perfectly Imperfect",
    "tagline": "Complicated situations with warmth at their center.",
    "tones": [
      "warm",
      "messy"
    ],
    "tastePills": [
      "Human",
      "Comforting",
      "Dramatic"
    ]
  },
  {
    "id": "raw_real",
    "name": "Raw & Real",
    "tagline": "Honest emotions and complicated human experiences.",
    "tones": [
      "emotional",
      "messy"
    ],
    "tastePills": [
      "Grounded",
      "Expressive",
      "Human"
    ]
  },
  {
    "id": "beautiful_madness",
    "name": "Beautiful Madness",
    "tagline": "Unconventional ideas with darkness and intensity.",
    "tones": [
      "weird",
      "dark",
      "intense"
    ],
    "tastePills": [
      "Bold",
      "Surreal",
      "Unsettling"
    ]
  },
  {
    "id": "fine_line",
    "name": "Fine Line",
    "tagline": "Tender moments balanced against powerful tension.",
    "tones": [
      "warm",
      "intense"
    ],
    "tastePills": [
      "Heartfelt",
      "Gripping",
      "Contrasting"
    ]
  },
  {
    "id": "dark_horse",
    "name": "Dark Horse",
    "tagline": "Unexpected possibilities with a darker, hopeful edge.",
    "tones": [
      "dark",
      "weird",
      "hopeful"
    ],
    "tastePills": [
      "Alternative",
      "Moody",
      "Resilient"
    ]
  },
  {
    "id": "second_nature",
    "name": "Second Nature",
    "tagline": "Familiar humor with a little old-school charm.",
    "tones": [
      "nostalgic",
      "funny"
    ],
    "tastePills": [
      "Familiar",
      "Witty",
      "Classic"
    ]
  },
  {
    "id": "lost_found",
    "name": "Lost & Found",
    "tagline": "Powerful feelings with hope on the other side.",
    "tones": [
      "emotional",
      "intense",
      "hopeful"
    ],
    "tastePills": [
      "Moving",
      "Resilient",
      "Powerful"
    ]
  },
  {
    "id": "slow_motion",
    "name": "Slow Motion",
    "tagline": "Quiet moments with warmth and emotional substance.",
    "tones": [
      "warm",
      "emotional",
      "smart"
    ],
    "tastePills": [
      "Reflective",
      "Tender",
      "Thoughtful"
    ]
  },
  {
    "id": "shades_of_gray",
    "name": "Shades of Gray",
    "tagline": "Dark complexities with surprisingly human connections.",
    "tones": [
      "dark",
      "smart",
      "warm"
    ],
    "tastePills": [
      "Complex",
      "Human",
      "Thoughtful"
    ]
  },
  {
    "id": "beautiful_contradictions",
    "name": "Beautiful Contradictions",
    "tagline": "Big feelings, unusual ideas and unexpected optimism.",
    "tones": [
      "emotional",
      "weird",
      "hopeful"
    ],
    "tastePills": [
      "Expressive",
      "Offbeat",
      "Uplifting"
    ]
  },
  {
    "id": "blurred_lines",
    "name": "Blurred Lines",
    "tagline": "Clever mysteries where reality isn't quite what it seems.",
    "tones": [
      "smart",
      "mysterious",
      "weird"
    ],
    "tastePills": [
      "Psychological",
      "Clever",
      "Surreal"
    ]
  },
  {
    "id": "open_horizons",
    "name": "Open Horizons",
    "tagline": "Fascinating possibilities with an optimistic perspective.",
    "tones": [
      "curious",
      "hopeful"
    ],
    "tastePills": [
      "Exploratory",
      "Optimistic",
      "Expansive"
    ]
  },
  {
    "id": "familiar_territory",
    "name": "Familiar Territory",
    "tagline": "Old-school warmth with a little mystery underneath.",
    "tones": [
      "nostalgic",
      "warm",
      "mysterious"
    ],
    "tastePills": [
      "Familiar",
      "Comforting",
      "Intriguing"
    ]
  },
  {
    "id": "strange_fiction",
    "name": "Strange Fiction",
    "tagline": "Extraordinary worlds with an unsettling atmosphere.",
    "tones": [
      "escapist",
      "dark",
      "weird"
    ],
    "tastePills": [
      "Surreal",
      "Atmospheric",
      "Imaginative"
    ]
  },
  {
    "id": "dark_dreamy",
    "name": "Dark & Dreamy",
    "tagline": "Beautiful worlds with something lurking beneath the surface.",
    "tones": [
      "dark",
      "escapist",
      "mysterious"
    ],
    "tastePills": [
      "Atmospheric",
      "Dreamy",
      "Enigmatic"
    ]
  },
  {
    "id": "edge_of_reality",
    "name": "Edge of Reality",
    "tagline": "Extraordinary possibilities with tension at every turn.",
    "tones": [
      "escapist",
      "mysterious",
      "intense"
    ],
    "tastePills": [
      "Immersive",
      "Suspenseful",
      "Bold"
    ]
  },
  {
    "id": "endless_discovery",
    "name": "Endless Discovery",
    "tagline": "Fascinating questions with no shortage of surprises.",
    "tones": [
      "curious",
      "mysterious"
    ],
    "tastePills": [
      "Exploratory",
      "Intriguing",
      "Thoughtful"
    ]
  },
  {
    "id": "unexpected_depth",
    "name": "Unexpected Depth",
    "tagline": "Interesting discoveries with genuine emotional resonance.",
    "tones": [
      "curious",
      "emotional"
    ],
    "tastePills": [
      "Reflective",
      "Moving",
      "Exploratory"
    ]
  },
  {
    "id": "somewhere_between",
    "name": "Somewhere Between",
    "tagline": "Humor, heartbreak and the complexity in between.",
    "tones": [
      "funny",
      "emotional"
    ],
    "tastePills": [
      "Bittersweet",
      "Witty",
      "Moving"
    ]
  },
  {
    "id": "reality_check",
    "name": "Reality Check",
    "tagline": "Grounded ideas with a sharp, darker sense of humor.",
    "tones": [
      "smart",
      "funny",
      "dark"
    ],
    "tastePills": [
      "Grounded",
      "Clever",
      "Satirical"
    ]
  },
  {
    "id": "life_in_stereo",
    "name": "Life in Stereo",
    "tagline": "Big feelings, familiar sounds and a little imagination.",
    "tones": [
      "warm",
      "nostalgic",
      "weird"
    ],
    "tastePills": [
      "Expressive",
      "Eclectic",
      "Alternative"
    ]
  }
] as TasteSignature[];

export function getTasteSignatureByName(name: string | null | undefined): TasteSignature | undefined {
  if (!name) return undefined;
  const norm = name.trim().toLowerCase();
  return TASTE_SIGNATURES.find((s) => s.name.toLowerCase() === norm);
}

export function getTasteSignatureById(id: string | null | undefined): TasteSignature | undefined {
  if (!id) return undefined;
  return TASTE_SIGNATURES.find((s) => s.id === id);
}

/**
 * Score all 14 approved tone tags from real user evidence:
 * - behavioral genre signals (`user_dna_signals`)
 * - survey answers (formats, genres, drivers)
 * - open-ended paragraph (`loveNote`) and logged titles
 * - explicit "Not quite you?" feedback
 *
 * Missing information never counts as a negative preference.
 */
export function scoreTonesFromEvidence({
  signals = [],
  surveyAnswers = "",
  loveNote = "",
  titles = [],
  feedback = "",
}: {
  signals?: any[];
  surveyAnswers?: string;
  loveNote?: string;
  titles?: string[];
  feedback?: string;
}): Record<TasteTone, number> {
  const scores: Record<TasteTone, number> = {
    warm: 0,
    funny: 0,
    dark: 0,
    mysterious: 0,
    smart: 0,
    emotional: 0,
    romantic: 0,
    messy: 0,
    escapist: 0,
    nostalgic: 0,
    weird: 0,
    intense: 0,
    hopeful: 0,
    curious: 0,
  };

  const add = (tone: TasteTone, pts: number) => {
    scores[tone] += pts;
  };

  // 1. Behavioral genre & media-type signals (capped so 1 noisy tag never dominates)
  const genreSignals = (signals || []).filter((s) => s.signal_type === "genre");
  for (const s of genreSignals) {
    const g = String(s.signal_value || "").toLowerCase();
    const w = Math.min(Math.max(Number(s.strength) || 0.5, 0.3), 2.5);
    if (/(comedy|sitcom|stand-up)/.test(g)) { add("funny", 1.4 * w); add("warm", 0.5 * w); }
    if (/(horror|noir|gothic)/.test(g)) { add("dark", 1.8 * w); add("intense", 0.9 * w); }
    if (/(thriller|suspense)/.test(g)) { add("intense", 1.5 * w); add("dark", 0.9 * w); add("mysterious", 0.8 * w); }
    if (/(mystery|crime|true crime|detective)/.test(g)) { add("mysterious", 1.8 * w); add("curious", 0.7 * w); add("dark", 0.5 * w); }
    if (/(drama|biography|literary)/.test(g)) { add("emotional", 1.2 * w); add("smart", 0.8 * w); }
    if (/(romance|rom-com)/.test(g)) { add("romantic", 2.0 * w); add("emotional", 0.8 * w); add("warm", 0.6 * w); }
    if (/(reality|competition|soap|talk show)/.test(g)) { add("messy", 2.0 * w); add("funny", 0.7 * w); }
    if (/(fantasy|adventure|animation)/.test(g)) { add("escapist", 1.5 * w); }
    if (/(sci-fi|science fiction)/.test(g)) { add("escapist", 1.2 * w); add("smart", 0.9 * w); add("curious", 0.6 * w); }
    if (/(documentary|history|non-fiction|science|educational)/.test(g)) { add("curious", 1.7 * w); add("smart", 1.1 * w); }
    if (/(family|feel-good|cozy)/.test(g)) { add("warm", 1.6 * w); add("hopeful", 1.0 * w); }
    if (/(action|war|western|sport)/.test(g)) { add("intense", 1.3 * w); add("escapist", 0.7 * w); }
    if (/(classic|vintage|retro)/.test(g)) { add("nostalgic", 1.8 * w); }
    if (/(indie|arthouse|experimental|cult|surreal)/.test(g)) { add("weird", 1.7 * w); add("smart", 0.6 * w); }
  }

  // 2. Survey answers, open paragraph, and explicit feedback
  const ownWords = `${loveNote}\n${feedback}`;
  const allSurvey = `${surveyAnswers}\n${ownWords}`;
  // Strip TMDB compound "Sci-Fi & Fantasy" so sci-fi doesn't double-count
  const cleanedSurvey = allSurvey.replace(/\bsci[\s-]?fi\s*&\s*fantasy\b/gi, "sci-fi");

  const matchTone = (tone: TasteTone, pattern: RegExp, surveyPts: number, ownPts: number) => {
    if (pattern.test(ownWords)) add(tone, ownPts);
    else if (pattern.test(cleanedSurvey)) add(tone, surveyPts);
  };

  matchTone("warm", /\b(warm|cozy|comfort|feel[\s-]?good|heartfelt|wholesome|unwind|have fun and unwind|ted lasso|gilmore girls|schitt)\b/i, 2.0, 3.2);
  matchTone("funny", /\b(comedy|funny|humor|humour|laugh|sitcom|wit|witty|satire|deadpan|stand-up|the office|parks and rec|seinfeld|new girl|have fun)\b/i, 2.2, 3.4);
  matchTone("dark", /\b(horror|dark|noir|gothic|sinister|gritty|scary|creepy|bleak|macabre|shadow|the last of us|black mirror|ozark)\b/i, 2.2, 3.6);
  matchTone("mysterious", /\b(mystery|mysterious|true[\s-]?crime|crime|detective|whodunit|twist|secret|clue|puzzle|figure things out|severance|knives out|only murders|crime junkie|morbid)\b/i, 2.2, 3.5);
  matchTone("smart", /\b(smart|clever|layered|subtext|prestige|literary|thoughtful|intellectual|sharp writing|psychological|a24|succession|severance|white lotus|oppenheimer|learn or see things differently)\b/i, 2.0, 3.4);
  matchTone("emotional", /\b(emotional|feel something|heartbreak|cry|tearjerker|moving|drama|deeply human|character|memoir|devastat|this is us|normal people)\b/i, 2.0, 3.3);
  matchTone("romantic", /\b(romance|romantic|rom[\s-]?com|love story|chemistry|longing|romantasy|bridgerton|pride and prejudice|fourth wing|beach read)\b/i, 2.4, 3.8);
  matchTone("messy", /\b(reality|bravo|housewives|bachelor|love island|love is blind|traitors|messy|chaos|chaotic|dysfunction|soapy?|drama|guilty pleasure|white lotus|succession|euphoria)\b/i, 2.2, 3.6);
  matchTone("escapist", /\b(escape reality|escapis[mt]|fantasy|sci[\s-]?fi|science fiction|world[\s-]?build|adventure|gaming|anime|dune|stranger things|star wars|lord of the rings|harry potter)\b/i, 2.2, 3.5);
  matchTone("nostalgic", /\b(nostalg|throwback|retro|vintage|classic|80s|90s|2000s|childhood|grew up|timeless|disney|pixar|stranger things|friends|seinfeld)\b/i, 2.0, 3.5);
  matchTone("weird", /\b(weird|offbeat|quirky|surreal|absurd|indie|cult|arthouse|unconventional|strange|bizarre|uncanny|everything everywhere|twin peaks|severance|poor things)\b/i, 2.1, 3.5);
  matchTone("intense", /\b(intense|thriller|action|high stakes|gripping|suspense|adrenaline|tension|the last of us|the bear|squid game|breaking bad|dune|john wick)\b/i, 2.1, 3.4);
  matchTone("hopeful", /\b(hopeful|uplifting|optimist|inspiring|bright|joy|feel[\s-]?good|ted lasso|connect with others|barbie)\b/i, 1.8, 3.2);
  matchTone("curious", /\b(curious|documentar|non[\s-]?fiction|podcast|history|science|learn or see things differently|discover|explore|video essay|youtube)\b/i, 2.0, 3.3);

  // 3. Recognized title nudges (lightweight, only reinforces tones already present or adds gentle signal)
  const titleBlob = (titles || []).join(" | ");
  if (titleBlob) {
    const nudge = (tone: TasteTone, pattern: RegExp, pts: number) => {
      if (pattern.test(titleBlob)) add(tone, pts);
    };
    nudge("warm", /\b(ted lasso|the office|gilmore girls|schitt|friends|parks and rec|paddington|barbie)\b/i, 0.9);
    nudge("funny", /\b(the office|ted lasso|parks and rec|seinfeld|barbie|knives out|deadpool|brooklyn nine|new girl)\b/i, 0.9);
    nudge("mysterious", /\b(severance|knives out|true detective|crime junkie|morbid|gone girl|only murders|stranger things|white lotus)\b/i, 0.9);
    nudge("dark", /\b(the last of us|squid game|black mirror|breaking bad|ozark|hereditary|get out|stranger things)\b/i, 0.9);
    nudge("smart", /\b(severance|succession|oppenheimer|the white lotus|parasite|arrival|dark|black mirror)\b/i, 0.9);
    nudge("messy", /\b(the white lotus|succession|euphoria|real housewives|love island|love is blind|vanderpump|traitors)\b/i, 0.9);
    nudge("escapist", /\b(dune|stranger things|lord of the rings|star wars|harry potter|fourth wing|avatar|zelda)\b/i, 0.9);
    nudge("intense", /\b(the last of us|the bear|squid game|breaking bad|dune|oppenheimer|mad max|john wick)\b/i, 0.8);
    nudge("romantic", /\b(bridgerton|fourth wing|pride and prejudice|the notebook|normal people|la la land|emily henry)\b/i, 1.1);
    nudge("weird", /\b(severance|everything everywhere|twin peaks|poor things|black mirror|rick and morty)\b/i, 0.8);
  }

  return scores;
}

/**
 * Resolve the single best Taste Signature from the approved 100-signature library.
 *
 * Enforces the Official Taste Signature rules:
 * - Every assigned tone must have real supporting evidence (> 0).
 * - 3-tone signatures require evidence supporting all 3 tones (>= 1.0 each);
 *   otherwise falls back to the strongest 2-tone signature.
 * - Never assigns a signature randomly or just to force variety.
 * - Keeps the existing signature stable on routine refreshes unless meaningful
 *   new evidence clearly outperforms it (margin >= 1.5).
 * - On explicit "Not quite you?" adjustment, avoids `rejectedLabel`.
 */
export function resolveTasteSignature({
  toneScores,
  previousLabel = null,
  isRoutineRefresh = false,
  explicitAdjustment = false,
  rejectedLabel = null,
}: {
  toneScores: Record<TasteTone, number>;
  previousLabel?: string | null;
  isRoutineRefresh?: boolean;
  explicitAdjustment?: boolean;
  rejectedLabel?: string | null;
}): {
  signature: TasteSignature;
  topTones: TasteTone[];
  keptPrevious: boolean;
  isProvisional: boolean;
} {
  const sortedTones = (Object.entries(toneScores) as [TasteTone, number][])
    .sort(([, a], [, b]) => b - a);
  const topTones = sortedTones.filter(([, score]) => score > 0).slice(0, 3).map(([t]) => t);

  const normalizedRejected = (rejectedLabel || "").trim().toLowerCase();

  // Score every eligible signature
  const scoreSignature = (sig: TasteSignature): number => {
    const values = sig.tones.map((t) => toneScores[t] ?? 0);
    // Every tone in the signature must have supporting evidence
    if (values.some((v) => v <= 0)) return -1;
    // 3-tone signatures require meaningful evidence on all 3 tones
    if (sig.tones.length === 3 && values.some((v) => v < 1.0)) return -1;
    // Average tone strength + small bonus for matching 3 strongly supported tones
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const minTone = Math.min(...values);
    const threeToneBonus = sig.tones.length === 3 && minTone >= 1.5 ? 0.35 : 0;
    return avg + minTone * 0.25 + threeToneBonus;
  };

  const ranked = TASTE_SIGNATURES
    .map((sig) => ({ sig, score: scoreSignature(sig) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.sig.id.localeCompare(b.sig.id));

  // Provisional fallback when there is almost no evidence yet (e.g. skipped everything)
  if (ranked.length === 0) {
    const fallback = getTasteSignatureById("comfort_curiosity") || TASTE_SIGNATURES[0];
    return {
      signature: fallback,
      topTones,
      keptPrevious: false,
      isProvisional: true,
    };
  }

  // Routine-refresh stickiness: preserve existing approved Taste Signature unless
  // meaningful new evidence beats it by >= 1.5 points.
  if (isRoutineRefresh && !explicitAdjustment && previousLabel) {
    const prevSig = getTasteSignatureByName(previousLabel);
    if (prevSig) {
      const prevScore = scoreSignature(prevSig);
      const bestScore = ranked[0].score;
      if (prevScore > 0 && bestScore - prevScore < 1.5) {
        return {
          signature: prevSig,
          topTones,
          keptPrevious: true,
          isProvisional: false,
        };
      }
    }
  }

  // Pick highest-scoring non-rejected signature
  const chosenEntry =
    (explicitAdjustment && normalizedRejected
      ? ranked.find((r) => r.sig.name.toLowerCase() !== normalizedRejected)
      : ranked[0]) || ranked[0];

  return {
    signature: chosenEntry.sig,
    topTones,
    keptPrevious: false,
    isProvisional: false,
  };
}
