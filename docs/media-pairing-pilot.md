# The Hunting Wives: community suggestion pilot

## Activated expansion: all existing catalog media detail pages

The user approved expanding the same experience beyond Hunting Wives. The local
frontend now uses the community row for valid movie, TV, book, music, podcast,
and YouTube identities supported by the existing detail providers. Unknown or
invalid catalog routes retain the prior recommendation component; this does not
introduce a new game catalog or provider. Guest behavior remains unchanged.

The white picker stays search-and-Add only, with no privacy categories or
explanation. A confirmed addition closes the picker and briefly shows “Added!”
with the existing Consumed face over the source page. Failed requests keep the
picker open without a success message. Two original automatic slots remain,
followed by distinct community posters and the suggestion card.

**The user explicitly approved and the expansion was applied to hosted Supabase.**
Only `supabase/migrations/20261205010000_media_pairing_all_media.sql` was applied,
then only `media-pairing-suggestions` was deployed. Do not reapply the migration.
No whole-history push, Git operation, or app deployment was performed.

Post-deployment verification confirmed active function version 3 and matched
all seven runtime source modules to the tested local implementation. All 186
other functions remained unchanged. Both existing contributions and all
submission counters were unchanged by the migration. Owner-only RLS, service-only
RPC grants, source-specific indexes, and exact deployed SQL bodies were verified.
Anonymous and invalid-token requests returned HTTP 401. No live test contribution
was inserted; signed-in production publication remains unverified. Release
evidence is under `generated-artifacts/media-pairing-all-media-release/`.

The migration keeps the existing tables and contributions, expands
source-column constraints, scopes known-target uniqueness to each source page,
and adds indexed source-specific reads. It creates service-only
`save_media_pairing(...)` and `get_media_pairing_community(type,source,id)`.
Legacy pilot RPCs remain compatible and cannot affect other source pages.
Owner-only RLS and direct-client write restrictions are unchanged.

Every request carries a validated source identity; successful writes use
server-verified source and target metadata. Exact self-pairings and known
canonical self-aliases are rejected. Reads, removal, duplicate checks and target
aggregation are scoped by source type/provider/ID, not title strings. Verified
source canonical IDs are retained for analysis, but different provider source
pages are not automatically merged. Target aliases still deduplicate within a
source page. Account-wide limits remain 20 new contributions/day and 100 active,
not 20/100 per page. Prior private rows are not automatically published.

Movie/TV source and target publication use the existing safety policy. Source
verification adds a catalog request on new contributions; no automatic
recommendation generator, search ranking, ratings, tracking, DNA, or Top 5
storage behavior changed.

Local verification: TypeScript, all 812 unit tests, disposable PostgreSQL over
both existing migrations plus the new expansion, and controlled browser flows
at 320/390/768px passed. Browser checks cover all six supported media types,
Google Books/Open Library routes, source navigation isolation, confirmed
publication/reload/removal, white styling, and Added! dismissal. This is not a
live signed-in or installed-native verification.

## Original pilot scope

Only `/media/tv/tmdb/244447` opts in. Other media pages keep their existing
“More like this” experience. The pilot shows the first two available automatic
recommendation slots in generator order and a “Suggest a similar title” poster card
under “More from the Consumed Community.”

## Activated update: immediately visible community posters

The requested next version appends newly published community posters after the
two automatic slots and before the suggestion card. It is still Hunting Wives
only. Own successful publish/removal responses include a fresh shared-media
snapshot, so the row updates without waiting for another page load.

**The user explicitly approved and this update was applied to hosted Supabase.**
Only `supabase/migrations/20261203170000_media_pairing_public_pilot.sql` was
applied, then only `media-pairing-suggestions` was redeployed. Do not reapply
either migration.

Post-deployment verification confirmed active function version 2 and matched all
seven runtime source modules to the tested local implementation. All 186 other
functions were unchanged. Owner-only RLS and service-only RPC execution were
verified; anonymous and invalid-token requests returned HTTP 401. The one
existing private contribution remained private, with zero public contributions
at verification. No test contribution was inserted. Real signed-in publication
and installed-native behavior have not been verified. Evidence is under
`generated-artifacts/media-pairing-shared-release/`.

The additive migration preserves existing private rows. A previously private
choice becomes shared only if its owner explicitly selects it again.
Legacy `submit` calls remain private; new clients
use the distinct `publish` action, which fails on an older server rather than
falsely confirming publication.

The shared action requires the same authenticated human-account check as saving.
It returns only media title, type, cover, provider identity, and verified work
aliases/canonical identity—not submission IDs, user IDs, names, or private
records. Raw-table RLS remains owner-only. Both new RPCs are service-only.

The bounded projection examines up to the 1,000 most recent public contributions,
returns at most 40 distinct works, and includes at most 50 verified aliases per
work. The frontend merges by exact provider identity or verified work aliases,
never fuzzy title matching. Removing one contribution does not remove a title
still supported by another contributor.

Publishing movie/TV titles reuses the existing cached catalog-video safety gate.
Uncertain or failed checks cannot publish. This can add model cost and first-save
latency on a cold function; it does not change search or the safety policy.
Title/artwork metadata comes from server-side provider verification, never a
client-supplied snapshot. Other media use the existing provider verification.

