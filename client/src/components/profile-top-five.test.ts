import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { build } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const bundle = await build({
  entryPoints: ["client/src/components/profile-top-five.tsx"],
  bundle: true, write: false, format: "cjs", platform: "node", jsx: "automatic",
  external: ["react", "react/jsx-runtime", "lucide-react", "@dnd-kit/core", "@dnd-kit/sortable", "@dnd-kit/utilities"],
  plugins: [{
    name: "top-five-render-fixture",
    setup(builder) {
      builder.onResolve({ filter: /^@\/lib\/profile-top-five$/ }, () => ({
        path: `${process.cwd()}/client/src/lib/profile-top-five.ts`,
      }));
      builder.onResolve({ filter: /^@\/components\/profile-top-five-sortable-pick$/ }, () => ({
        path: `${process.cwd()}/client/src/components/profile-top-five-sortable-pick.tsx`,
      }));
      builder.onResolve({ filter: /^(?:@\/hooks\/use-profile-top-fives|@\/components\/profile-top-five-picker|wouter)$/ }, args => ({
        path: args.path, namespace: "fixture",
      }));
      builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
        contents: path === "@/hooks/use-profile-top-fives"
          ? "export const useProfileTopFives = () => fixture;"
          : path === "wouter"
            ? 'import {createElement} from "react"; export const Link = props => createElement("a", props);'
            : "export const ProfileTopFivePicker = () => null;",
      }));
    },
  }],
});

const book = {
  title: "Example Book", creator: "Example Author", media_type: "book",
  media_subtype: null, external_source: "googlebooks", external_id: "book-id",
  image_url: "https://example.test/book.jpg",
};
const rows = [{ user_id: "owner", media_type: "book", picks: [book], revision: 3 }];
const allTypeRows = [
  ["movie", "Movies"],
  ["tv", "TV"],
  ["book", "Books"],
  ["music", "Music"],
  ["podcast", "Podcasts"],
  ["game", "Games"],
  ["youtube", "YouTube"],
].map(([mediaType, label], index) => {
  const first = {
    ...book,
    title: `${label} first pick`,
    media_type: mediaType,
    external_source: `source-${mediaType}`,
    external_id: `first-${index}`,
    image_url: `https://example.test/${mediaType}.jpg`,
  };
  return {
    user_id: "owner",
    media_type: mediaType,
    revision: 1,
    picks: [first, { ...first, title: `${label} second pick`, external_id: `second-${index}` }],
  };
});
function render(
  isOwnProfile = true,
  query: Record<string, unknown> = {},
  dnaRefresh: Record<string, unknown> = {},
  savePending = false,
) {
  const fixture = {
    query: { data: rows, isSuccess: true, isError: false, isPending: false, ...query },
    save: { isPending: savePending },
    dnaRefresh: { isPending: false, isError: false, isSuccess: false, ...dnaRefresh },
  };
  const module = { exports: {} as any };
  new Function("require", "module", "exports", "fixture", bundle.outputFiles[0].text)(
    createRequire(import.meta.url), module, module.exports, fixture,
  );
  return renderToStaticMarkup(createElement(module.exports.ProfileTopFive, { userId: "owner", isOwnProfile }));
}

test("defaults to an All summary with only the saved top pick and no rank count", () => {
  const html = render();
  assert.match(html, /My Top 5/);
  assert.match(html, /Example Book/);
  assert.match(html, /\/media\/book\/googlebooks\/book-id/);
  assert.match(html, /role="group" aria-label="Top 5 media type"/);
  assert.match(html, /data-top-five-category="all"/);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /src="https:\/\/example.test\/book.jpg"/);
  assert.match(html, /Top pick from each media type/);
  assert.equal((html.match(/<li\b/g) || []).length, 1);
  assert.match(html, /Books/);
  assert.doesNotMatch(html, /1 of 5 picks|0 of 5 picks|Example Author/);
  assert.ok(html.indexOf("My Top 5") < html.indexOf('aria-label="Top 5 media type"'));
  assert.equal((html.match(/aria-label="Top 5 media type"/g) || []).length, 1);
  assert.match(html, /overflow-x-auto/);
  assert.match(html, /w-\[126px\] shrink-0/);
  assert.match(html, /rounded-\[24px\].*bg-white.*shadow-/);
  assert.match(html, /font-family:Poppins, sans-serif/);
  assert.match(html, /data-testid="profile-top-five-media-icon"/);
  assert.match(html, /data-testid="profile-top-five-rank"[^>]*>1<\/span>/);
  assert.doesNotMatch(html, /LIVE/);
  assert.doesNotMatch(html, /Example Author/);
});

test("All is strictly read-only for owners and visitors; links remain available", () => {
  const owner = render();
  assert.match(owner, /Open Example Book details/);
  assert.doesNotMatch(owner, /Add pick [1-5]|Remove Example Book|Reorder Example Book|Edit Top 5|Replace Example Book|Actions for/);
  const visitor = render(false);
  assert.match(visitor, /Open Example Book details/);
  assert.doesNotMatch(visitor, /Add pick [1-5]|Remove Example Book|Reorder Example Book|Edit Top 5|Actions for/);
});

test("All previews at most one pick per category, scrolling across all seven categories", () => {
  const html = render(true, {
    data: allTypeRows,
  });
  const listStart = html.indexOf('aria-label="Top pick from each media type"');
  const listEnd = html.indexOf("</ol>", listStart);
  const list = html.slice(listStart, listEnd);
  assert.equal((list.match(/<li\b/g) || []).length, 7);
  assert.equal((list.match(/data-testid="profile-top-five-rank"[^>]*>1<\/span>/g) || []).length, 7, "All shows each category’s first pick, not a combined ranking");
  for (const row of allTypeRows) {
    assert.ok(list.includes(row.picks[0].title), row.media_type);
  }
  assert.doesNotMatch(list, /second pick/);
  assert.match(html, /overflow-x-auto/);
  assert.match(list, /w-\[126px\] shrink-0/);
  assert.equal((list.match(/data-testid="profile-top-five-media-icon"/g) || []).length, 7);
  assert.doesNotMatch(list, /Add pick|Remove |Reorder |Edit Top 5|Replace |Actions for/);
});

