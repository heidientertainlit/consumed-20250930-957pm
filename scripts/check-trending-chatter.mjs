// Isolated real-component checks; fixture data never reaches the app database.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { build } from "esbuild";
import { chromium } from "playwright";
import postcss from "postcss";
import tailwindcss from "tailwindcss";

const files = ["client/src/components/top-trending-carousel.tsx", "client/src/components/trending-chatter.tsx"];
const result = await build({
  stdin: {
    contents: `import React from "react"; import {createRoot} from "react-dom/client";
      import {TopTrendingCarousel} from "./${files[0]}";
      import {TrendingChatter} from "./${files[1]}";
      import {trendingChatterPath} from "./client/src/lib/trending-chatter";
      const root=createRoot(document.getElementById("root"));
      window.renderFixture=(empty=false)=>root.render(<>
        <TopTrendingCarousel onAdd={media=>window.added=media}/>
        <TrendingChatter items={empty?[]:[1,2,3].map(n=>({
          id:"post-"+n,title:"Film "+n,replies:n+2,
          excerpt:"An actual conversation preview with a long sentence to check that readable text wraps to two lines and never makes the whole preview overflow on a small screen."
        }))} onOpen={id=>window.destination=trendingChatterPath(id)}/>
      </>);
      window.renderFixture();`,
    resolveDir: process.cwd(), loader: "tsx",
  },
  bundle: true, write: false, format: "iife", platform: "browser", jsx: "automatic",
  alias: { "@": `${process.cwd()}/client/src` },
  plugins: [{
    name: "isolated-trending",
    setup(builder) {
      builder.onResolve({ filter: /^(?:@\/components\/use-trending-content|wouter)$/ }, args => ({
        path: args.path, namespace: "fixture",
      }));
      builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
        contents: path === "wouter"
          ? 'export const useLocation=()=>["/activity",path=>window.destination=path];'
          : `export const useTrendingContent=()=>({data:[1,2,3,4].map(n=>({
              id:String(n),title:"Film "+n,media_type:"movie",external_source:"tmdb",
              external_id:String(n),image_url:"data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="88" height="132"><rect width="88" height="132" fill="%2368458c"/></svg>')
            })),isLoading:false,isError:false});`,
        loader: "js", resolveDir: process.cwd(),
      }));
    },
  }],
});
const css = await postcss([tailwindcss({
  content: files.map(file => ({ raw: readFileSync(file, "utf8"), extension: "tsx" })),
})]).process("@tailwind base; @tailwind utilities;", { from: undefined });
const browser = await chromium.launch({
  headless: true, args: ["--no-sandbox"],
  ...(existsSync("/repl/tools/bin/chromium") ? { executablePath: "/repl/tools/bin/chromium" } : {}),
});
try {
  for (const width of [375, 768]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.setContent(`<style>${css.css}</style><main style="padding:16px;background:#fbf8f5"><div id="root"></div></main>`);
    await page.addScriptTag({ content: result.outputFiles[0].text });
    await page.getByRole("heading", { name: "Trending Chatter" }).waitFor();
    assert.equal(await page.getByRole("button", { name: /Open Film \d conversation/ }).count(), 2);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const poster = await page.getByRole("button", { name: "Open Film 1", exact: true }).boundingBox();
    assert.equal(poster.width, width < 640 ? 88 : 128);
    const preview = page.getByRole("button", { name: "Open Film 1 conversation" });
    const clamped = await preview.locator(".line-clamp-2").evaluate(el => ({
      height: el.getBoundingClientRect().height, line: parseFloat(getComputedStyle(el).lineHeight),
    }));
    assert.ok(clamped.height <= clamped.line * 2 + 1);
    await preview.click();
    assert.equal(await page.evaluate(() => window.destination), "/activity?post=post-1&source=chatter");
    await page.getByRole("button", { name: "Open Film 1", exact: true }).click();
    assert.equal(await page.evaluate(() => window.destination), "/media/movie/tmdb/1");
    await page.getByRole("button", { name: "Add Film 1" }).click();
    assert.equal(await page.evaluate(() => window.added.externalId), "1");
    await page.getByRole("button", { name: "Movies", exact: true }).click();
    assert.equal(await page.getByRole("button", { name: "Movies", exact: true }).getAttribute("aria-pressed"), "true");
    await page.evaluate(() => window.renderFixture(true));
    await page.waitForFunction(() => !document.getElementById("trending-chatter-title"));
    await page.close();
    console.log(`Trending Media sizing, filters, Add, media navigation; Chatter count, excerpt clamp, exact conversation link and empty state passed at ${width}px`);
  }
} finally {
  await browser.close();
}
