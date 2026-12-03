# The Hunting Wives: private suggestion pilot

## Scope

Only `/media/tv/tmdb/244447` opts in. Other media pages keep their existing
“More like this” experience. The pilot shows the first two available automatic
recommendation slots in generator order and a “Suggest a similar title” poster card
under “More from the Consumed Community.”

The existing generator, polling, caches and fallback remain unchanged. Showing
two slots does **not** reduce generation work, improve its latency, or repair
recommendation quality.

The picker uses the existing media search with type filters. Selection submits
directly; there is no reason field, follow-up, points, tracking update, DNA
update, public poster, approval process, email, or automatic model learning.
Successful writes get inline confirmation. Failed or unavailable requests never
show a false success. The plus is usable while automatic picks load.

## Hosted activation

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
