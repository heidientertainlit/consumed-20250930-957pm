import test from "node:test";
import assert from "node:assert/strict";
import { createBookTitleCover } from "./book-title-cover";

const svg = (title: string, author?: string) => {
  const uri = createBookTitleCover(title, author);
  assert.ok(uri.startsWith("data:image/svg+xml"), "Fallback must be a local SVG, not a provider URL");
  return decodeURIComponent(uri.slice(uri.indexOf(",") + 1));
};

test("standard book cover contains the title and known author without unavailable messaging", () => {
  const image = svg("Faking Christmas", "Cindy Steel");
  assert.match(image, /Faking/);
  assert.match(image, /Christmas/);
  assert.match(image, /Cindy/);
  assert.match(image, /Steel/);
  assert.doesNotMatch(image, /image (not available|unavailable|not found)/i);
  assert.equal(createBookTitleCover("Faking Christmas", "Cindy Steel"),
    createBookTitleCover("Faking Christmas", "Cindy Steel"));
});

test("standard cover escapes untrusted metadata and has no executable or remote resources", () => {
  const image = svg('Title </text><script>alert("x")</script> & more', 'A <image href="https://example.com/x">');
  assert.doesNotMatch(image, /<(script|image|foreignObject)\b/i);
  assert.match(image, /&lt;/);
  assert.doesNotMatch(image, /\b(?:href|src)\s*=\s*["']https?:/i);
});

test("standard cover is bounded and supports missing authors, long titles and Unicode", () => {
  for (const title of ["", "A".repeat(5000), "A long title ".repeat(300), "雪の物語 — Émilie’s café", "A\uD800title", "A\uFFFEtitle"]) {
    const image = svg(title);
    assert.match(image, /<svg\b/);
    assert.ok(image.length < 20_000);
    assert.doesNotMatch(image, /undefined|null/);
  }
});

test("long title and author stay inside the standard cover rather than overflowing", () => {
  const image = svg("A very long book title ".repeat(100), "An exceptionally long author name ".repeat(100));
  assert.ok((image.match(/<text\b/g) || []).length <= 13);
  const positions = [...image.matchAll(/<text[^>]*\by="([\d.]+)"/g)].map(match => Number(match[1]));
  assert.ok(positions.every(y => y > 0 && y < 900));
  assert.ok(image.length < 20_000);
});

test("fallback matches the purple reference with a serif title and no face", () => {
  const image = svg("Faking Christmas", "Cindy Steel");
  assert.match(image, /fill="#241342"/);
  assert.match(image, /font-family="ui-serif, Georgia, Cambria/);
  assert.match(image, /stroke="#bda5df"/);
  assert.match(image, />BOOK<\/text>/);
  assert.match(image, />CINDY STEEL<\/text>/);
  assert.doesNotMatch(image, /<path\b|<circle\b|CONSUMED/);
});
