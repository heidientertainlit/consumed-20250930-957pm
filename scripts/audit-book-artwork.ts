/**
 * Read-only hosted-Supabase inventory. No UPDATE/INSERT, action endpoints, or repair mode.
 * Run: npx tsx scripts/audit-book-artwork.ts
 * Private row-level evidence stays in ignored generated-artifacts, never in the public report.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { inspectProviderBookImage, providerImageUrl } from "../supabase/functions/_shared/book-artwork-validation";
import { resolveBookCover } from "../supabase/functions/_shared/book-cover-quality";

const PROJECT = "mahpgcogwpawvviapqza";
const OUTPUT = "generated-artifacts/book-artwork-audit";
const imageKeys = ["image", "image_url", "imageUrl", "poster_url", "posterUrl", "artwork", "thumbnail",
  "smallThumbnail", "media_image_url", "media_image", "media_poster", "suggested_poster_url", "images"];
const bookSources = ["googlebooks", "google_books", "openlibrary", "open_library"];
const typed = ["media_type", "type", "mediaType", "suggested_media_type"];
const sourceKeys = ["external_source", "media_external_source", "externalSource", "source", "suggested_external_source"];
const identityKeys = [
  "id", "user_id", "media_type", "type", "title", "media_title", "creator", "media_creator",
  "external_id", "external_source", "media_external_id", "media_external_source", "canonical_media_id",
  "suggested_title", "suggested_media_type", "suggested_external_id", "suggested_external_source",
  "suggested_canonical_media_id", "cache_key", "kind", "revision", "persona_conversation_id",
];
const structuredStores = new Set([
  "profile_top_fives", "user_recommendations", "cached_recommendations", "media_similarity_entries",
  "trending_content_cache", "canonical_media", "media_provider_aliases", "media_fingerprints", "binge_battles",
]);
const protectedTable = (name: string) =>
  /^(dna_|user_dna|entertainment_dna|persona_|scheduled_|admin_|room_|notifications$|user_activity$)/.test(name);
const quote = (value: string) => {
  if (!/^[a-z][a-z0-9_]*$/.test(value)) throw new Error("Unsafe audit identifier");
  return `"${value}"`;
};
type Reference = {
  table: string; key: Record<string, unknown>; path: (string | number)[];
  image_url: string; title: string; creator: string; source: string; external_id: string;
  protected: boolean; revision?: number; classification?: string; proposed_image_url?: string;
};

export function collectBookArtwork(
  value: any, inherited: Record<string, any>, path: (string | number)[],
  emit: (image: string, context: Record<string, any>, path: (string | number)[]) => void, depth = 0,
) {
  if (depth > 24) throw new Error("Artwork JSON exceeds audited depth; inventory incomplete");
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((child, i) => collectBookArtwork(child, inherited, [...path, i], emit, depth + 1));
    return;
  }
  const context = { ...inherited, ...value };
  // A nested recommendation's own identity overrides an enclosing source title.
  const ownType = typed.find(key => Object.hasOwn(value, key));
  const ownSource = sourceKeys.find(key => Object.hasOwn(value, key));
  if (ownType) context.media_type = value[ownType];
  if (ownSource) context.media_external_source = value[ownSource];
  if (Object.hasOwn(value, "external_id")) context.media_external_id = value.external_id;
  if (Object.hasOwn(value, "externalId")) context.media_external_id = value.externalId;
  if (Object.hasOwn(value, "title")) context.media_title = value.title;
  const book = typed.some(key => /^books?$/i.test(String(context[key] || ""))) ||
    sourceKeys.some(key => bookSources.includes(context[key]));
  for (const [key, child] of Object.entries(value)) {
    if (imageKeys.includes(key) && typeof child === "string" &&
        (book || providerImageUrl(child))) emit(child, context, [...path, key]);
    else if (child && typeof child === "object") collectBookArtwork(child, context, [...path, key], emit, depth + 1);
  }
}

export async function readAuditSql(query: string, fetcher: typeof fetch = fetch): Promise<any[]> {
  if (!/^select\b/i.test(query.trim()) || /;\s*\S/.test(query)) throw new Error("Audit accepts one SELECT only");
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) throw new Error("SUPABASE_ACCESS_TOKEN is required; never pass credentials as arguments");
  const response = await fetcher(`https://api.supabase.com/v1/projects/${PROJECT}/database/query`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, read_only: true }), signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) throw new Error(`Read-only management query failed: HTTP ${response.status}`);
  const body = await response.json();
  if (!Array.isArray(body)) throw new Error("Unexpected read-only query result");
  return body;
}

export async function readArtworkSafetyMetadata(tableNames: string[]) {
  const names = [...new Set(tableNames)].map(name => { quote(name); return `'${name}'`; }).join(",");
  const triggers = await readAuditSql(`select c.relname as table_name,t.tgname,t.tgtype,t.tgenabled,
    p.proname as function_name,(t.tgqual is not null) as has_when_clause,
    array(select a.attname from pg_attribute a where a.attrelid=c.oid
      and a.attnum=any(t.tgattr::smallint[]) order by a.attnum) as update_columns,
    (p.prosrc ~* '(net[.]|http_|pg_net|dblink)') as calls_network,
    (p.prosrc ~* '(extract.dna|generate.dna|dna_signal)') as mentions_dna_refresh,
    (p.prosrc ~* 'exception[[:space:]]+when[[:space:]]+others') as catches_errors
    from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
    join pg_proc p on p.oid=t.tgfoid where n.nspname='public' and not t.tgisinternal
    and c.relname in (${names || "''"}) order by c.relname,t.tgname`);
  const noPrimaryKey = await readAuditSql(`select c.table_name,array_agg(c.column_name order by c.ordinal_position) as columns
    from information_schema.columns c join information_schema.tables t on t.table_schema=c.table_schema and t.table_name=c.table_name
    where c.table_schema='public' and t.table_type='BASE TABLE'
    and (c.data_type in ('json','jsonb') or c.column_name ~ '(image|poster|cover|artwork)')
    and not exists(select 1 from pg_index i join pg_class r on r.oid=i.indrelid
      join pg_namespace n on n.oid=r.relnamespace
      where n.nspname=c.table_schema and r.relname=c.table_name and i.indisprimary)
    group by c.table_name order by c.table_name`);
  return { triggers, noPrimaryKey, read_only: true };
}

export async function runBookArtworkAudit() {
  if (process.argv.some(arg => /--(apply|repair|write|deploy)/.test(arg))) throw new Error("This audit has no write mode");
  await mkdir(OUTPUT, { recursive: true });
  const started = new Date().toISOString();
  const columns = await readAuditSql(`select c.table_name,c.column_name,c.data_type
    from information_schema.columns c join information_schema.tables t
    on t.table_schema=c.table_schema and t.table_name=c.table_name
    where c.table_schema='public' and t.table_type='BASE TABLE' order by c.table_name,c.ordinal_position`);
  // information_schema constraints can be hidden from the management query role.
  const primaryKeys = await readAuditSql(`select c.relname as table_name,a.attname as column_name
    from pg_index i join pg_class c on c.oid=i.indrelid join pg_namespace n on n.oid=c.relnamespace
    cross join lateral unnest(i.indkey) with ordinality as k(attnum,position)
    join pg_attribute a on a.attrelid=c.oid and a.attnum=k.attnum
    where n.nspname='public' and i.indisprimary order by c.relname,k.position`);
  if (!columns.length || !primaryKeys.length) throw new Error("Schema inventory unavailable; refusing an empty audit");
  const tables = new Map<string, { name: string; data_type: string }[]>();
  for (const column of columns) {
    const fields = tables.get(column.table_name) || [];
    fields.push({ name: column.column_name, data_type: column.data_type }); tables.set(column.table_name, fields);
  }
  const references: Reference[] = [];
  const coverage: any[] = [];
  for (const [table, fields] of tables) {
    const names = fields.map(f => f.name);
    const keys = primaryKeys.filter(k => k.table_name === table).map(k => k.column_name);
    if (!keys.length) continue;
    const imageColumns = fields.filter(f => imageKeys.includes(f.name) && /text|character/.test(f.data_type)).map(f => f.name);
    const jsonColumns = fields.filter(f => /json/.test(f.data_type)).map(f => f.name);
    if (!imageColumns.length && !jsonColumns.length) continue;
    const selected = [...new Set([...keys, ...identityKeys.filter(k => names.includes(k))])];
    const conditions = [
      ...typed.filter(k => names.includes(k)).map(k => `lower(${quote(k)}::text) in ('book','books')`),
      ...sourceKeys.filter(k => names.includes(k)).map(k => `${quote(k)}::text in ('googlebooks','google_books','openlibrary','open_library')`),
      ...imageColumns.map(k => `(${quote(k)} like '%books.google.com/books/content%' or ${quote(k)} like '%covers.openlibrary.org/%')`),
    ];
    const remember = (row: any, path: (string | number)[], image: string, context: any, protectedRef = false) => {
      // A book URL with explicit conflicting media type is evidence to review, never a repair candidate.
      const type = typed.map(k => context[k]).find(Boolean);
      references.push({
        table, key: Object.fromEntries(keys.map(k => [k, row[k]])), path, image_url: image,
        title: context.suggested_title || context.media_title || context.title || "",
        creator: context.media_creator || context.creator || "",
        source: context.suggested_external_source || context.media_external_source || context.external_source || context.externalSource || "",
        external_id: context.suggested_external_id || context.media_external_id || context.external_id || context.externalId || "",
        protected: protectedRef || protectedTable(table) || !!row.persona_conversation_id ||
          (!!type && !/^books?$/i.test(String(type))),
        ...(row.revision != null ? { revision: row.revision } : {}),
      });
    };
    let rowCount = 0;
    const order = keys.map(quote).join(",");
    if (imageColumns.length && conditions.length) {
      for (let offset = 0; ; offset += 200) {
        const rows = await readAuditSql(`select ${[...selected, ...imageColumns].map(quote).join(",")}
          from public.${quote(table)} where ${conditions.join(" or ")} order by ${order} limit 200 offset ${offset}`);
        rowCount += rows.length;
        for (const row of rows) for (const field of imageColumns) remember(row, [field], row[field] || "", row);
        if (rows.length < 200) break;
      }
    }
    for (const field of jsonColumns) {
      const operational = structuredStores.has(table) && !protectedTable(table);
      // For history/conversations/DNA, retrieve only image leaves, never text or full payloads.
      const projection = operational ? quote(field) : `(${imageKeys
        .filter(k => k !== "images").map(k =>
          `jsonb_path_query_array(${quote(field)}::jsonb,'$.**.${k}')`).join(" || ")}) as image_leaves`;
      const exists = imageKeys.filter(k => k !== "images").map(k =>
        `jsonb_path_exists(${quote(field)}::jsonb,'$.**.${k}')`).join(" or ");
      for (let offset = 0; ; offset += 100) {
        const rows = await readAuditSql(`select ${selected.map(quote).join(",")},${projection}
          from public.${quote(table)} where ${quote(field)} is not null and (${exists})
          order by ${order} limit 100 offset ${offset}`);
        for (const row of rows) {
          if (operational) collectBookArtwork(row[field], row, [field], (image, context, path) =>
            remember(row, path, image, context));
          else {
            for (const image of [...new Set((row.image_leaves || []).flat(8))]) {
              if (typeof image === "string" && providerImageUrl(image)) {
                remember(row, [field, "**", "image-reference"], image, row, true);
              }
            }
          }
        }
        if (rows.length < 100) break;
      }
    }
    coverage.push({ table, direct_book_rows: rowCount, image_columns: imageColumns, json_columns: jsonColumns,
      references: references.filter(r => r.table === table).length, protected: protectedTable(table) });
  }
  await writeFile(`${OUTPUT}/inventory.json`, JSON.stringify({ started, coverage, references }, null, 2));
  const safety = await readArtworkSafetyMetadata(coverage.map(row => row.table));
  await writeFile(`${OUTPUT}/safety-metadata.json`, JSON.stringify(safety, null, 2));
  console.log(`Inventory: ${references.length} image references; classifying deduplicated provider URLs.`);
  const unique = [...new Set(references.map(ref => ref.image_url).filter(Boolean))];
  const statuses = new Map<string, string>();
  let next = 0, nextIsbnCover = 0;
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (next < unique.length) {
      const url = unique[next++];
      if (!providerImageUrl(url)) { statuses.set(url, "external-unverified"); continue; }
      // Public ISBN cover rate limit: <=100 / 5 minutes. ID-based covers are separate.
      if (url.includes("covers.openlibrary.org/b/isbn/")) {
        const slot = Math.max(nextIsbnCover, Date.now()); nextIsbnCover = slot + 3100;
        if (slot > Date.now()) await new Promise(resolve => setTimeout(resolve, slot - Date.now()));
      }
      const state = await inspectProviderBookImage(url, (input, init) => fetch(input, {
        ...init, signal: AbortSignal.timeout(8000),
      }));
      statuses.set(url, state === "image" ? "image-response-not-edition-proof" : state);
      if (statuses.size % 50 === 0) console.log(`Classified ${statuses.size} distinct image URLs.`);
    }
  }));
  for (const reference of references) {
    reference.classification = reference.image_url ? statuses.get(reference.image_url) : "empty";
  }
  // Candidate generation is bounded and uses the same runtime resolver, not a second matcher.
  const candidateKeys = new Set<string>();
  for (const ref of references) {
    if (ref.protected || !["placeholder", "missing"].includes(ref.classification || "") ||
        !bookSources.includes(ref.source) || !ref.external_id) continue;
    const key = `${ref.source}:${ref.external_id}:${ref.image_url}`;
    if (candidateKeys.has(key) || candidateKeys.size >= 12) continue;
    candidateKeys.add(key);
    const result = await resolveBookCover({
      media_type: "book", external_source: ref.source, external_id: ref.external_id,
      title: ref.title, creator: ref.creator, image_url: ref.image_url,
    }, { mode: "missing", googleBooksKey: process.env.GOOGLE_BOOKS_API_KEY, budgetMs: 5000 });
    if (result.cover_status === "replaced" && result.image_url) {
      for (const match of references) if (!match.protected && match.source === ref.source &&
        match.external_id === ref.external_id && match.image_url === ref.image_url) {
        match.proposed_image_url = result.image_url;
      }
    }
    await new Promise(resolve => setTimeout(resolve, 1100));
  }
  const manifest = references.filter(ref => ref.proposed_image_url).map(ref => ({
    table: ref.table, key: ref.key, path: ref.path, old_image_url: ref.image_url,
    new_image_url: ref.proposed_image_url, source: ref.source, external_id: ref.external_id,
    ...(ref.revision != null ? { expected_revision: ref.revision } : {}),
    approved: false, protected_fields_must_remain_unchanged: true,
  }));
  const byStatus: Record<string, number> = {}, byTable: Record<string, any> = {};
  for (const ref of references) {
    byStatus[ref.classification!] = (byStatus[ref.classification!] || 0) + 1;
    const table = byTable[ref.table] ||= { references: 0, placeholders: 0, proposed: 0 };
    table.references++; if (ref.classification === "placeholder") table.placeholders++;
    if (ref.proposed_image_url) table.proposed++;
  }
  const summary = {
    started, finished: new Date().toISOString(), project: PROJECT, read_only: true,
    references: references.length, unique_image_urls: unique.length, byStatus, byTable,
    protected_references: references.filter(ref => ref.protected).length,
    candidate_identities_examined: candidateKeys.size, proposed_image_edits: manifest.length,
    writes_executed: 0, application_approved: false,
    limitations: [
      "Provider defaults are a bounded known-fingerprint set, not an exhaustive recognizer.",
      "An image response alone does not prove the right work/edition or attractive jacket artwork.",
      "External hosts, timeouts, identity conflicts, and protected history are not auto-repaired.",
      "This is a paginated live inventory, not a locked snapshot; recheck all original values before any approved update.",
      "At most twelve confirmed-bad provider identities are examined for replacement; empty/imported rows are inventoried, not bulk-enriched.",
      "Technical revision/timestamp changes and trigger effects require isolated validation and explicit approval before repair.",
    ],
  };
  await writeFile(`${OUTPUT}/results.json`, JSON.stringify({ ...summary, coverage, references }, null, 2));
  await writeFile(`${OUTPUT}/proposed-image-edits.json`, JSON.stringify(manifest, null, 2));
  await writeFile(`${OUTPUT}/summary.json`, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runBookArtworkAudit().catch(error => { console.error(error.message); process.exitCode = 1; });
}
