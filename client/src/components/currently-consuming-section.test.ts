import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { build } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const bundle = await build({
  entryPoints: ["client/src/components/currently-consuming-section.tsx"],
  bundle: true,
  write: false,
  format: "cjs",
  platform: "node",
  jsx: "automatic",
  external: ["react", "react/jsx-runtime"],
  define: { "import.meta.env.VITE_SUPABASE_URL": '"https://example.test"' },
  plugins: [{
    name: "section-fixture",
    setup(builder) {
      builder.onResolve({ filter: /^(?:@tanstack\/react-query|@\/lib\/auth|@\/components\/currently-consuming-card)$/ }, args => ({
        path: args.path, namespace: "fixture",
      }));
      builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
        contents: path === "@/lib/auth"
          ? "export const useAuth = () => fixture.auth;"
          : path === "@tanstack/react-query"
            ? `export const useQuery = options => { fixture.queryOptions = options; return fixture.query; };
               export const useMutation = options => { fixture.mutationOptions = options; return fixture.mutation; };
               export const useQueryClient = () => ({ invalidateQueries: arg => fixture.invalidations.push(arg) });`
            : `import {createElement} from "react";
               export function CurrentlyConsumingCard(props) {
                 fixture.cards.push(props);
                 return createElement("span", null, props.item.title);
               }`,
      }));
    },
  }],
});

function setup(queryOverrides: Record<string, unknown> = {}, signedIn = true) {
  const fixture: any = {
    auth: signedIn ? { user: { id: "owner" }, session: { access_token: "fixture-token" } } : {},
    query: { isPending: false, isError: false, data: [{ id: "item", title: "Current title" }], ...queryOverrides },
    mutation: { isPending: false, isError: false, mutate: (value: unknown) => fixture.writes.push(value) },
    cards: [], writes: [], invalidations: [],
  };
  const module = { exports: {} as any };
  new Function("require", "module", "exports", "fixture", bundle.outputFiles[0].text)(
    createRequire(import.meta.url), module, module.exports, fixture,
  );
  const html = renderToStaticMarkup(createElement(module.exports.CurrentlyConsumingSection));
  return { fixture, html };
}

test("Currently Consuming moved out of the profile and above friends on Add only", () => {
  const composer = readFileSync("client/src/components/feed-composer-bar.tsx", "utf8");
  const profile = readFileSync("client/src/pages/user-profile.tsx", "utf8");
  assert.ok(composer.indexOf("{pageMode && <CurrentlyConsumingSection />}") < composer.indexOf(">Friends Are Consuming<"));
  assert.match(composer, /\{pageMode && <CurrentlyConsumingSection \/>\}/);
  assert.doesNotMatch(profile, /<CurrentlyConsumingCard|NOW SHAPING YOUR DNA/);
});

test("renders existing cards and preserves progress and move payloads", () => {
  const { fixture, html } = setup();
  assert.match(html, /Currently Consuming/);
  assert.match(html, /Current title/);
  fixture.cards[0].onUpdateProgress(8, 2, "episode", "S2E8");
  fixture.cards[0].onMoveToList("finished", "Finished");
  assert.deepEqual(fixture.writes, [
    { endpoint: "update-item-progress", body: { item_id: "item", progress: 8, progress_total: 2, progress_mode: "episode" } },
    { endpoint: "move-item-to-list", body: { item_id: "item", target_list: "finished" },
      moment: { title: "Current title", listName: "Finished", media: { id: "item", title: "Current title" }, rating: undefined } },
  ]);
  fixture.mutationOptions.onSuccess();
  assert.deepEqual(fixture.invalidations, [{ queryKey: ["user-lists-with-media"] }]);
  assert.deepEqual(fixture.queryOptions.queryKey, ["user-lists-with-media", "currently-consuming", "owner"]);
});

test("does not show another owner's data when signed out, loading, or empty", () => {
  assert.equal(setup({}, false).html, "");
  assert.equal(setup({ isPending: true }).html, "");
  assert.equal(setup({ data: [] }).html, "");
  assert.equal(setup({}, false).fixture.queryOptions.enabled, false);
});

test("shows load errors with retry instead of silently hiding them", () => {
  const { html } = setup({ isError: true, data: undefined });
  assert.match(html, /role="alert"/);
  assert.match(html, /Try again/);
});
