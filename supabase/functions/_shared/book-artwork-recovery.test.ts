import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { resolveBookCover, improveBookCovers, type CoverCache } from "./book-cover-quality";
import { googleBookEdition, sameBookEdition, cleanBookQueryTitle, isBookType, isBookSource } from "./book-cover-candidates";
import { inspectBookImageBytes, inspectProviderBookImage, GOOGLE_BOOK_DEFAULT_HASHES } from "./book-artwork-validation";

// Actual Google default returned for multiple investigated volumes, not a canned HTTP error.
const defaultImage = Uint8Array.from(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAIAAAACqCAAAAABAYhhHAAAACXBIWXMAAABIAAAASABGyWs+AAAACXZwQWcAAACAAAAAqgBf" +
  "iv2yAAAEkklEQVR42u2aO5PjIAyA9///KXo6Wkr1dPQ+0IOHjRdjJ5PNjZib2yXywockg4Tys324/SiAAiiAAiiAAiiAAiiA" +
  "AiiAAiiAAiiAAiiAAiiAAvx9AG/cZwGsgc8ChPDO+b/BB2pjXcQQy0ex008jwMfjhUGnAN74NI8xEUxqcYsu/WC3BJs/s8zl" +
  "6Hdjcj/6RvQIAH0wTZ5AII9oLKSxgdiMgwyBMxqSpH/US887M3fgKQAOn0a1SZ/B0IgWVQBZIam53EszeuI1FnuoJECaRwAB" +
  "h3A0UOAVOZzM8/IgT+bYLAFBfKYo+I8AAIfiiWVBvWbzThVZGySL5QE3tcEMwIkP1pWXbgTvnEOzgCx5y7LsLA7b3AlmAOyD" +
  "tl05K8Khnzuf1cxobDKUcHsIQIvl40BWTl2XvL6ZEsRkbqs4F9oEgHyQj4PALoDdKP6FDlemRFnBCTDdiyYAuCDxZWBPx67Q" +
  "bPjGiZGANWZFf0/3AVyZzMXLDLLVBFoy68PT/KZOHO2Fk3wCYIY+aAkn7XV5h8JP0fGTMmhKL7Lp/BMA8cHu7eMu+bqXbkiq" +
  "8NGVzenKG3BBA7/jHUOFuvPFS2fhq+KBWDfi1T99FYB45HL49qKIyF33uvcAbBh/LGyALwfIEdit6PWrglIFUICvAIDVrfDF" +
  "AG4ahr8X4GOHkTRYPwxuApxkyH79NFgGyHHRMUP2tP4bB9IyQJolRceYB9OaqWOZxblFL1wG4ESZQ29PcSKHwTdcYB3AcWiK" +
  "k4UuO7njAusAYmTMz8oVnmTx6xdqqwAlD8fwr0TeBDC/DXgOAO3VQ70VwIQ5rm9D6wC+DcDrxufbBPGtALakPrYFQFvc8cFl" +
  "ADEzJar1JTDbPR9cBWiScsApLakDe3d8cBUAaubPG5D1YPllyJviMsIigJi5gGCK7Ioh1nXw/Dhu8pGrGfFrAR42BVAABVAA" +
  "BXgA4LlYFYeCk94rATA4GqWj/XXl5PLyAQAegzBYX38oT47opz4wqM70Spll7EOAeH7nuC8I18ygCFApZYQSKp8MOgBoKsJQ" +
  "1oeKpPinpEa1oLcXQK0WcAzVJNEzgLYiHMTCMpvFK2n8sPHBvcAaLyVl9sE2iZ4AdBXhjQ1IC7WlZhS3UlR221GAPzhiltrz" +
  "2XX+AaCrCG+FBrAo05ijSUcPglChA+dsTToz9QEBoepkwKW1f0cjS1E5jAUiw16pZQ9eiSNAUxEWfZR8DJLEGl57U1TuBdAA" +
  "4GM5csdmLwC0FWE2BJQvA9BIbHeQKvJeEDu/wWJ6bTOAriLMyjdsB+NrDb0pKh8EG9vbsBP9uhftAPqKMA0Hch3lRLXQFZVH" +
  "gq0tulaAQea2A+grwrSC9k3Y5D1tisp7gZGRwq72XJ1xrgHJN7NJypYmmXDxQcLdC1BhXEx2/L88MdXAriJMt3JFOTbvkJZt" +
  "W4rKe0FoNj2uYvMTo4N5/Bb4Jg0u1IGOCDRJ98WGXmCpD6xQ+rIHJdGj1HWwD1w/Ck8FgyHORv3mmFABFEABFEABFEABFEAB" +
  "FEABFEABFEABFEABFEABFEABFEAB/hOAf6cUi+1rfyhlAAAAAElFTkSuQmCC", "base64"));
