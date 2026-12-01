// Real hero with isolated auth/data transports; never signs in or writes data.
import { chromium } from "playwright";
import { build } from "esbuild";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import tailwindcss from "tailwindcss";

const component = "client/src/components/feed-identity-hero.tsx";
const bundle = await build({
  stdin: {
    contents: `
      import React from "react";
      import { createRoot } from "react-dom/client";
      import { FeedIdentityHero } from "./${component}";
      window.fetch=async()=>({json:async()=>({rank:{global:3}})});
      let root;
      window.mountHero=(label,firstName)=>{
        if(root)root.unmount();
        window.heroFixture={label,firstName};
        root=createRoot(document.getElementById("fixture"));
        root.render(React.createElement(FeedIdentityHero));
      };`,
    resolveDir: process.cwd(), loader: "tsx",
  },
  bundle: true, write: false, format: "iife", platform: "browser", jsx: "automatic",
  define: { "import.meta.env.VITE_SUPABASE_URL": JSON.stringify("https://fixture.invalid") },
  plugins: [{
    name: "isolated-hero-transports",
    setup(builder) {
      builder.onResolve({ filter: /^@\/lib\/(auth|supabase)$|^wouter$/ }, args => ({ path: args.path, namespace: "fixture" }));
      builder.onResolve({ filter: /^@\/components\// }, args => /\/(feed-identity-name|dna-completion-prompt)$/.test(args.path)
        ? { path: path.resolve(`client/src/components/${args.path.split("/").pop()}.${args.path.endsWith("/feed-identity-name") ? "ts" : "tsx"}`) }
        : { path: args.path, namespace: "fixture" });
      builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path: name }) => {
        if (name.endsWith("/auth")) return { contents: `
          const user={id:"fixture-user",user_metadata:{first_name:"Wrong metadata name"}};
          export const useAuth=()=>({user});` };
        if (name.endsWith("/supabase")) return { contents: `
          export const supabase={
            auth:{getSession:async()=>({data:{session:{access_token:"fixture-only"}}})},
            from:table=>{
              const result={data:table==="users"?{first_name:window.heroFixture.firstName}
                :table==="dna_profiles"?{label:window.heroFixture.label,secondary_archetypes:["story_sharer","emotional_binger"]}
                :table==="login_streaks"?{current_streak:1}:null,count:table==="list_items"?934:null};
              const q={select:()=>q,eq:()=>q,single:()=>q,maybeSingle:()=>q,
                then:(resolve,reject)=>Promise.resolve(result).then(resolve,reject)};
              return q;
            }};` };
        if (name === "wouter") return { contents: `export const useLocation=()=>["/activity",url=>window.destination=url];` };
        return { contents: `
          import React from "react";
          export const DnaShareExperience=({onClose})=><button onClick={onClose}>Close share</button>;
          export const DnaCompletionPrompt=({onClick})=><button onClick={onClick}>Finish DNA</button>;
        `, loader: "jsx", resolveDir: process.cwd() };
      });
    },
  }],
});
const css = await postcss([tailwindcss({
  content: [{ raw: readFileSync(component, "utf8") + readFileSync("client/src/components/dna-completion-prompt.tsx", "utf8"), extension: "tsx" }],
})]).process("@tailwind base; @tailwind utilities;", { from: undefined });
const font = readFileSync("server/assets/Poppins-Bold.ttf").toString("base64");
const browser = await chromium.launch({
  headless: true, args: ["--no-sandbox"],
  ...(existsSync("/repl/tools/bin/chromium") ? { executablePath: "/repl/tools/bin/chromium" } : {}),
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setContent(`<style>${css.css}
    @font-face{font-family:Poppins;src:url(data:font/ttf;base64,${font});font-weight:700}
    h1{font-family:Poppins,sans-serif}
    </style><div style="padding:16px;max-width:864px;margin:auto"><div id="fixture"></div></div>`);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 390, 430, 768]) {
    await page.setViewportSize({ width, height: 1100 });
    for (const fontSize of [16, 20, 24]) {
      await page.evaluate(size => document.documentElement.style.fontSize = `${size}px`, fontSize);
      for (const label of ["The Comfort Rewatcher", "The Completionist", "The Emotional Binger", "The ExceptionallyLongEntertainmentCompletionist"]) {
        await page.evaluate(label => window.mountHero(label, "Heidi"), label);
        await page.getByTestId("feed-dna-title").waitFor();
        const geometry = await page.locator("h1").evaluate(heading => {
          const title = heading.getBoundingClientRect();
          const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
          const text = [];
          while (walker.nextNode()) {
            if (!walker.currentNode.textContent.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(walker.currentNode);
            text.push(...range.getClientRects());
          }
          return {
            fits: text.every(rect => rect.left >= title.left - 1 && rect.right <= title.right + 1),
            overflow: document.documentElement.scrollWidth > innerWidth,
            singleLine: title.height <= parseFloat(getComputedStyle(heading).lineHeight) + 1,
          };
        });
        assert.equal(geometry.fits, true, `${width}px/${fontSize}px/${label}: clipped text`);
        assert.equal(geometry.overflow, false);
        if (width >= 430 && fontSize === 16 && label === "The Comfort Rewatcher") assert.equal(geometry.singleLine, true, `${width}px: standard title and chevron should remain one line`);
        assert.equal(await page.getByText("with shades of", { exact: true }).count(), 0);
        assert.equal(await page.getByText("Tracked", { exact: true }).count(), 1);
        assert.equal(await page.getByText("934", { exact: true }).count(), 1);
        await page.getByText("#3", { exact: true }).waitFor();
        const share = page.getByRole("button", { name: "Share DNA", exact: true });
        assert.equal(await share.count(), 1, "Only the stats-row share action remains");
        assert.equal(await page.getByTestId("feed-dna-stats").getByRole("button", { name: "Share DNA", exact: true }).count(), 1);
        const tracked = await page.getByText("Tracked", { exact: true }).boundingBox();
        const shareBox = await share.boundingBox();
        assert(shareBox.x > tracked.x, "Share follows Tracked");
        assert.equal(await page.getByTestId("feed-dna-title").locator("svg").count(), 1);
        assert.equal(await page.getByText("View DNA ›", { exact: true }).count(), 0);
      }
    }
  }
  await page.getByTestId("feed-dna-title").click();
  assert.equal(await page.evaluate(() => window.destination), "/profile?tab=dna");
  await page.evaluate(() => { window.destination = null; });
  await page.getByTestId("feed-dna-title").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => window.destination), "/profile?tab=dna");
  await page.getByRole("button", { name: "Share DNA", exact: true }).click();
  await page.getByRole("button", { name: "Close share" }).click();
  await page.evaluate(() => window.mountHero(null, "Heidi"));
  await page.getByRole("heading", { name: "Welcome back Heidi" }).waitFor();
  assert.equal(await page.getByTestId("feed-dna-title").count(), 0);
  assert.equal(await page.getByRole("button", { name: "Share DNA", exact: true }).count(), 0);
  const completion = page.getByRole("button", { name: /Finish setting up your Entertainment DNA™ Profile to unlock your full entertainment identity\. Start/ });
  await completion.waitFor();
  for (const width of [320, 375, 390, 430, 768]) {
    await page.setViewportSize({ width, height: 1100 });
    assert.equal(await completion.evaluate(el => getComputedStyle(el).backgroundColor), "rgb(50, 32, 71)");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px: completion prompt overflow`);
  }
  await completion.click();
  assert.equal(await page.evaluate(() => window.destination), "/onboarding?resume=dna");
  assert.deepEqual(errors, []);
  console.log("PASS: 60 hero layouts, clickable title with chevron, mouse/keyboard DNA navigation, stats-row Share DNA, and incomplete-DNA onboarding.");
} finally {
  await browser.close();
}
