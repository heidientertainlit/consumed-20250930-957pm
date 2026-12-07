import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { transformSync } from "esbuild";
import ts from "typescript";
import * as artwork from "./book-artwork";
import { createBookTitleCover } from "./book-title-cover";

// Load the actual component with only connection constants isolated. SSR proves
// first-paint output without effects, network requests, auth or data writes.
const imageSource = readFileSync(new URL("../components/book-artwork-image.tsx", import.meta.url), "utf8");
const module = { exports: {} as { BookArtworkImage: React.ComponentType<any> } };
new Function("module", "exports", "require", transformSync(imageSource, {
  loader: "tsx", format: "cjs", jsx: "automatic",
}).code)(module, module.exports, (name: string) => {
  if (name === "react") return React;
  if (name === "react/jsx-runtime") return jsxRuntime;
  if (name === "@/lib/book-artwork") return artwork;
  if (name === "@/lib/book-title-cover") return { createBookTitleCover };
  if (name === "@/lib/supabase") return { SUPABASE_URL: "https://fixture.invalid", SUPABASE_ANON_KEY: "fixture" };
  throw Error(`Unexpected component dependency: ${name}`);
});

// Extract the real top-navigation poster conditional rather than assuming the
// reusable MediaSearchPanel is the search surface the user actually opened.
const text = readFileSync(new URL("../components/navigation.tsx", import.meta.url), "utf8");
const parsed = ts.createSourceFile("navigation.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let conditional = "";
function visit(node: ts.Node) {
  if (ts.isConditionalExpression(node) && node.condition.getText(parsed) === "media.type === 'book'" &&
      node.whenTrue.getText(parsed).includes("fallbackWhenMissing")) conditional = node.getText(parsed);
  node.forEachChild(visit);
}
visit(parsed);
assert.ok(conditional, "The actual top-search book slot must explicitly support a missing-cover fallback");
const slot = new Function("React", "BookArtworkImage", "Activity", transformSync(
  `function poster(media, posterSrc) { return (${conditional}); }`, { loader: "tsx", jsx: "transform" },
).code + ";return poster;")(React, module.exports.BookArtworkImage,
  () => React.createElement("span", { "data-generic-placeholder": true }));
const media = { type: "book", title: "Faking Christmas", creator: "Cindy Steel" };
const render = (src: string, item = media) => renderToStaticMarkup(slot(item, src));

test("the actual top-search slot immediately shows a title cover for a book with no artwork", () => {
  const html = render("");
  assert.match(html, /src="data:image\/svg\+xml/);
  assert.match(html, /Faking Christmas by Cindy Steel/);
  assert.doesNotMatch(html, /data-generic-placeholder|undefined/);
  const svg = decodeURIComponent(html.match(/src="([^"]+)"/)![1].split(",").slice(1).join(","));
  assert.match(svg, /Faking/);
  assert.match(svg, /Christmas/);
  assert.match(svg, /CINDY STEEL/);
  assert.doesNotMatch(svg, /image not available/i);
});

test("top-search Google covers stay behind the title cover until checked, never flashing the default", () => {
  const src = "https://books.google.com/books/content?id=nav-unchecked&img=1&zoom=1";
  const html = render(src);
  assert.match(html, /src="data:image\/svg\+xml/);
  assert.doesNotMatch(html, /src="https:\/\/books\.google\.com/);
});

test("top-search preserves supplied Open Library artwork and leaves the selected media untouched", () => {
  const src = "https://covers.openlibrary.org/b/id/123456-M.jpg";
  const original = JSON.stringify(media);
  assert.ok(render(src).includes(`src="${src}"`));
  assert.equal(JSON.stringify(media), original);
  assert.ok(!("image" in media));
});

test("missing non-book search images keep their original generic placeholder", () => {
  const html = render("", { ...media, type: "youtube" });
  assert.match(html, /data-generic-placeholder/);
  assert.doesNotMatch(html, /data:image/);
});

test("empty-image fallback is explicit and does not affect other existing poster hosts", () => {
  const html = renderToStaticMarkup(React.createElement(module.exports.BookArtworkImage,
    { src: "", alt: "An existing non-book slot" }));
  assert.doesNotMatch(html, /data:image/);
  assert.match(html, /An existing non-book slot/);
});

const composer = ts.createSourceFile("composer.tsx",
  readFileSync(new URL("../components/feed-composer-bar.tsx", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const rowSource = composer.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "MediaRow");
assert.ok(rowSource, "Exercise the actual Add Media result row, not a different search component");
const rowAndHelpers = composer.statements.filter(node => ts.isFunctionDeclaration(node) &&
  ["MediaRow", "typeLabel", "inferSeries", "mediaDetailPath"].includes(node.name?.text || ""))
  .map(node => node.getText(composer)).join("\n");
const Icon = () => React.createElement("span");
const rowBindings = { React, BookArtworkImage: module.exports.BookArtworkImage,
  Plus: Icon, Star: Icon, MessageSquarePlus: Icon, ChevronRight: Icon, Loader2: Icon };
const MediaRow = new Function(...Object.keys(rowBindings), transformSync(rowAndHelpers,
  { loader: "tsx", jsx: "transform" }).code + ";return MediaRow;")(...Object.values(rowBindings));

for (const clickable of [true, false]) {
  test(`actual Add Media row shows the title cover with details button ${clickable}`, () => {
    const item = { ...media, image_url: "" };
    const before = JSON.stringify(item);
    const html = renderToStaticMarkup(React.createElement(MediaRow, {
      item, light: true, onTrack() {}, onRate() {},
      ...(clickable ? { onViewDetails() {} } : {}),
    }));
    assert.match(html, /src="data:image\/svg\+xml/);
    assert.match(html, /Faking Christmas by Cindy Steel/);
    assert.equal(JSON.stringify(item), before, "Display must not put the SVG into saved/selected media");
  });
}

for (const [file, sourceField] of [
  ["../components/media-search-panel.tsx", "r.image"],
  ["../components/media-search-bar.tsx", "poster"],
  ["../components/search-modal.tsx", "result.poster_url"],
  ["../components/profile-top-five-picker.tsx", "image"],
  ["../pages/ai-search.tsx", "rec.poster_url"],
  ["../pages/ai-search.tsx", "result.poster_url"],
]) {
  const parsed = ts.createSourceFile(file,
    readFileSync(new URL(file, import.meta.url), "utf8"),
    ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let guardedImage = "";
  function findGuard(node: ts.Node) {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(parsed) === "BookArtworkImage" &&
        node.attributes.properties.some(prop => ts.isJsxAttribute(prop) && prop.name.getText(parsed) === "src" &&
          prop.initializer?.getText(parsed) === `{${sourceField}}`)) {
      let parent = node.parent;
      while (parent && !ts.isJsxExpression(parent)) parent = parent.parent;
      if (parent && ts.isJsxExpression(parent)) guardedImage = parent.expression!.getText(parsed);
    }
    node.forEachChild(findGuard);
  }
  findGuard(parsed);
  assert.ok(guardedImage, `${file}: test the image's real empty-URL guard`);
  const renderPoster = new Function("React", "BookArtworkImage", "Film", transformSync(
    `function poster(result, r, poster, isChannel) { const rec=result, image=poster, title=result.title; return (${guardedImage}); }`,
    { loader: "tsx", jsx: "transform" }).code + ";return poster;")(React, module.exports.BookArtworkImage, Icon);
  test(`${file}: coverless books get the title cover while other missing media keep their previous state`, () => {
    const book = { ...media, image: "", poster_url: "" };
    const html = renderToStaticMarkup(renderPoster(book, book, "", false));
    assert.match(html, /src="data:image\/svg\+xml/);
    assert.match(html, /Cindy Steel/);
    const movie = { ...book, type: "movie" };
    assert.doesNotMatch(renderToStaticMarkup(renderPoster(movie, movie, "", false)), /data:image/);
  });
}