const smallPng = Uint8Array.from(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=", "base64"));
const oldImage = "https://books.google.com/books/content?id=uO2m0QEACAAJ&printsec=frontcover&img=1&zoom=1";
const newImage = "https://books.google.com/books/publisher/content?id=vXNzEQAAQBAJ&printsec=frontcover&img=1&zoom=1&source=gbs_api";
const story = "Tilly Nightingale receives a birthday present from her husband Joe. Alfie explains twelve carefully chosen books with handwritten letters.";
const original = { id: "uO2m0QEACAAJ", volumeInfo: {
  title: "This Book Made Me Think of You", authors: ["Libby Page"], language: "en", description: story,
  industryIdentifiers: [{ type: "ISBN_13", identifier: "9781420533804" }],
} };
const alternative = { id: "vXNzEQAAQBAJ", volumeInfo: {
  ...original.volumeInfo, description: `${story} A new chapter begins.`,
  industryIdentifiers: [{ type: "ISBN_13", identifier: "9798217186990" }],
  imageLinks: { thumbnail: newImage },
} };
function cache(): CoverCache {
  const entries = new Map();
  return { async get(key) { return entries.get(key); }, async set(key, value) { entries.set(key, value); } };
}
function provider() {
  const calls: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    const url = String(input); calls.push(url);
    assert.ok(!url.includes("openai.com"), "Missing-art recovery must never call AI");
    if (url === oldImage) return new Response(defaultImage, { headers: { "Content-Type": "image/png" } });
    if (url === newImage) return new Response(smallPng, { headers: { "Content-Type": "image/png" } });
    if (url.includes("/volumes/uO2m0QEACAAJ")) return Response.json(original);
    if (url.includes("googleapis.com/books/v1/volumes?")) {
      return Response.json({ items: new URL(url).searchParams.get("q")?.startsWith("isbn:")
        ? [original] : [alternative] });
    }
    return Response.json({}, { status: 404 });
  };
  return { calls, fetcher, cache: cache() };
}
const book = { media_type: "book", external_source: "googlebooks", external_id: original.id,
  title: original.volumeInfo.title, creator: "Libby Page", image_url: oldImage };