test("missing categories stay absent; empty All gives owner and visitor distinct guidance", () => {
  const oneCategory = render(true);
  const summaryStart = oneCategory.indexOf('aria-label="Top pick from each media type"');
  const summaryEnd = oneCategory.indexOf("</ol>", summaryStart);
  const summary = oneCategory.slice(summaryStart, summaryEnd);
  assert.equal((summary.match(/<li\b/g) || []).length, 1);
  assert.doesNotMatch(summary, /Movies|TV|Music|Podcasts|Games|YouTube/);

  const emptyOwner = render(true, { data: [] });
  assert.match(emptyOwner, /Choose a media type to start your Top 5/);
  assert.doesNotMatch(emptyOwner, /Top pick from each media type|Add pick [1-5]/);
  assert.doesNotMatch(emptyOwner, /Edit Top 5|Finish editing Top 5/);
  const emptyVisitor = render(false, { data: [] });
  assert.match(emptyVisitor, /No Top 5 picks yet/);
  assert.doesNotMatch(emptyVisitor, /Add pick [1-5]|Edit Top 5/);
  assert.doesNotMatch(emptyVisitor, /<button[^>]*Empty Top 5 slot/);
  const loading = render(true, { data: undefined, isSuccess: false, isPending: true });
  assert.match(loading, /Loading Top 5/);
  assert.doesNotMatch(loading, /Add pick [1-5]/);
  const unavailable = render(true, { data: undefined, isSuccess: false, isError: true, error: new Error("Database setup required") });
  assert.match(unavailable, /Database setup required/);
  assert.match(unavailable, /Retry/);
  assert.doesNotMatch(unavailable, /Add pick [1-5]/);
});

test("pending work disables category pills without exposing summary mutations", () => {
  const pendingSave = render(true, {}, {}, true);
  assert.match(pendingSave, /data-top-five-category="all"[^>]*disabled=""/);
  assert.doesNotMatch(pendingSave, /Add pick [1-5]|Remove Example Book|Reorder Example Book/);

  const pendingDna = render(true, {}, { isPending: true });
  assert.doesNotMatch(pendingDna, /data-top-five-category="all"[^>]*disabled=""/);
  assert.match(pendingDna, /Picks saved\. Updating your DNA/);
});

test("category pills include All and all seven media categories", () => {
  const html = render(true, { data: [] });
  const groupStart = html.indexOf('role="group" aria-label="Top 5 media type"');
  const group = html.slice(groupStart, html.indexOf("</div></div>", groupStart));
  assert.equal((group.match(/data-top-five-category=/g) || []).length, 8);
  for (const [value, label] of [
    ["all", "All"], ["movie", "Movies"], ["tv", "TV"], ["book", "Books"],
    ["music", "Music"], ["podcast", "Podcasts"], ["game", "Games"], ["youtube", "YouTube"],
  ]) {
    assert.ok(group.includes(`data-top-five-category="${value}"`), value);
    assert.ok(group.includes(`>${label}</button>`), label);
  }
  assert.match(html, /rounded-full/);
  assert.doesNotMatch(html, /of 5 picks/);
});

test("DNA refresh status is separate from saving and stays owner-only", () => {
  assert.match(render(true, {}, { isPending: true }), /Picks saved\. Updating your DNA/);
  assert.match(render(true, {}, { isSuccess: true, data: { state: "profile_updated" } }), /Your DNA now reflects your Top 5/);
  assert.match(render(true, {}, { isSuccess: true, data: { state: "signals_updated" } }), /when you finish setup/);
  const failed = { isError: true, error: new Error("Picks saved. Refresh failed.") };
  assert.match(render(true, {}, failed), /Retry DNA update/);
  assert.match(render(true, {}, failed), /Example Book/);
  assert.doesNotMatch(render(false, {}, failed), /Retry DNA update|Refresh failed/);
});

test("Top 5 is its own Trending-style card first in the gated light section", () => {
  const profile = readFileSync("client/src/pages/user-profile.tsx", "utf8");
  const topFive = profile.indexOf("<ProfileTopFive");
  assert.ok(topFive > profile.indexOf("{/* Stats — 3-column row */}"));
  assert.ok(topFive > profile.indexOf("{/* closes dark DNA card */}"));
  assert.ok(topFive > profile.indexOf("{/* closes max-w-4xl inner */}"));
  assert.ok(topFive > profile.indexOf("{/* closes dark hero wrapper */}"));
  assert.ok(topFive < profile.indexOf("{/* Bio */}"));
  assert.match(profile, /<div className="pt-5">\s*<ProfileTopFive/);
  assert.match(profile, /Section navigation \(only for own profile\)[\s\S]*?<div className="bg-\[#fbf8f5\] px-4 pt-1">/);
  assert.match(profile, /<ProfileTopFive key=\{viewingUserId\} userId=\{viewingUserId\} isOwnProfile=\{isOwnProfile\}/);
  assert.ok(profile.indexOf("if (!canViewProfile)") < topFive);
  const picker = readFileSync("client/src/components/profile-top-five-picker.tsx", "utf8");
  assert.match(picker, /requestMediaSearch\(\{/);
  assert.match(picker, /type: category/);
  assert.match(picker, /controller\.abort\(\)/);
});
