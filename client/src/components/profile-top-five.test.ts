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
function render(isOwnProfile = true, query: Record<string, unknown> = {}) {
  const fixture = {
    query: { data: rows, isSuccess: true, isError: false, isPending: false, ...query },
    save: { isPending: false },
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
  assert.match(html, /aria-pressed="true"[^>]*>Books</);
  assert.match(html, /src="https:\/\/example.test\/book.jpg"/);
});

test("only owners get add, replace, remove and reorder controls", () => {
  const owner = render();
  for (const action of ["Add pick", "Replace Example Book", "Remove Example Book", "Move Example Book earlier", "Move Example Book later"]) {
    assert.ok(owner.includes(action), action);
    assert.ok(!render(false).includes(action), `visitor must not see ${action}`);
  }
  assert.match(owner, /grid grid-cols-2/);
});

test("empty, loading and unavailable states never invent saved picks", () => {
  assert.match(render(true, { data: [] }), /Choose your Movies favorites/);
  assert.doesNotMatch(render(false, { data: [] }), /Add a Movies pick/);
  const loading = render(true, { data: undefined, isSuccess: false, isPending: true });
  assert.match(loading, /Loading Top 5/);
  assert.doesNotMatch(loading, /Add pick|Choose your/);
  const unavailable = render(true, { data: undefined, isSuccess: false, isError: true, error: new Error("Database setup required") });
  assert.match(unavailable, /Database setup required/);
  assert.match(unavailable, /Retry/);
  assert.doesNotMatch(unavailable, /Add pick|Choose your/);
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