test("known successful Google default is detected from its actual body, not the URL", async () => {
  assert.equal(defaultImage.length, 1269);
  assert.equal(await inspectBookImageBytes(defaultImage), "placeholder");
  assert.equal(await inspectBookImageBytes(smallPng), "image", "No 3KB rejection");
  assert.equal(GOOGLE_BOOK_DEFAULT_HASHES.size, 3, "Includes larger text default and brown-book icon");
  const p = provider();
  assert.equal(await inspectProviderBookImage(oldImage, p.fetcher), "placeholder");
});
test("coverless Google edition recovers actual same-story alternate; identity and input remain untouched", async () => {
  const p = provider(), input = structuredClone(book);
  const result = await resolveBookCover(input, { ...p, mode: "missing" });
  assert.equal(result.image_url, newImage);
  assert.equal(result.cover_status, "replaced");
  assert.equal(result.fallback_image_url, undefined, "Rejected default never becomes a fallback");
  assert.deepEqual(input, book);
  assert.deepEqual(Object.keys(result).sort(), ["cover_status", "image_url"]);
  assert.ok(p.calls.length <= 8);
});
test("valid supplied artwork is retained without any catalog lookup; repeated and concurrent requests coalesce", async () => {
  const p = provider(), input = { ...book, image_url: newImage };
  await Promise.all(Array.from({ length: 10 }, () => resolveBookCover(input, { ...p, mode: "missing" })));
  assert.equal(p.calls.length, 1);
  assert.equal((await resolveBookCover(input, { ...p, mode: "missing" })).image_url, newImage);
  assert.equal(p.calls.length, 1);
});
test("feed validation suppresses a nonempty default without catalog calls or writes", async () => {
  const p = provider();
  const result = await improveBookCovers([book], { ...p, mode: "missing", allowLookup: false });
  assert.equal(result[0].image_url, "");
  assert.deepEqual(p.calls, [oldImage]);
});
test("an interrupted catalog lookup is unavailable rather than evidence that no cover exists", async () => {
  const p = provider();
  const result = await resolveBookCover(book, {
    ...p, mode: "missing",
    fetcher: async (input) => {
      if (String(input).includes("googleapis.com")) throw new DOMException("Timed out", "TimeoutError");
      return p.fetcher(input);
    },
  });
  assert.equal(result.image_url, "");
  assert.equal(result.cover_status, "lookup-unavailable");
});
test("the existing exact Open Library cover fallback survives consolidation without catalog searches", async () => {
  for (const external_id of ["OL123M", "9780804139021"]) {
    const calls: string[] = [];
    const result = await resolveBookCover({ ...book, external_source: "open_library", external_id, image_url: "" }, {
      mode: "missing", allowLookup: false, cache: cache(),
      fetcher: async input => {
        const url = String(input); calls.push(url);
        assert.ok(url.startsWith("https://covers.openlibrary.org/b/"));
        assert.ok(url.endsWith("?default=false"));
        return new Response(smallPng, { headers: { "content-type": "image/png" } });
      },
    });
    assert.equal(result.cover_status, "replaced");
    assert.equal(result.image_url, calls[0]);
    assert.equal(calls.length, 1);
  }
});
test("actual feed enrichment predicates cannot write historical book images, including legacy types and aliases", () => {
  const source = readFileSync(new URL("../social-feed/index.ts", import.meta.url), "utf8");
  const parsed = ts.createSourceFile("feed.ts", source, ts.ScriptTarget.Latest, true);
  const predicates = new Map<string, string>();
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) &&
        ["postsNeedingImages", "listItemsNeedingImages"].includes(node.name.getText(parsed))) {
      const findFilter = (child: ts.Node) => {
        if (ts.isCallExpression(child) && ts.isPropertyAccessExpression(child.expression) &&
            child.expression.name.text === "filter") {
          predicates.set(node.name.getText(parsed), child.arguments[0].getText(parsed));
        }
        child.forEachChild(findFilter);
      };
      if (node.initializer) findFilter(node.initializer);
    }
    node.forEachChild(visit);
  };
  visit(parsed); assert.equal(predicates.size, 2);
  for (const [name, predicate] of predicates) {
    const js = ts.transpileModule(`const predicate = ${predicate}; return predicate;`, {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const accepts = new Function("isBookType", "isBookSource", js)(isBookType, isBookSource);
    const base = { title: "Title", media_title: "Title", media_external_id: "1", image_url: "" };
    assert.equal(!!accepts({ ...base, media_type: "book" }), false);
    for (const source of ["googlebooks", "google_books", "openlibrary", "open_library"]) {
      assert.equal(!!accepts({ ...base, media_type: "tv", external_source: source, media_external_source: source }), false);
    }
    if (name === "listItemsNeedingImages") assert.equal(!!accepts({ ...base, type: "book" }), false);
    assert.equal(!!accepts({ ...base, media_type: "movie", external_source: "tmdb", media_external_source: "tmdb" }), true);
  }
});
test("non-books and external user artwork require no network requests", async () => {
  const p = provider();
  const movie = { ...book, media_type: "movie" };
  assert.equal((await resolveBookCover(movie, { ...p, mode: "missing" })).image_url, oldImage);
  assert.equal((await resolveBookCover({ ...book, image_url: "https://untrusted.example/a.png" },
    { ...p, mode: "missing" })).image_url, "https://untrusted.example/a.png");
  assert.equal(p.calls.length, 0);
});
test("SSRF redirects, HTML, oversized bodies and rate limits are unavailable, not real artwork", async () => {
  let calls = 0;
  const redirected = await inspectProviderBookImage(oldImage, async () => {
    calls++; return new Response(null, { status: 302, headers: { location: "http://127.0.0.1/private" } });
  });
  assert.equal(redirected, "unavailable"); assert.equal(calls, 1);
  for (const response of [
    new Response("<html>Error</html>", { headers: { "content-type": "image/png" } }),
    new Response(smallPng, { headers: { "content-type": "image/png", "content-length": "2000000" } }),
    new Response(null, { status: 429 }),
  ]) assert.equal(await inspectProviderBookImage(oldImage, async () => response), "unavailable");
});
test("unavailable original art is preserved; confirmed default stays suppressed if lookups fail", async () => {
  assert.equal((await resolveBookCover(book, {
    mode: "missing", cache: cache(), fetcher: async () => { throw new Error("unavailable"); },
  })).image_url, oldImage);
  const result = await resolveBookCover(book, { mode: "missing", cache: cache(),
    fetcher: async (url) => String(url) === oldImage
      ? new Response(defaultImage, { headers: { "content-type": "image/png" } }) : Response.json({}, { status: 503 }),
  });
  assert.equal(result.image_url, "");
});
test("wrong authors, language, subtitle/series, stationery and title-only guesses cannot authorize artwork", () => {
  const a = googleBookEdition(original), b = googleBookEdition(alternative);
  assert.equal(sameBookEdition(a, b), true);
  for (const candidate of [
    { ...b, authors: ["Another Author"] }, { ...b, language: "fr" },
    { ...b, title: `${b.title} Book 2` }, { ...b, title: `${b.title} Stationery Set` },
    { ...b, description: "Entirely unrelated story, no corroboration.", isbns: [] },
    { ...b, subtitle: "An abridged adaptation" }, { ...b, subtitle: "Part 2" },
    { ...b, format: "MAGAZINE" },
  ]) assert.equal(sameBookEdition(a, candidate), false);
  assert.equal(sameBookEdition({ ...a, subtitle: "Volume 1" }, { ...b, subtitle: "Volume 2" }), false);
});
test("the existing import worker validates selected artwork without changing its IDs or adding lookups", async () => {
  const source = readFileSync(new URL("../import-media/index.ts", import.meta.url), "utf8");
  const parsed = ts.createSourceFile("import-media.ts", source, ts.ScriptTarget.Latest, true);
  let block = "";
  const visit = (node: ts.Node) => {
    if (ts.isIfStatement(node) && node.expression.getText(parsed) === "item.mediaType === 'book' && item.imageUrl") {
      block = node.getText(parsed);
    }
    node.forEachChild(visit);
  };
  visit(parsed); assert.ok(block);
  const item = { mediaType: "book", title: book.title, creator: book.creator,
    externalId: book.external_id, externalSource: book.external_source, imageUrl: oldImage,
    listType: "Finished", rating: 4, notes: "Keep this review" };
  const before = structuredClone(item), p = provider();
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const js = ts.transpileModule(block, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  await new AsyncFunction("item", "resolveBookCover", js)(item,
    (input: any, options: any) => resolveBookCover(input, { ...options, ...p }));
  assert.equal(item.imageUrl, undefined);
  assert.deepEqual({ ...item, imageUrl: before.imageUrl }, before);
  assert.deepEqual(p.calls, [oldImage]);
});
test("God's Smuggler byline query preserves volumes and independently corroborates coauthors", () => {
  const a = googleBookEdition({ volumeInfo: {
    title: "God's Smuggler, by Brother Andrew with John and Elizabeth Sherrill",
    authors: ["Brother Andrew"], language: "en",
  } });
  const b = googleBookEdition({ volumeInfo: { title: "God's Smuggler",
    authors: ["Brother Andrew", "John Sherrill", "Elizabeth Sherrill"], language: "en" } });
  assert.equal(cleanBookQueryTitle(a), "God's Smuggler");
  assert.equal(sameBookEdition(a, b), true);
  assert.equal(cleanBookQueryTitle({ ...a, title: "Series Name (Book 2)" }), "Series Name (Book 2)");
});
test("the sampled television-season record is never recovered as a book", async () => {
  const p = provider();
  const result = await resolveBookCover(book, { ...p, mode: "missing", originalEdition: googleBookEdition({
    volumeInfo: { title: "Madam Secretary", subtitle: "The Final Season",
      authors: ["Madam Secretary (Television program)"], language: "en", printType: "BOOK" },
  }) });
  assert.equal(result.image_url, "");
  assert.equal(result.cover_status, "unresolved");
  assert.equal(p.calls.length, 1);
});
test("rate-limited catalogs are cached as unavailable, not repeatedly retried across book IDs", async () => {
  let requests = 0;
  const fetcher: typeof fetch = async () => {
    requests++; return new Response(null, { status: 429, headers: { "retry-after": "60" } });
  };
  for (const external_id of ["rate-limited-one", "rate-limited-two"]) {
    const result = await resolveBookCover({ ...book, external_id, image_url: "" }, {
      mode: "missing", cache: cache(), fetcher,
    });
    assert.equal(result.cover_status, "lookup-unavailable");
    assert.equal(result.image_url, "");
  }
  assert.equal(requests, 1);
});
test("missing-art batches have one deadline, do not search catalogs, and leave protected fields unchanged", async () => {
  const inputs = Array.from({ length: 20 }, (_, i) => ({
    ...book, external_id: `budget-${i}`, image_url: `${oldImage}&case=${i}`,
    canonical_media_id: `canonical-${i}`, list_id: `list-${i}`, rating: 4, progress: 25,
  }));
  let requests = 0;
  const before = structuredClone(inputs), started = performance.now();
  const results = await improveBookCovers(inputs, { mode: "missing", allowLookup: false, budgetMs: 25,
    fetcher: async (_, options) => {
      requests++;
      await new Promise((_, reject) => {
        const timer = setTimeout(() => reject(new Error("Abort was not propagated")), 1000);
        options?.signal?.addEventListener("abort", () => { clearTimeout(timer); reject(new Error("deadline")); }, { once: true });
      });
      throw new Error("unreachable");
    },
  });
  assert.ok(performance.now() - started < 500);
  assert.ok(requests <= 4);
  assert.deepEqual(results.map(({ canonical_media_id, list_id, rating, progress }) =>
    ({ canonical_media_id, list_id, rating, progress })), before.map(({ canonical_media_id, list_id, rating, progress }) =>
    ({ canonical_media_id, list_id, rating, progress })));
  assert.deepEqual(inputs, before);
});
test("the existing metadata handler interprets artwork-only requests without any database action", async () => {
  const source = readFileSync(new URL("../get-media-details/index.ts", import.meta.url), "utf8");
  const parsed = ts.createSourceFile("handler.ts", source, ts.ScriptTarget.Latest, true);
  const imports = parsed.statements.filter(ts.isImportDeclaration).map(node => node.getText(parsed));
  const js = ts.transpileModule(imports.reduce((body, declaration) => body.replace(declaration, ""), source), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const p = provider();
  let handler: (req: Request) => Promise<Response>;
  const Deno = { serve(fn: any) { handler = fn; }, env: { get: () => undefined } };
  new Function("Deno", "resolveBookCover", "googleBookEdition", "isBookType", "isBookSource", "createClient", js)(
    Deno, (input: any, options: any) => resolveBookCover(input, { ...options, ...p }),
    googleBookEdition, (type: string) => type === "book", (source: string) => source === "googlebooks",
    () => { throw new Error("Artwork-only requests cannot query or write user data"); },
  );
  assert.equal((await handler!(new Request("https://fixture.test/?artwork_only=1"))).status, 400);
  const query = new URLSearchParams({ source: "googlebooks", external_id: original.id,
    media_type: "book", artwork_only: "1", image_url: newImage });
  const response = await handler!(new Request(`https://fixture.test/?${query}`));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(Object.keys(body).sort(), ["artwork", "artwork_resolution_version", "artwork_status"]);
  assert.equal(body.artwork, newImage);
  assert.equal(body.artwork_resolution_version, 1);
  assert.equal(p.calls.length, 1);
});

// Execute the real five writer blocks rather than copying their policy into a fixture.
test("all three writers and all inline-post branches preserve artwork using the shared resolver", async () => {
  const blocks: { path: string; variable: string }[] = [
    { path: "../track-media/index.ts", variable: "finalImageUrl" },
    { path: "../rate-media/index.ts", variable: "finalImageUrl" },
    { path: "../add-media-to-list/index.ts", variable: "finalImageUrl" },
    ...["finalImageUrl", "pollImageUrl", "regularPostImageUrl"].map(variable =>
      ({ path: "../inline-post/index.ts", variable })),
  ];
  for (const { path, variable } of blocks) {
    const source = readFileSync(new URL(path, import.meta.url), "utf8");
    const parsed = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
    let statements: ts.Statement[] | undefined;
    const visit = (node: ts.Node) => {
      if (ts.isBlock(node)) {
        const index = node.statements.findIndex(s => ts.isVariableStatement(s) &&
          s.declarationList.declarations.some(d => d.name.getText(parsed) === variable));
        if (index >= 0 && ts.isIfStatement(node.statements[index + 1])) {
          statements = [node.statements[index], node.statements[index + 1]];
        }
      }
      node.forEachChild(visit);
    };
    visit(parsed); assert.ok(statements, `${path} ${variable}`);
    const code = statements.map(s => s.getText(parsed)).join("\n") + `\nreturn ${variable};`;
    const js = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const p = provider();
    const context: Record<string, any> = {
      resolveBookCover: (input: any, options: any) => resolveBookCover(input, { ...options, ...p }),
      isBookType: (type: string) => type === "book", isBookSource: () => true,
      Deno: { env: { get: () => undefined } }, console: { log() {} },
      imageUrl: newImage, externalId: original.id, externalSource: "googlebooks",
      mediaType: "book", title: book.title, creator: "Libby Page",
      body: { media_image_url: newImage, media_creator: "Libby Page" },
      media_image_url: newImage, media_external_id: original.id, media_external_source: "googlebooks",
      media_type: "book", media_title: book.title, media_creator: "Libby Page",
      fetchTmdbPosterUrl: () => { throw new Error("Book must not reach TMDB"); },
    };
    assert.equal(await new AsyncFunction(...Object.keys(context), js)(...Object.values(context)), newImage, path);
    assert.equal(p.calls.length, 1);
  }
});
