/**
 * Opt-in browser proof using captured public provider evidence, never app data.
 * Run: npx tsx scripts/check-book-placeholder-posters.ts [--live-provider] [--refresh-evidence] [--title-fallback]
 * Requires the existing ignored book-cover-investigation and audit evidence.
 * Normal tests/builds do not depend on these investigation files.
 */
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import ts from "typescript";
import { build } from "esbuild";
import { chromium } from "playwright";
import { resolveBookCover } from "../supabase/functions/_shared/book-cover-quality";
import { googleBookEdition, isBookSource, isBookType } from "../supabase/functions/_shared/book-cover-candidates";
import { inspectBookImageBytes } from "../supabase/functions/_shared/book-artwork-validation";
import { googlePosterReference } from "../client/src/lib/book-artwork";

const evidence = "generated-artifacts/book-cover-investigation";
const unavailableCheck = process.argv.includes("--unavailable-check");
const titleFallback = process.argv.includes("--title-fallback") || unavailableCheck;
const output = unavailableCheck ? "generated-artifacts/book-title-unavailable-demo" :
  titleFallback ? "generated-artifacts/book-title-fallback-demo" :
  process.argv.includes("--regression") ? "generated-artifacts/book-recovery-regression-demo" :
    "generated-artifacts/book-placeholder-demo";
const liveProviders = process.argv.includes("--live-provider");
assert.ok(!(titleFallback && liveProviders), "The unresolved proof replays the captured real Faking Christmas responses");
if (liveProviders) assert.ok(process.env.GOOGLE_BOOKS_API_KEY, "The configured server-side Google credential is required");
await mkdir(output, { recursive: true });
const unresolvedTrace = titleFallback ? JSON.parse(await readFile(
  "generated-artifacts/faking-christmas-investigation/actual-resolver-trace.json", "utf8")) : null;
const original = titleFallback ? unresolvedTrace.requests.find((r: any) => r.body?.id === "19CIzwEACAAJ").body :
  JSON.parse(await readFile(`${evidence}/this-book-volume.json`, "utf8"));
const alternate = JSON.parse(await readFile(`${evidence}/this-book-google-alternate-volume.json`, "utf8"));
const audit = JSON.parse(await readFile("generated-artifacts/book-artwork-audit/results.json", "utf8"));
const confirmed = audit.references.filter((ref: any) => ref.classification === "placeholder");
assert.equal(confirmed.length, 27);
assert.ok(confirmed.every((ref: any) => googlePosterReference(ref.image_url)));
const oldImage = confirmed.find((ref: any) => ref.external_id === original.id).image_url;
const newImage = alternate.volumeInfo.imageLinks.thumbnail.replace(/^http:/, "https:");
let oldBytes = await readFile(`${evidence}/this-book-saved-cover.png`);
let newBytes = await readFile(`${evidence}/this-book-google-real-cover.jpg`);
const fresh: Array<Record<string, unknown>> = process.argv.includes("--refresh-evidence") ? [] :
  JSON.parse(await readFile(`${output}/fresh-provider-checks.json`, "utf8").catch(() => '{"checks":[]}')).checks;
if (process.argv.includes("--refresh-evidence")) {
  // One metadata request, not eleven repeated requests against an unavailable provider.
  for (const [name, url] of [
    ["original-metadata", `https://www.googleapis.com/books/v1/volumes/${original.id}`],
    ["placeholder-image", oldImage], ["alternate-image", newImage],
  ]) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      const bytes = new Uint8Array(await response.arrayBuffer());
      const state = name.endsWith("image") && response.ok ? await inspectBookImageBytes(bytes) : undefined;
      fresh.push({ name, status: response.status, bytes: bytes.length, imageState: state });
      if (name === "placeholder-image" && state === "placeholder") oldBytes = Buffer.from(bytes);
      if (name === "alternate-image" && state === "image") newBytes = Buffer.from(bytes);
    } catch { fresh.push({ name, status: "unavailable" }); }
  }
}
assert.equal(await inspectBookImageBytes(oldBytes), "placeholder");
assert.equal(await inspectBookImageBytes(newBytes), "image");
if (process.argv.includes("--refresh-evidence")) await writeFile(`${output}/fresh-provider-checks.json`,
  JSON.stringify({ checkedAt: new Date().toISOString(), checks: fresh }, null, 2));
