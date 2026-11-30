import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { build } from "esbuild";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const bundle = await build({
  entryPoints: ["client/src/components/profile-top-five-picker.tsx"],
  bundle: true, write: false, format: "cjs", platform: "node", jsx: "automatic",
  external: ["react", "react/jsx-runtime", "lucide-react"],
  plugins: [{
    name: "picker-render-fixture",
    setup(builder) {
      builder.onResolve({ filter: /^@\// }, args => ({ path: args.path, namespace: "fixture" }));
      builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
        contents: path === "@/lib/auth"
          ? "export const useAuth = () => ({session: null});"
          : path === "@/components/media-search-panel"
            ? "export const requestMediaSearch = async () => [];"
            : `import {createElement} from "react";
              const part = tag => ({children, ...props}) => createElement(tag, props, children);
              export const Dialog = part("div"), DialogContent = part("section"),
                DialogHeader = part("header"), DialogTitle = part("h2"), DialogDescription = part("p");`,
      }));
    },
  }],
});

function render({ replaceIndex = null, isPending = false, results = [], loading = false, searchError = null, selectionError = null }:
  { replaceIndex?: number | null; isPending?: boolean; results?: any[]; loading?: boolean; searchError?: string | null; selectionError?: string | null } = {}) {
  // Render real picker branches without a session, effects, network, or real modal portal.
  const state = [results.length || loading || searchError ? "example" : "", results, loading, searchError, selectionError];
  let cursor = 0;
  const module = { exports: {} as any };
  const require = createRequire(import.meta.url);
  const fixtureRequire = (name: string) => name === "react"
    ? { ...React, useState: () => [state[cursor++], () => {}] }
    : require(name);
  new Function("require", "module", "exports", bundle.outputFiles[0].text)(fixtureRequire, module, module.exports);
  return renderToStaticMarkup(React.createElement(module.exports.ProfileTopFivePicker, {
    open: true, category: "movie", categoryLabel: "Movies", replaceIndex, isPending,
    onOpenChange: () => {}, onChoose: async () => null,
  }));
}

test("picker uses a light dialog, readable search field, and explicit Top 5 wording", () => {
  const html = render();
  assert.match(html, /bg-\[#fffdfb\]/);
  assert.match(html, /text-slate-900/);
  assert.match(html, /Your Top 5 Movies/);
  assert.match(html, /Choose up to five all-time favorites/);
  assert.match(html, /aria-label="Search movies"/);
  assert.match(html, /Type at least two characters/);
  assert.doesNotMatch(html, /Find a title|bg-\[#21182d\]|text-white/);
});

test("results distinguish adding, replacing, and saving", () => {
  const results = [{ title: "Example Movie", creator: "Example Director", external_id: "fixture" }];
  const add = render({ results });
  assert.match(add, /Add Example Movie to Top 5/);
  assert.match(add, />Add to Top 5</);
  assert.match(add, /Example Director/);
  const replace = render({ results, replaceIndex: 2 });
  assert.match(replace, /Choose a title to replace pick 3/);
  assert.match(replace, /Replace pick 3 with Example Movie/);
  assert.match(replace, />Replace pick</);
  assert.doesNotMatch(replace, />Add to Top 5</);
  const pending = render({ results, isPending: true });
  assert.match(pending, /disabled=""/);
  assert.match(pending, /Saving…/);
});

test("loading and error states remain legible on the light background", () => {
  assert.match(render({ loading: true }), /aria-label="Searching"/);
  const error = render({ searchError: "Search failed", selectionError: "Save failed" });
  assert.match(error, /bg-rose-50/);
  assert.match(error, /text-rose-800/);
  assert.match(error, /text-rose-700/);
  assert.match(error, /Search failed/);
  assert.match(error, /Save failed/);
  assert.doesNotMatch(error, /text-white|text-rose-100|bg-rose-950/);
});
