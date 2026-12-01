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
const bookTwo = {
  ...book, title: "The Left Hand of Darkness", external_id: "book-id-2",
  image_url: "https://example.test/book-2.jpg",
};
const rows = [{ user_id: "owner", media_type: "book", picks: [book], revision: 3 }];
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

test("renders the first populated category, a fluid five-slot row, artwork and title only", () => {
  const html = render();
  assert.match(html, /My Top 5/);
  assert.match(html, /Example Book/);
  assert.match(html, /\/media\/book\/googlebooks\/book-id/);
  assert.match(html, /aria-label="Top 5 media type"/);
  assert.match(html, /<option value="book" selected="">Books<\/option>/);
  assert.match(html, /src="https:\/\/example.test\/book.jpg"/);
  assert.match(html, /1 of 5 picks/);
  assert.match(html, /grid-cols-5/);
  assert.equal((html.match(/<li\b/g) || []).length, 5);
  assert.doesNotMatch(html, /Example Author/);
});

test("owners always have append slots and direct remove; visitors have no editing or add controls", () => {
  const owner = render();
  assert.match(owner, /aria-label="Add pick 2"/);
  assert.equal((owner.match(/aria-label="Add pick [2-5]"/g) || []).length, 4);
  assert.match(owner, /aria-label="Remove Example Book"/);
  assert.doesNotMatch(owner, /aria-label="Reorder Example Book"/);
  assert.doesNotMatch(owner, /Edit Top 5|Finish editing Top 5|Replace Example Book|Actions for Example Book/);
  const visitor = render(false);
  assert.match(visitor, /Open Example Book details/);
  assert.doesNotMatch(visitor, /Add pick [1-5]|Remove Example Book|Reorder Example Book|Edit Top 5|Actions for/);
});

test("multiple owner picks expose grip-only drag handles for accessible reordering", () => {
  const html = render(true, {
    data: [{ user_id: "owner", media_type: "book", picks: [book, bookTwo], revision: 3 }],
  });
  assert.match(html, /aria-label="Reorder Example Book"/);
  assert.match(html, /aria-label="Reorder The Left Hand of Darkness"/);
  assert.match(html, /touch-none/);
  assert.match(html, /press Space to lift it, use the arrow keys to move it/);
  assert.match(html, /aria-label="Remove Example Book"/);
  assert.match(html, /aria-label="Open Example Book details"/);
  assert.doesNotMatch(html, /Edit Top 5|Finish editing Top 5|Replace Example Book|Actions for Example Book/);
});

test("empty, loading and unavailable states never invent saved picks", () => {
  const emptyOwner = render(true, { data: [] });
  assert.match(emptyOwner, /0 of 5 picks/);
  assert.equal((emptyOwner.match(/aria-label="Add pick [1-5]"/g) || []).length, 5);
  assert.doesNotMatch(emptyOwner, /Edit Top 5|Finish editing Top 5/);
  const emptyVisitor = render(false, { data: [] });
  assert.match(emptyVisitor, /0 of 5 picks/);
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

test("pending saves and DNA refresh disable category, add, remove, and drag actions", () => {
  const pendingSave = render(true, {
    data: [{ user_id: "owner", media_type: "book", picks: [book, bookTwo], revision: 3 }],
  }, {}, true);
  assert.match(pendingSave, /<select[^>]*disabled=""/);
  assert.match(pendingSave, /aria-label="Add pick 3" disabled=""/);
  assert.match(pendingSave, /aria-label="Remove Example Book" disabled=""/);
  assert.match(pendingSave, /aria-label="Reorder Example Book"[^>]*disabled=""/);

  const pendingDna = render(true, {}, { isPending: true });
  assert.match(pendingDna, /<select[^>]*disabled=""/);
  assert.match(pendingDna, /aria-label="Remove Example Book" disabled=""/);
  assert.match(pendingDna, /Picks saved\. Updating your DNA/);
});

test("the compact media dropdown retains all seven categories", () => {
  const html = render(true, { data: [] });
  const dropdownStart = html.indexOf('aria-label="Top 5 media type"');
  const dropdown = html.slice(dropdownStart, html.indexOf("</select>", dropdownStart));
  assert.equal((dropdown.match(/<option /g) || []).length, 7);
  for (const label of ["Movies", "TV", "Books", "Music", "Podcasts", "Games", "YouTube"]) {
    assert.ok(dropdown.includes(`>${label}</option>`), label);
  }
  assert.match(html, /h-11 min-w-0 max-w/);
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

test("Top 5 is integrated in the gated DNA hero after stats, not tracking or Play", () => {
  const profile = readFileSync("client/src/pages/user-profile.tsx", "utf8");
  const topFive = profile.indexOf("<ProfileTopFive");
  assert.ok(topFive > profile.indexOf("{/* Stats — 3-column row */}"));
  assert.ok(topFive < profile.indexOf("{/* closes dark DNA card */}"));
  assert.match(profile, /<ProfileTopFive key=\{viewingUserId\} userId=\{viewingUserId\} isOwnProfile=\{isOwnProfile\}/);
  assert.ok(profile.indexOf("if (!canViewProfile)") < topFive);
  const picker = readFileSync("client/src/components/profile-top-five-picker.tsx", "utf8");
  assert.match(picker, /requestMediaSearch\(\{/);
  assert.match(picker, /type: category/);
  assert.match(picker, /controller\.abort\(\)/);
});