await writeFile(`${output}/placeholder.png`, oldBytes);
await writeFile(`${output}/recovered-cover.jpg`, newBytes);
const providerTrace: Array<Record<string, unknown>> = [];
const fetcher: typeof fetch = async (input, init) => {
  const url = new URL(String(input));
  if (titleFallback) {
    if (url.hostname === "books.google.com") return new Response(new Uint8Array(oldBytes), {
      headers: { "content-type": "image/png" },
    });
    const comparable = (value: string) => {
      const u = new URL(value);
      u.searchParams.delete("key");
      u.searchParams.sort();
      return `${u.origin}${u.pathname}?${u.searchParams}`;
    };
    const capture = unresolvedTrace.requests.find((r: any) =>
      r.body && comparable(r.url) === comparable(String(url)));
    assert.ok(capture, "All Faking Christmas lookups must use captured actual responses");
    providerTrace.push({ host: url.hostname, status: capture.status, kind: "captured-faking-christmas-metadata" });
    return Response.json(capture.body, { status: capture.status });
  }
  if (liveProviders) {
    const response = await fetch(input, init);
    providerTrace.push({ host: url.hostname, status: response.status,
      kind: url.hostname === "www.googleapis.com" ? "live-catalog-metadata" : "live-image-or-library" });
    return response;
  }
  if (url.hostname === "books.google.com") {
    const replacement = url.searchParams.get("id") === alternate.id;
    providerTrace.push({ kind: replacement ? "verified-alternate-image" : "confirmed-default-image" });
    return new Response(new Uint8Array(replacement ? newBytes : oldBytes), {
      headers: { "content-type": replacement ? "image/jpeg" : "image/png" },
    });
  }
  if (url.hostname === "www.googleapis.com" && url.pathname.endsWith(`/${original.id}`)) {
    providerTrace.push({ kind: "original-metadata", evidence: "captured-real-provider-response" });
    return Response.json(original);
  }
  if (url.hostname === "www.googleapis.com" && url.searchParams.get("q")?.includes("intitle:")) {
    providerTrace.push({ kind: "alternate-metadata", evidence: "captured-real-provider-response" });
    return Response.json({ items: [alternate] });
  }
  // Do not invent a successful exact-ISBN response or claim catalog absence.
  providerTrace.push({ kind: "uncaptured-provider-request", response: 503 });
  return new Response(null, { status: 503 });
};
const cacheEntries = new Map<string, any>();
const cache = { get: (key: string) => cacheEntries.get(key), set: (key: string, value: any) => { cacheEntries.set(key, value); } };
let metadataHandler!: (request: Request) => Promise<Response>;
let prohibitedDatabaseCalls = 0;
const handlerSource = await readFile("supabase/functions/get-media-details/index.ts", "utf8");
const parsed = ts.createSourceFile("metadata.ts", handlerSource, ts.ScriptTarget.Latest, true);
const imports = parsed.statements.filter(ts.isImportDeclaration).map(node => node.getText(parsed));
const handlerJs = ts.transpileModule(imports.reduce((text, declaration) => text.replace(declaration, ""), handlerSource), {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;
new Function("Deno", "resolveBookCover", "googleBookEdition", "isBookType", "isBookSource", "createClient", handlerJs)(
  { serve(fn: typeof metadataHandler) { metadataHandler = fn; }, env: { get: (name: string) =>
    liveProviders && name === "GOOGLE_BOOKS_API_KEY" ? process.env.GOOGLE_BOOKS_API_KEY : undefined } },
  (book: any, options: any) => resolveBookCover(book, { ...options, fetcher, cache }),
  googleBookEdition, isBookType, isBookSource,
  () => { prohibitedDatabaseCalls++; throw new Error("No app database access is allowed in this proof"); },
);

// Extract the actual rated-feed poster element, not a separately recreated image.
const feedSource = await readFile("client/src/pages/feed.tsx", "utf8");
const feedAst = ts.createSourceFile("feed.tsx", feedSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let feedPoster = "";
function findPoster(node: ts.Node) {
  if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(feedAst) === "BookArtworkImage") {
    const text = node.getText(feedAst);
    if (text.includes("src={post.mediaImage!}")) feedPoster = text;
  }
  node.forEachChild(findPoster);
}
findPoster(feedAst);
assert.ok(feedPoster, "The real rated-feed poster must use recovery");
const navigationSource = await readFile("client/src/components/navigation.tsx", "utf8");
const navigationAst = ts.createSourceFile("navigation.tsx", navigationSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let navigationPoster = "";
function findNavigationPoster(node: ts.Node) {
  if (ts.isConditionalExpression(node) && node.condition.getText(navigationAst) === "media.type === 'book'" &&
      node.whenTrue.getText(navigationAst).includes("fallbackWhenMissing")) navigationPoster = node.getText(navigationAst);
  node.forEachChild(findNavigationPoster);
}
findNavigationPoster(navigationAst);
assert.ok(navigationPoster, "The real top-navigation search must handle coverless books");
const composerSource = await readFile("client/src/components/feed-composer-bar.tsx", "utf8");
const composerAst = ts.createSourceFile("composer.tsx", composerSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const addRow = composerAst.statements.filter(node => ts.isFunctionDeclaration(node) &&
  ["MediaRow", "typeLabel", "inferSeries", "mediaDetailPath"].includes(node.name?.text || ""))
  .map(node => node.getText(composerAst)).join("\n");
assert.ok(addRow.includes("function MediaRow"), "The proof must exercise the actual Add Media result row");
let release!: () => void;
const gate = new Promise<void>(resolve => { release = resolve; });
let sawRequest!: () => void;
const requested = new Promise<void>(resolve => { sawRequest = resolve; });
let metadataRequests = 0;
let searchRequests = 0;
let javascript = "";
let recoveredImage = unavailableCheck ? oldImage : newImage;
const cssFile = (await readdir("dist/public/assets")).find(name => /^index-.*\.css$/.test(name));
assert.ok(cssFile, "Build the app CSS before running the browser proof");
const css = await readFile(`dist/public/assets/${cssFile}`);
const searchResult = { title: original.volumeInfo.title, creator: original.volumeInfo.authors[0],
  type: "book", image: oldImage, poster_url: oldImage, external_source: "googlebooks", external_id: original.id };
const server = createServer(async (req, res) => {
  try {
    if (req.url === "/fixture.js") { res.setHeader("content-type", "application/javascript"); res.end(javascript); return; }
    if (req.url === "/fixture.css") { res.setHeader("content-type", "text/css"); res.end(css); return; }
    if (req.url?.startsWith("/functions/v1/media-search")) {
      searchRequests++;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ results: [searchResult] })); return;
    }
    if (req.url?.startsWith("/functions/v1/get-media-details")) {
      metadataRequests++;
      sawRequest();
      await gate;
      const response = await metadataHandler(new Request(`http://fixture.test${req.url}`));
      const body = await response.json();
      if (body.artwork_resolution_version === 1) recoveredImage = body.artwork;
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(JSON.stringify(body)); return;
    }
    if (req.url === "/movie.svg") {
      res.setHeader("content-type", "image/svg+xml");
      res.end('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="120"><rect width="80" height="120" fill="#29405c"/></svg>'); return;
    }
    res.setHeader("content-type", "text/html");
    res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"><style>
    *{box-sizing:border-box}body{margin:0;background:#f7f5fb;color:#222;font:15px system-ui}
    main{max-width:400px;margin:auto;padding:18px}h1{font-size:20px}h2{font-size:16px}
    section{background:white;border-radius:15px;padding:14px;margin:15px 0}button{border:0;background:#f1ebfc;border-radius:18px;padding:8px}
    input{width:100%;padding:12px;border:1px solid #ddd;border-radius:8px}
    [data-testid=search] img{width:55px;height:78px;object-fit:cover}
    [data-testid=search] button:has(img){display:flex;text-align:left;align-items:center;gap:12px;margin:6px 0;background:white}
    [data-testid=search] button img+div{flex:1}.feed{display:flex;gap:16px;position:relative;height:210px}
    .poster{position:relative;width:120px;height:180px;flex-shrink:0}.poster img{width:100%;height:100%;object-fit:cover}
    .proof{font-size:12px;color:#6b627b}p{line-height:1.45}.offscreen{margin-top:1600px}
    </style><div id="root"></div><script src="/fixture.js"></script>`);
  } catch (error) { res.statusCode = 500; res.end(String(error)); }
});
await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
assert.ok(address && typeof address === "object");
const origin = `http://127.0.0.1:${address.port}`;
const fixture = `
import React from "react";
import {createRoot} from "react-dom/client";
import MediaSearchPanel from "./client/src/components/media-search-panel";
import {BookArtworkImage,isBookArtworkType} from "./client/src/components/book-artwork-image";
import {Activity, Plus, Star, MessageSquarePlus, ChevronRight, Loader2} from "lucide-react";
${addRow}
const post=${JSON.stringify({ mediaImage: oldImage, mediaTitle: original.volumeInfo.title,
  mediaCreator: original.volumeInfo.authors[0], externalId: original.id })};
const mediaCreator=post.mediaCreator;
const media={type:"book",title:post.mediaTitle,creator:mediaCreator};
const posterSrc="";
window.originalPost=JSON.stringify(post);
createRoot(document.getElementById("root")).render(<main>
  <h1>Book poster recovery — local proof</h1>
   <p className="proof">Captured provider responses. Isolated services; no account or stored record was changed.</p>
  <section data-testid="search"><h2>Search results</h2>
    <MediaSearchPanel autoFocus={false} bookSeriesDiscovery="explicit" onSelect={media=>window.selected=media}/>
  </section>
  <section><h2>Existing feed poster</h2><div className="feed" data-testid="feed" data-external-id={post.externalId}>
    <div className="poster">${feedPoster}</div>
     <div><strong>{post.mediaTitle}</strong><p>by {mediaCreator}</p><p>Original saved book identity retained.</p></div>
  </div></section>
  <section data-testid="add-media-search"><h2>Add Media — no artwork URL</h2>
    <MediaRow item={{...media,image_url:""}} light onTrack={()=>{}} onRate={()=>{}} onViewDetails={()=>{}}/>
  </section>
  <section data-testid="navigation-search"><h2>Top search — no artwork URL</h2>
    <div style={{width:40,height:56}}>{${navigationPoster}}</div>
  </section>
  <section className="offscreen" data-testid="offscreen"><h2>Offscreen poster</h2>
     <BookArtworkImage src={post.mediaImage} alt="Offscreen copy" coverTitle={post.mediaTitle} coverAuthor={mediaCreator}
       data-testid="offscreen-copy" style={{width:80,height:120}}/>
    <BookArtworkImage src="/movie.svg" alt="Unrelated movie" style={{width:80,height:120}}/>
    <BookArtworkImage src="" alt="Empty field left alone"/>
  </section>
</main>);`;
const doubles: Record<string, string> = {
  "@/lib/auth": "export const useAuth=()=>({session:null});",
  "@/lib/supabase": `export const SUPABASE_URL=${JSON.stringify(origin)};export const SUPABASE_ANON_KEY="isolated-fixture";`,
  "@/components/movie-collection-search-results": "export const useMovieCollectionSearch=()=>({collections:[],isPending:false});export const MovieCollectionRow=()=>null;",
  "@/components/book-series-search-result": "export const BookSeriesSearchResult=()=>null;",
};
const bundle = await build({
  stdin: { contents: fixture, resolveDir: process.cwd(), loader: "tsx" },
  bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic",
  define: { "process.env.NODE_ENV": '"development"', "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(origin),
    "import.meta.env.VITE_SUPABASE_ANON_KEY": '"isolated-fixture"' },
  plugins: [{ name: "isolated-read-only-services", setup(api) {
    api.onResolve({ filter: /.*/ }, args => args.path in doubles ? { path: args.path, namespace: "double" } : undefined);
    api.onLoad({ filter: /.*/, namespace: "double" }, args => ({ contents: doubles[args.path], loader: "js" }));
  } }],
});
javascript = bundle.outputFiles[0].text;
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  const errors: string[] = [];
  const requests: string[] = [];
  const googleImageRequests: string[] = [];
  page.on("request", request => { const url = new URL(request.url()); requests.push(`${url.origin}${url.pathname}`); });
  await page.addInitScript(() => {
    const NativeObserver = window.IntersectionObserver;
    (window as any).observedPosters = [];
    window.IntersectionObserver = class extends NativeObserver {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        super((entries, observer) => {
          (window as any).observedPosters.push(...entries.map(entry => ({
            visible: entry.isIntersecting, top: entry.boundingClientRect.top, height: entry.boundingClientRect.height,
          })));
          callback(entries, observer);
        }, options);
      }
      observe(target: Element) {
        (window as any).observedPosters.push({ observing: target.getAttribute("src") });
        super.observe(target);
      }
    };
  });
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (unavailableCheck && url.pathname === "/functions/v1/get-media-details") {
      metadataRequests++;
      sawRequest();
      await gate;
      await route.fulfill({ status: 503, body: "Simulated unavailable check" });
      return;
    }
    if (url.hostname === "books.google.com") {
      googleImageRequests.push(url.href);
      if (liveProviders) { await route.continue(); return; }
      await route.fulfill({ body: url.searchParams.get("id") === alternate.id ? newBytes : oldBytes,
        contentType: url.searchParams.get("id") === alternate.id ? "image/jpeg" : "image/png" }); return;
    }
    assert.equal(url.origin, origin, "Browser must not contact real app services");
    await route.continue();
  });
  await page.goto(origin);
  await page.locator("input").first().fill(original.volumeInfo.title);
  await page.locator('[data-testid="search"] img').waitFor();
  await page.locator('[data-testid="feed"] img').waitFor();
  const addImage = page.locator('[data-testid="add-media-search"] img');
  await addImage.waitFor({ state: "attached" });
  assert.ok((await addImage.getAttribute("src"))?.startsWith("data:image/svg+xml"),
    "The actual Add Media row must show a title cover when its provider URL is empty");
  await page.waitForFunction(() => {
    const image = document.querySelector('[data-testid="add-media-search"] img') as HTMLImageElement;
    return image?.complete && image.naturalWidth > 0;
  });
  const navigationImage = page.locator('[data-testid="navigation-search"] img');
  await navigationImage.waitFor({ state: "attached" });
  assert.ok((await navigationImage.getAttribute("src"))?.startsWith("data:image/svg+xml"),
    "The actual top-search slot must show a title cover when its provider URL is empty");
  await page.waitForFunction(() => {
    const image = document.querySelector('[data-testid="navigation-search"] img') as HTMLImageElement;
    return image?.complete && image.naturalWidth > 0;
  });
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="feed"] img,[data-testid="search"] img')]
    .every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0));
  await Promise.race([requested, new Promise((_, reject) => setTimeout(() => reject(new Error("Visible poster did not request recovery")), 10000))])
    .catch(async error => {
      await page.screenshot({ path: `${output}/failure.png` });
      console.log("BROWSER_DIAGNOSTIC", JSON.stringify({ errors, requests,
        posters: await page.evaluate(() => (window as any).observedPosters),
        images: await page.locator("img").evaluateAll(images => images.map(image => ({
          src: image.getAttribute("src"), bounds: image.getBoundingClientRect().toJSON(),
          state: image.getAttribute("data-book-artwork"),
        }))) }));
      throw error;
    });
  assert.equal(metadataRequests, 1, "Visible copies must coalesce; offscreen/empty/movie must not request artwork");
  assert.deepEqual(googleImageRequests, [], "Unchecked Google posters must never be requested or displayed before validation");
  for (const selector of ['[data-testid="feed"] img', '[data-testid="search"] img']) {
    assert.equal(await page.locator(selector).getAttribute("data-book-artwork"), "checking");
    assert.ok((await page.locator(selector).getAttribute("src"))?.startsWith("data:image/svg+xml"));
  }
  await page.screenshot({ path: `${output}/before.png` });
  release();
  const completedState = unavailableCheck ? "unavailable" : titleFallback ? "generated" : "resolved";
  await page.waitForFunction((state) => [...document.querySelectorAll('[data-testid="feed"] img,[data-testid="search"] img')]
    .every(image => image.getAttribute("data-book-artwork") === state &&
      (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 1), completedState);
  const displayedImage = await page.locator('[data-testid="feed"] img').getAttribute("src");
  if (titleFallback) {
    assert.equal(recoveredImage, unavailableCheck ? oldImage : "",
      "Unavailable checks preserve underlying media; completed no-artwork recovery clears provider artwork");
    assert.ok(displayedImage?.startsWith("data:image/svg+xml"), "A local title cover must replace the rejected placeholder");
    assert.equal(await page.locator('[data-testid="feed"] img').getAttribute("data-book-artwork"), completedState);
    assert.equal(await page.locator('[data-testid="search"] img').getAttribute("src"), displayedImage);
    assert.match(decodeURIComponent(displayedImage), /Faking/);
    assert.match(decodeURIComponent(displayedImage), /Cindy/);
  } else {
    assert.equal(displayedImage, recoveredImage);
    assert.equal(await page.locator('[data-testid="search"] img').getAttribute("src"), recoveredImage);
  }
  await page.screenshot({ path: `${output}/after.png` });
  assert.equal(await page.locator('[data-testid="feed"]').getAttribute("data-external-id"), original.id);
  await page.locator('[data-testid="search"] button').filter({ has: page.locator("img") }).click();
  await page.waitForFunction(() => !!(window as any).selected);
  const selected = await page.evaluate(() => (window as any).selected);
  assert.equal(selected.external_id, original.id);
  assert.equal(selected.image, recoveredImage);
  assert.ok(!selected.image?.startsWith("data:"), "The generated image must never enter selected/saved media");
  assert.equal(metadataRequests, 1, "Selection reuses the display recovery; no duplicate lookup");
  assert.equal(await page.locator('[data-testid="offscreen-copy"]').getAttribute("data-book-artwork"), "checking",
    "Hidden Google posters use the safe title cover without starting recovery");
  await page.locator('[data-testid="offscreen"]').scrollIntoViewIfNeeded();
  await page.waitForFunction(({ url, state }) => {
    const image = document.querySelector('[data-testid="offscreen-copy"]');
    return image?.getAttribute("src") === url && image?.getAttribute("data-book-artwork") === state;
  }, { url: displayedImage, state: completedState });
  assert.equal(metadataRequests, 1, "Revealed copies reuse the same cached decision");
  assert.ok(googleImageRequests.every(url => new URL(url).searchParams.get("id") !== original.id),
    "The rejected Google image must never enter the browser at any stage");
  assert.equal(prohibitedDatabaseCalls, 0);
  assert.deepEqual(errors, []);
  const batch = JSON.parse(await readFile(`${output}/confirmed-edition-live-check.json`, "utf8").catch(() => "null"));
  const result = {
    mode: unavailableCheck ? "isolated-real-components-with-simulated-metadata-unavailability" :
      liveProviders ? "isolated-real-components-and-handler-with-live-provider-requests" :
      "isolated-real-components-and-handler-with-replayed-real-provider-metadata",
    earlierUnauthenticatedProbeChecks: fresh, confirmedReferencesEligible: confirmed.length,
    distinctEditionsEligible: new Set(confirmed.map((ref: any) => ref.external_id)).size,
    visuallyDemonstratedEdition: original.id, recoveredArtworkEdition: recoveredImage ? new URL(recoveredImage).searchParams.get("id") : null,
    generatedTitleFallback: titleFallback, generatedArtworkNotInSelectedMedia: !selected.image?.startsWith("data:"),
    uncheckedGoogleImageNeverRequested: true, titleCoverVisibleDuringCheck: true,
    searchPosterReplaced: true, existingFeedPosterReplaced: true, savedIdentityUnchanged: true,
    selectionReusesRecovery: true, hiddenPostersWaitForVisibility: true,
    metadataRequests, searchRequests, prohibitedDatabaseCalls, errors, googleImageRequests,
    otherEditionsRecoveryNotClaimedByThisSingleBookProof: true,
    separateConfirmedEditionCheck: batch ? { checkedAt: batch.checkedAt, counts: batch.counts } : null,
    productionWrites: 0, providerTrace,
  };
  await writeFile(`${output}/verification.json`, JSON.stringify(result, null, 2));
  const before = (await readFile(`${output}/before.png`)).toString("base64");
  const after = (await readFile(`${output}/after.png`)).toString("base64");
  if (titleFallback) {
    await writeFile(`${output}/comparison.html`, `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Standard title cover — Faking Christmas</title><style>body{font:16px/1.5 system-ui;background:#f7f5fb;color:#24202f;margin:30px auto;max-width:960px;padding:18px}.pair{display:flex;gap:20px;flex-wrap:wrap}figure{margin:0;flex:1;min-width:280px}img{width:100%;border:1px solid #ddd;border-radius:12px}</style>
    <h1>Faking Christmas — standard title cover</h1><p>The actual search component and feed poster show the safe title cover while checking and keep it when real artwork cannot be verified. ${unavailableCheck ? "Metadata service failure is simulated." : "Captured actual Google/Open Library responses are replayed."} No production or account access occurs.</p>
    <p>The selected media keeps its original ID and provider-artwork result. The generated SVG is display-only, not saved publisher artwork.</p>
    <div class="pair"><figure><figcaption>While checking — no Google placeholder flash</figcaption><img src="data:image/png;base64,${before}" alt="Safe title cover during verification"></figure>
    <figure><figcaption>After the final fallback</figcaption><img src="data:image/png;base64,${after}" alt="Title cover for Faking Christmas by Cindy Steel"></figure></div>`);
  } else {
  await writeFile(`${output}/comparison.html`, `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Google placeholder replaced — visible browser proof</title><style>
  body{font:16px/1.5 system-ui;background:#f7f5fb;color:#24202f;margin:30px auto;max-width:960px;padding:18px}
  .pair{display:flex;gap:20px;flex-wrap:wrap}figure{margin:0;flex:1;min-width:280px}img{width:100%;border:1px solid #ddd;border-radius:12px}
  h1{font-size:26px}figcaption{font-weight:700;padding:12px 0}.note{padding:18px;background:#eee5ff;border-radius:12px}
  </style><h1>Google placeholder replaced with real book artwork</h1>
  <p><strong>This Book Made Me Think of You — Libby Page</strong></p>
  <p>Both the actual shared search component and the actual feed poster element now replace the Google default.
  The original saved Google ID stays unchanged. Selecting the search result reuses the recovered image.</p>
  <p class="note">This is an isolated browser demonstration of the real local components and metadata handler.
  ${liveProviders ? "The existing resolver made live Google Books/Open Library requests using the configured server-side credential. The browser loaded real provider images." :
    "Provider metadata is replayed from real captured responses; image bodies are real provider artwork."}
  It is not a signed-in production screenshot. No user record was edited or deployed.</p>
  <div class="pair"><figure><figcaption>While checking — safe title cover</figcaption><img src="data:image/png;base64,${before}" alt="Title cover while verifying search and feed images"></figure>
  <figure><figcaption>After automatic recovery</figcaption><img src="data:image/png;base64,${after}" alt="Real cover replaces both placeholders"></figure></div>
  <p>${liveProviders ? "Live credentialed artwork recovery succeeded. Earlier unauthenticated metadata checks returned HTTP 429; that did not establish that the configured lookup was blocked." :
    `Separate provider checks: ${fresh.map(check => `${check.name}: ${check.status}`).join("; ") || "not requested"}`}</p>
  <p>All 27 previously confirmed placeholder references fit this automatic display path. Actual recovery of the other ten editions is not asserted by this one-book proof.</p>
  ${batch ? `<p><strong>Separate bounded live check of all 11 affected editions:</strong> ${batch.counts.replaced || 0} recovered;
    ${batch.counts.unresolved || 0} unresolved. This is partial coverage, not a claim that all 27 references have replacement artwork.</p>` : ""}`);
  }
  console.log(JSON.stringify(result, null, 2));
} finally {
  release();
  await browser.close();
  await new Promise<void>(resolve => server.close(() => resolve()));
}