Controlled browser checks cover immediate poster appearance, reload persistence,
cross-media choices, known-alias dedupe against automatic cards, private legacy
promotion, removal, own/shared read failures, unchanged other pages, generation
placeholders, and a late initial read arriving after publication. These are not
live signed-in save or installed-native verification.

The existing generator, polling, caches and fallback remain unchanged. Showing
two slots does **not** reduce generation work, improve its latency, or repair
recommendation quality.

The picker uses the existing media search with type filters. Selection submits
directly; there is no reason field, follow-up, points, tracking update, DNA
update, approval process, email, or automatic model learning. The original
private version creates no public poster; the activated update above adds that
behavior only for explicit publish actions. Successful writes get inline
confirmation. Failed or unavailable requests never show a false success.
The plus is usable while automatic picks load.

## Original private-pilot hosted activation

The user approved applying the pilot migration and deploying only
`media-pairing-suggestions`. Both actions were completed on the hosted project
`mahpgcogwpawvviapqza`.

Post-deployment checks confirmed the function is active, all 186 pre-existing
functions remained unchanged, both new tables have RLS enabled, the owner-read
policy is present, client writes and direct RPC calls are denied, and the hosted
RPC source matches the approved migration. Requests without a valid session
return HTTP 401. No test contribution was inserted; a real signed-in save has
not been verified.

The frontend changes remain local for the user's normal manual Git release.
The pilot is not expanded to any other media page.

## Release scope — never automatically applied

1. Apply **only** `supabase/migrations/20261203150000_media_pairing_hunting_wives_pilot.sql`
   after separate approval. It creates:
   - `public.media_pairing_suggestions`: one private directional contribution per
     authenticated human account and source-target provider tuple.
   - `public.media_pairing_submission_limits`: private daily abuse counters.
   - `public.submit_media_pairing_pilot(...)`: service-role-only insertion RPC.
2. After separate deployment approval:

   ```sh
   npx supabase functions deploy media-pairing-suggestions --project-ref mahpgcogwpawvviapqza --use-api
   ```

Do not run a whole-history database push: the project's migration history is
known to drift. Applying the migration must execute only that reviewed SQL file,
inside its transaction, against the correct project. Do not deploy other Edge
Functions. No existing recommendation rows, profile data or catalog records are
updated or deleted by the migration. Live user submissions become possible
after activation; hosted end-to-end saving is not certified by local fixtures.

The endpoint configuration disables the legacy gateway JWT check because the
handler verifies the supplied session with Supabase Auth and checks the
authoritative account itself. Authentication failures, account errors and
personas are rejected before data access or provider requests.

## Storage and protection

Each contribution has source and target titles/types/provider IDs, contributor
ID, server timestamp, and the interaction version. Titles are readable snapshots
for inspection, not identity keys. The source is fixed to The Hunting Wives.
Target identity/type and title are verified through existing catalog adapters;
client-supplied titles, actor IDs and timestamps are never trusted. This performs
provider reads, not model calls or shared-search enrichment.

Exact existing verified canonical aliases are linked when available; the pilot
does not create catalog records or merge titles. Neither direction reversal nor
an explanation for similarity is inferred.

Contributors can read their own records, not other people's. Client roles cannot
insert or delete directly or call the write RPC. The endpoint scopes every list
and removal to the authenticated account. Authorized project administrators can
inspect submissions through Supabase. Public aggregate counts are not provided.

Writes are serialized per account and constrained for duplicate/concurrent
retries. Limits: 20 successful new submissions per UTC day, 100 active
submissions per account. Removing a submission does not reset its daily counter.
Auth-account or app-account deletion cascades through submissions and counters.
Own removal is available in the picker.

## Read-only inspection after activation

In Supabase Table Editor, open `public.media_pairing_suggestions`, or run:

```sql
select created_at, source_title, source_media_type,
       suggested_title, suggested_media_type,
       suggested_external_source, suggested_external_id, user_id
from public.media_pairing_suggestions
order by created_at desc
limit 100;
```

Independent support can later be inspected without changing recommendations:

```sql
select source_title, suggested_media_type,
       suggested_external_source, suggested_external_id,
       min(suggested_title) as suggested_title,
       count(distinct user_id) as contributors
from public.media_pairing_suggestions
group by source_title, suggested_media_type,
         suggested_external_source, suggested_external_id
order by contributors desc, suggested_title
limit 100;
```

## Local verification

```sh
npm run check -- --pretty false
npm test
bash scripts/test-media-pairing-local.sh
npx tsx scripts/check-media-pairing-pilot.mjs
```

The PostgreSQL script starts an isolated Unix-socket database and does not use
project database URLs or secrets. It applies the actual migration to a controlled
fixture schema and verifies permissions, account cleanup, daily limits and
concurrent idempotency.

The browser script bundles the real contribution UI, request helper and handler,
with controlled auth/search/catalog/storage transport, at 320/390/768px. It
checks submit/remove/retry/error behavior, private cross-media submissions,
poster Add actions, unchanged nonpilot cards and plus availability while
generation is pending. Images are written only under ignored generated assets.
These checks do not certify hosted saving, the full signed-in media-detail page,
or an installed native keyboard.
