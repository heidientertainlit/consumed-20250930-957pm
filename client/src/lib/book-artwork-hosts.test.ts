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
import { formatMediaScopeLabel } from "./media-scope";

// Exercise the real image component and its real caller guards. Connection
// constants alone are isolated; SSR performs no effects, HTTP or database work.
const imageSource = readFileSync(new URL("../components/book-artwork-image.tsx", import.meta.url), "utf8");
const imageModule = { exports: {} as {
  BookArtworkImage: React.ComponentType<any>;
  isBookArtworkType: (type: unknown) => boolean;
} };
new Function("module", "exports", "require", transformSync(imageSource, {
  loader: "tsx", format: "cjs", jsx: "automatic",
}).code)(imageModule, imageModule.exports, (name: string) => {
  if (name === "react") return React;
  if (name === "react/jsx-runtime") return jsxRuntime;
  if (name === "@/lib/book-artwork") return artwork;
  if (name === "@/lib/book-title-cover") return { createBookTitleCover };
  if (name === "@/lib/supabase") return { SUPABASE_URL: "https://fixture.invalid", SUPABASE_ANON_KEY: "fixture" };
  throw Error(`Unexpected dependency: ${name}`);
});
const { BookArtworkImage, isBookArtworkType } = imageModule.exports;
const Icon = () => React.createElement("span", { "data-original-placeholder": true });
const Link = ({ children }: any) => React.createElement("a", null, children);
const stock = "https://images.unsplash.com/photo-1481627834876-b7833e8f5570?w=80&h=80&fit=crop";
const realCover = "https://covers.openlibrary.org/b/id/123456-M.jpg";
const googleDefault = "https://books.google.com/books/content?id=host-unchecked&img=1&zoom=1";

function fixture(src: string, type = "book") {
  return Object.freeze({
    title: "Faking Christmas", creator: "Cindy Steel", author: "Cindy Steel",
    type, media_type: type, mediaType: type, mediaTitle: "Faking Christmas",
    mediaCreator: "Cindy Steel", image_url: src, imageUrl: src, image: src,
    poster_url: src, mediaImage: src, artwork: src, external_id: "same-id",
    external_source: "googlebooks", externalId: "same-id", externalSource: "googlebooks",
  });
}

function compilePoster(expression: string, hasPoster = "!!post.mediaImage || isBookArtworkType(post.mediaType)") {
  const bindings: Record<string, any> = {
    React, BookArtworkImage, isBookArtworkType, Link,
    getMediaIcon: Icon, PosterFallback: Icon, formatMediaScopeLabel,
    formatMediaTypeLabel: (type: string) => type,
  };
  for (const [, name] of expression.matchAll(/<([A-Z]\w*)\b/g)) {
    if (!(name in bindings)) bindings[name] = Icon;
  }
  return new Function(...Object.keys(bindings), transformSync(`
    function render(input) {
      const item=input, media=input, result=input, g=input, selectedMedia=input, series=input, book=input;
      const post={...input, mediaItems:[input]}, highlightedPost=post, activeTiebreaker=post;
      const params={type:input.type}, mediaItem=input, resolvedImageUrl=input.image_url;
      const mediaTypeNorm=input.type, spMediaTypeNorm=input.type, isBook=isBookArtworkType(input.type), isPodcastArtwork=false;
      const imgSrc=input.image_url, imgFailed=false, mediaImage=input.image_url;
      const resolvedMediaType=input.type, effectiveTitle=input.title, mediaCreator=input.creator;
      const bPoster=input.image_url, isClickable=false, books=[input], idx=0, isOpen=true;
      const posterNavigation={type:"none"}, spPosterNavigation=posterNavigation;
      const onAddToList=undefined, lovedIt=false, matchScore=null;
      const posterFallbackBg={}, mediaScopeLabel="", hasPoster=${hasPoster};
      const fetchFallbackPoster=()=>{}, onSelect=()=>{};
      const getMediaArtwork=()=>"https://fixture.invalid/previous-non-book-placeholder.jpg";
      return (${expression});
    }
  `, { loader: "tsx", jsx: "transform" }).code + ";return render;")(...Object.values(bindings));
}

// Only the confirmed live locations being changed are in this inventory.
// Dormant carousels, admin pages and unrelated media functions are not changed.
const hosts: Array<[string, string[]]> = [
  ["pages/user-profile.tsx", ["item.image_url", "result.poster_url || result.image", "result.image", "selectedMedia.image"]],
  ["pages/collections.tsx", ["item.image_url", "result.poster_url || result.image_url"]],
  ["pages/list-detail.tsx", ["item.artwork"]],
  ["pages/media-detail.tsx", ["resolvedImageUrl"]],
  ["components/currently-consuming-card.tsx", ["item.image_url"]],
  ["components/consumption-carousel.tsx", ["item.mediaImage"]],
  ["components/recommendations-glimpse.tsx", ['imgFailed && isBookArtworkType(item.type) ? "" : imgSrc']],
  ["components/more-like-this.tsx", ["item.poster_url"]],
  ["components/post-detail-sheet.tsx", ['mediaImage || ""']],
  ["components/feed-composer-bar.tsx", ["item.image_url", "selectedMedia.image_url"]],
  ["components/navigation.tsx", ["bPoster"]],
  ["components/book-series-search-result.tsx", ["series.image", "book.poster_url"]],
  ["pages/feed.tsx", [
    "g.mediaImage", "post.mediaImage", "post.mediaImage!",
    "media.imageUrl", "highlightedPost.mediaItems[0].imageUrl", "post.mediaItems[0].imageUrl",
    'media.imageUrl || (isBookArtworkType(media.mediaType) ? "" : getMediaArtwork(media.title, media.mediaType))',
    'post.mediaItems[0].imageUrl || (isBookArtworkType(post.mediaItems[0].mediaType) ? "" : getMediaArtwork(post.mediaItems[0].title, post.mediaItems[0].mediaType))',
  ]],
];

