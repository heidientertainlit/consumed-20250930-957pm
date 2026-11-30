# Profile Top 5

Personal, ordered profile picks: five per media type (Movies, TV, Books, Music,
Podcasts, Games, YouTube). Picks do not create tracking-list entries, ratings,
Favorites, or Play ranks.

## Database setup is required

The frontend reads `profile_top_fives` and writes through
`save_profile_top_five`. The new migration is
`supabase/migrations/20261130000000_add_profile_top_fives.sql`.

**Do not consider the feature live until the approved migration is applied.**
No migration or Edge Function deployment is performed by building the web app.
Until setup, the UI reports that Top 5 is unavailable instead of pretending
that browser-only picks have been saved.

The migration creates only this feature's table, policies, and save function.
It depends on the existing `can_read_dna_profile(uuid)` privacy helper. It
does not change that helper or any current list, profile, or rank data.

Before any live application, obtain the user's explicit approval and check
remote migration history. This project has divergent local/remote migration
history: never replay all pending local migrations as part of this change.

## Access and consistency

- Reads require the owner or an accepted, unblocked friend, using the same
  database privacy helper as DNA.
- There are no authenticated direct table writes.
- The save function derives the owner from `auth.uid()`, never a client ID.
- Each category accepts zero to five unique provider identities, with
  matching media types and bounded, validated poster metadata.
- Array order is display order. Empty saved categories keep their revision.
- An advisory lock plus expected revision prevents competing windows from
  silently overwriting each other's edits.
- The UI updates only after a confirmed database response.

## DNA integration

Top 5 is also explicit positive taste evidence. It remains separate from
consumption, ratings, Favorites, completion, and engagement counts.

- A selected work contributes weight **3.0** to its media type, supplied creator,
  and up to five resolved canonical genres. This is stronger than ordinary
  tracking (1.0) plus a high rating (1.5), not a multiplier on both.
- For selected works, extraction replaces ordinary tracked/rated taste evidence
  instead of stacking it. Exact provider tuples and already-established
  server-owned canonical aliases identify overlap; titles alone never merge.
- At most five picks per category participate. Order does not change weight.
  Existing survey/behavior blending remains unchanged.
- Unsupported genre providers still contribute the known media type and creator.
  No missing genres or themes are invented.
- Removal/replacement is handled by rebuilding signals from current picks.
  Removed favorites do not become negative signals.
- Generation includes sanitized favorite titles/creators as explicit context,
  with instructions not to interpret them as consumption or expertise.
- A successful membership/metadata edit saves first, then refreshes signals and
  an existing DNA profile. Reordering skips AI generation. The UI reports
  refresh progress or a separate retryable error without undoing saved picks.
- No first DNA profile is generated through Top 5; onboarding stays separate.
- Favorite/identity read failures abort extraction before existing signals are
  deleted. Refresh callbacks are ignored after leaving that profile.

### Release boundary

These source changes do **not** activate themselves on hosted Supabase.
The backend release requires separate explicit approval. Release
`generate-dna-profile-v2` **before** `extract-dna-signals`, checking the live
baseline for unrelated differences first. The extraction capability flag
unlocks the frontend refresh sequence, so the generator must already support it.
No new migration, data backfill, bulk profile regeneration, or web deployment
is part of this connection.

Before that backend release, picks still save normally and the refresh UI
explicitly reports that Top 5 DNA updates are not available.

## Local verification

```sh
npx tsx --test client/src/lib/profile-top-five.test.ts client/src/components/profile-top-five.test.ts client/src/components/profile-top-five-picker.test.ts client/src/lib/top-five-dna-refresh.test.ts supabase/functions/_shared/top-five-dna.test.ts supabase/functions/_shared/top-five-dna-handlers.test.ts
node --test scripts/tests/profile-top-five-database.test.mjs
```

The database test starts an isolated temporary PostgreSQL cluster using the
installed `initdb`, `pg_ctl`, and `psql` executables. It does not connect to the
application's Supabase database. It covers persistence, validation, RLS,
ownership, stale revisions, and competing category creation.
