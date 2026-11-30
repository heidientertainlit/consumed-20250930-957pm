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

## Local verification

```sh
npx tsx --test client/src/lib/profile-top-five.test.ts client/src/components/profile-top-five.test.ts
node --test scripts/tests/profile-top-five-database.test.mjs
```

The database test starts an isolated temporary PostgreSQL cluster using the
installed `initdb`, `pg_ctl`, and `psql` executables. It does not connect to the
application's Supabase database. It covers persistence, validation, RLS,
ownership, stale revisions, and competing category creation.
