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
  external: ["react", "react/jsx-runtime", "lucide-react"],
  plugins: [{
    name: "top-five-render-fixture",
    setup(builder) {
      builder.onResolve({ filter: /^@\/lib\/profile-top-five$/ }, () => ({
        path: `${process.cwd()}/client/src/lib/profile-top-five.ts`,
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
function render(isOwnProfile = true, query: Record<string, unknown> = {}, dnaRefresh: Record<string, unknown> = {}) {
  const fixture = {
    query: { data: rows, isSuccess: true, isError: false, isPending: false, ...query },
    save: { isPending: false },
    dnaRefresh: { isPending: false, isError: false, isSuccess: false, ...dnaRefresh },
  };
  const module = { exports: {} as any };
  new Function("require", "module", "exports", "fixture", bundle.outputFiles[0].text)(
    createRequire(import.meta.url), module, module.exports, fixture,
  );
  return renderToStaticMarkup(createElement(module.exports.ProfileTopFive, { userId: "owner", isOwnProfile }));
}

test("renders stored posters and selects the first populated type rather than empty Movies", () => {
  const html = render();
  assert.match(html, /Top 5/);
  assert.match(html, /Example Book/);
  assert.match(html, /\/media\/book\/googlebooks\/book-id/);
  assert.match(html, /aria-pressed="true"[^>]*><span[^>]*>Books</);
  assert.match(html, /src="https:\/\/example.test\/book.jpg"/);
});

test("owners see Add pick and Edit, while poster editing controls stay hidden by default", () => {
  const owner = render();
  for (const action of ["Add pick", "Edit Top 5"]) {
    assert.ok(owner.includes(action), action);
    assert.ok(!render(false).includes(action), `visitor must not see ${action}`);
  }
  for (const action of ["Replace Example Book", "Remove Example Book", "Move Example Book earlier", "Move Example Book later"]) {
    assert.ok(!owner.includes(action), `${action} must wait for Edit`);
  }
  assert.match(owner, /aria-label="Edit Top 5" aria-pressed="false"/);
  assert.match(owner, /min-h-11 items-center justify-between/);
});

test("empty, loading and unavailable states never invent saved picks", () => {
  assert.match(render(true, { data: [] }), /Add your Top 5/);
  assert.doesNotMatch(render(false, { data: [] }), /Add a Movies pick/);
  const loading = render(true, { data: undefined, isSuccess: false, isPending: true });
  assert.match(loading, /Loading Top 5/);
  assert.doesNotMatch(loading, /Add pick|Add your Top 5/);
  const unavailable = render(true, { data: undefined, isSuccess: false, isError: true, error: new Error("Database setup required") });
  assert.match(unavailable, /Database setup required/);
  assert.match(unavailable, /Retry/);
  assert.doesNotMatch(unavailable, /Add pick|Add your Top 5/);
});

test("category filters use quiet text labels while retaining accessible touch targets", () => {
  const html = render(true, { data: [] });
  const filterStart = html.indexOf('aria-label="Top 5 media types"');
  const filters = html.slice(filterStart, html.indexOf("</div>", filterStart));
  assert.equal((filters.match(/aria-pressed=/g) || []).length, 7);
  assert.match(filters, /min-h-11/);
  assert.match(filters, /bg-white\/10 text-violet-100/);
  assert.doesNotMatch(filters, /rounded-full|border-white|bg-violet-200/);
  assert.doesNotMatch(render(false, { data: [] }), /Add your Top 5/);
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
