import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

test("actual search, feed and library/profile poster elements use the shared visible recovery", () => {
  const hosts = [
    ["components/media-search-panel.tsx", "r.image"],
    ["components/media-search-bar.tsx", "poster"],
    ["components/search-modal.tsx", "result.poster_url"],
    ["components/profile-top-five-sortable-pick.tsx", 'failed ? "" : pick.image_url || ""'],
    ["components/media-carousel.tsx", "item.imageUrl"],
    ["components/recommendations-glimpse.tsx", 'imgFailed && isBookArtworkType(item.type) ? "" : imgSrc'],
    ["components/recommendation-card.tsx", "item.imageUrl || item.posterPath"],
    ["components/consumption-carousel.tsx", "item.mediaImage"],
    ["pages/feed.tsx", "post.mediaImage!"],
    ["pages/user-profile.tsx", "item.image_url"],
    ["pages/collections.tsx", "item.image_url"],
    ["pages/list-detail.tsx", "item.artwork"],
    ["pages/media-detail.tsx", "resolvedImageUrl"],
    ["pages/ai-search.tsx", "result.poster_url"],
  ];
  for (const [file, expression] of hosts) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let found = 0;
    const visit = (node: ts.Node) => {
      if (ts.isJsxSelfClosingElement(node)) {
        const src = node.attributes.properties.find(attribute => ts.isJsxAttribute(attribute) &&
          attribute.name.getText(source) === "src");
        if (src && ts.isJsxAttribute(src) && src.initializer?.getText(source) === `{${expression}}`) {
          assert.equal(node.tagName.getText(source), "BookArtworkImage", `${file}: ${expression}`);
          found++;
        }
      }
      node.forEachChild(visit);
    };
    visit(source);
    assert.ok(found > 0, `Missing actual poster in ${file}`);
  }
});

test("display checks stay server-owned and never invoke user-data writes", () => {
  const component = readFileSync(new URL("../components/book-artwork-image.tsx", import.meta.url), "utf8");
  assert.match(component, /IntersectionObserver/);
  assert.match(component, /queueVisibleBookArtwork/);
  assert.match(component, /prepareBookArtwork/);
  assert.doesNotMatch(component, /\.from\(|\.rpc\(|\.insert\(|\.update\(|\.upsert\(/);
  assert.doesNotMatch(component, /googleapis\.com|openlibrary\.org|resolveBookCover/);
  const feed = readFileSync(new URL("../../../supabase/functions/social-feed/index.ts", import.meta.url), "utf8");
  assert.doesNotMatch(feed, /improveBookCovers|checkedBooks|checkedListBooks/);
});