for (const [file, fields] of hosts) {
  const text = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const parsed = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const matches: ts.JsxSelfClosingElement[] = [];
  let posterCondition = "";
  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === "hasPoster") {
      posterCondition = node.initializer?.getText(parsed) || "";
    }
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(parsed) === "BookArtworkImage") {
      const src = node.attributes.properties.find(prop => ts.isJsxAttribute(prop) &&
        prop.name.getText(parsed) === "src") as ts.JsxAttribute | undefined;
      const value = src?.initializer;
      if (value && ts.isJsxExpression(value) && value.expression &&
          fields.includes(value.expression.getText(parsed))) matches.push(node);
    }
    node.forEachChild(visit);
  }
  visit(parsed);
  assert.ok(matches.length, `${file}: find the actual poster locations`);
  for (const image of matches) {
    const line = parsed.getLineAndCharacterOfPosition(image.getStart()).line + 1;
    // Keep the actual image-presence guard, but not an unrelated enclosing map,
    // navigation handler or page-level conditional.
    let expression = image.getText(parsed);
    for (let parent: ts.Node | undefined = image.parent; parent; parent = parent.parent) {
      if (ts.isFunctionDeclaration(parent) || ts.isArrowFunction(parent)) break;
      const candidate = ts.isJsxExpression(parent) ? parent.expression : parent;
      const condition = candidate && ts.isConditionalExpression(candidate) ? candidate.condition :
        candidate && ts.isBinaryExpression(candidate) && candidate.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
          ? candidate.left : null;
      if (condition && /image_url|imageUrl|mediaImage|poster_url|imgSrc|item\.artwork|hasPoster|isBookArtworkType|\.type\s*===\s*["']book["']/.test(condition.getText(parsed))) {
        expression = candidate!.getText(parsed);
        break;
      }
    }
    const render = compilePoster(expression, posterCondition || undefined);
    test(`${file}:${line}: real book poster/guard supports missing, unchecked and real artwork without mutation`, () => {
      for (const src of ["", googleDefault, realCover]) {
        const input = fixture(src);
        const before = JSON.stringify(input);
        const html = renderToStaticMarkup(render(input));
        if (src === realCover) {
          assert.ok(html.includes(`src="${realCover}"`), "Preserve supplied real artwork");
        } else {
          assert.match(html, /src="data:image\/svg\+xml/, "The real parent must render the title cover");
          assert.match(decodeURIComponent(html), /Faking/);
          assert.match(decodeURIComponent(html), /Christmas/);
          assert.doesNotMatch(html, /src="https:\/\/books\.google\.com/);
        }
        assert.equal(JSON.stringify(input), before);
        assert.doesNotMatch(input.image_url, /^data:/);
      }
    });
    // Series-only components cannot receive movies. All shared movie/book hosts
    // exercise their real type guard rather than forcing a movie into a book slot.
    if (file !== "components/book-series-search-result.tsx" && file !== "components/navigation.tsx") {
      test(`${file}:${line}: missing non-book artwork never becomes a book title cover`, () => {
        assert.doesNotMatch(renderToStaticMarkup(render(fixture("", "movie"))), /data:image\/svg/);
      });
    }
  }
}

const topFile = readFileSync(new URL("../components/profile-top-five-sortable-pick.tsx", import.meta.url), "utf8");
const topAst = ts.createSourceFile("top.tsx", topFile, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const topFunction = topAst.statements.find(node => ts.isFunctionDeclaration(node) &&
  node.name?.text === "ProfileTopFivePosterArtwork")!;
const TopFive = new Function("React", "useState", "BookArtworkImage", "isBookArtworkType", "Image",
  transformSync(topFunction.getText(topAst).replace(/^export /, ""), { loader: "tsx", jsx: "transform" }).code +
  ";return ProfileTopFivePosterArtwork;")(React, React.useState, BookArtworkImage, isBookArtworkType, Icon);

test("saved Top 5 renders the actual title and author, preserves real art and never mutates the pick", () => {
  for (const src of ["", googleDefault, realCover]) {
    const pick = fixture(src);
    const original = JSON.stringify(pick);
    const html = renderToStaticMarkup(React.createElement(TopFive, { pick }));
    if (src === realCover) assert.ok(html.includes(`src="${realCover}"`));
    else {
      assert.match(html, /Faking Christmas by Cindy Steel/);
      assert.match(decodeURIComponent(html), /CINDY STEEL/);
      assert.doesNotMatch(html, /alt="Book — standard title cover"/);
    }
    assert.equal(JSON.stringify(pick), original);
  }
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(TopFive, { pick: fixture("", "movie") })), /data:image/);
});

test("legacy list stock photos are suppressed only in known book displays, without any lookup or data rewrite", () => {
  const book = fixture(stock);
  const html = renderToStaticMarkup(React.createElement(BookArtworkImage, {
    src: book.image_url, coverTitle: book.title, coverAuthor: book.creator, fallbackWhenMissing: true,
  }));
  assert.match(html, /src="data:image\/svg/);
  assert.equal(book.image_url, stock);
  const movie = renderToStaticMarkup(React.createElement(BookArtworkImage, { src: stock }));
  assert.ok(movie.includes(`src="${stock.replaceAll("&", "&amp;")}"`));
  assert.equal(isBookArtworkType("Books"), true);
  assert.equal(isBookArtworkType(" movie "), false);
});
