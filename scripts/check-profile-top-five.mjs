// Real Top 5 component with isolated stateful transports; no auth bypass or network writes.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { build } from "esbuild";
import { chromium } from "playwright";
import postcss from "postcss";
import tailwindcss from "tailwindcss";

const component = "client/src/components/profile-top-five.tsx";
const result = await build({
  stdin: {
    contents: `import React from "react"; import {createRoot} from "react-dom/client";
      import {ProfileTopFive} from "./${component}";
      let root;
      window.mountTopFive=(owner=true,scenario="ready")=>{
        root?.unmount();
        window.fixtureScenario=scenario; window.fixtureSaves=[]; window.fixtureSerial=2;
        root=createRoot(document.getElementById("root"));
        root.render(<ProfileTopFive userId="owner" isOwnProfile={owner}/>);
      };
      window.mountTopFive();`,
    resolveDir: process.cwd(), loader: "tsx",
  },
  bundle: true, write: false, format: "iife", platform: "browser", jsx: "automatic",
  plugins: [{
    name: "isolated-top-five",
    setup(builder) {
      builder.onResolve({ filter: /^@\/lib\/profile-top-five$/ }, () => ({
        path: `${process.cwd()}/client/src/lib/profile-top-five.ts`,
      }));
      builder.onResolve({ filter: /^(?:@\/hooks\/use-profile-top-fives|@\/components\/profile-top-five-picker|wouter)$/ }, args => ({
        path: args.path, namespace: "fixture",
      }));
      builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
        contents: path.includes("use-profile-top-fives")
          ? `import {useState} from "react";
            export function useProfileTopFives() {
              const [rows,setRows]=useState([{media_type:"book",revision:1,picks:[1,2].map(n=>({
                title:"Book "+n,creator:"Author",media_type:"book",external_source:"googlebooks",external_id:String(n),image_url:null
              }))}]);
              const [saving,setSaving]=useState(false);
              const scenario=window.fixtureScenario;
              return {
                query:{data:scenario==="ready"?rows:undefined,isSuccess:scenario==="ready",
                  isPending:scenario==="loading",isError:scenario==="error",error:new Error("Fixture unavailable"),
                  refetch:()=>{window.retried=true;}},
                dnaRefresh:{},
                save:{isPending:saving,mutateAsync:async row=>{
                  setSaving(true);
                  try {
                    if(window.fixtureSaveDelay)await new Promise(r=>setTimeout(r,window.fixtureSaveDelay));
                    if(window.fixtureSaveError)throw new Error("Fixture save failed");
                    window.fixtureSaves.push(row);
                    setRows(current=>[...current.filter(r=>r.media_type!==row.category),
                      {...row,media_type:row.category,revision:row.revision+1}]);
                  }finally{setSaving(false);}
                }}
              };
            }`
          : path === "wouter"
            ? 'import React from "react"; export const Link=props=><a {...props}/>;'
            : `import React,{useState} from "react";
              export function ProfileTopFivePicker(props){
                const [error,setError]=useState("");
                if(!props.open)return null;
                const choose=async duplicate=>{
                  const n=duplicate?1:++window.fixtureSerial;
                  const message=await props.onChoose({title:(props.category==="book"?"Book ":"Movie ")+n,
                    media_type:props.category,external_source:props.category==="book"?"googlebooks":"tmdb",external_id:String(n)});
                  if(message)setError(message);else{setError("");props.onOpenChange(false);}
                };
                return <div role="dialog" aria-label="Isolated picker">
                  {error&&<p role="alert">{error}</p>}
                  <button disabled={props.isPending} onClick={()=>choose(false)}>Choose test pick</button>
                  <button disabled={props.isPending} onClick={()=>choose(true)}>Choose duplicate</button>
                  <button onClick={()=>props.onOpenChange(false)}>Close picker</button>
                </div>;
              }`,
        loader: "jsx", resolveDir: process.cwd(),
      }));
    },
  }],
});
const css = await postcss([tailwindcss({
  content: [{ raw: readFileSync(component, "utf8"), extension: "tsx" }],
})]).process("@tailwind base; @tailwind utilities;", { from: undefined });
const browser = await chromium.launch({
  headless: true, args: ["--no-sandbox"],
  ...(existsSync("/repl/tools/bin/chromium") ? { executablePath: "/repl/tools/bin/chromium" } : {}),
});
const errors = [];
try {
  for (const width of [320, 375, 390, 768]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    page.on("pageerror", error => errors.push(error.message));
    await page.setContent(`<style>${css.css}</style><main style="padding:32px;background:#241533"><div id="root"></div></main>`);
    await page.addScriptTag({ content: result.outputFiles[0].text });
    const edit = page.getByRole("button", { name: "Edit Top 5", exact: true });
    const openActions = async title => {
      const trigger = page.getByRole("button", { name: `Actions for ${title}`, exact: true });
      if (await trigger.getAttribute("aria-expanded") !== "true") await trigger.click();
    };
    await edit.waitFor();
    const category = page.getByRole("combobox");
    assert.equal(await category.inputValue(), "book", "Keep first-populated category selection");
    assert.equal(await page.locator("ol li").count(), 5);
    assert.equal(await page.locator("ol a").count(), 2);
    assert.match(await page.locator("section").innerText(), /2 of 5 picks/);
    assert.doesNotMatch(await page.locator("section").innerText(), /TMDB|googlebooks|Author/i);
    assert.equal(await page.getByRole("button", { name: /Move |Remove |Replace / }).count(), 0);
    const slots = await page.locator("ol li").evaluateAll(items => items.map(item => {
      const box = item.getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top };
    }));
    assert(slots.every(slot => slot.left >= 0 && slot.right <= width), "All five slots fit the viewport");
    assert(slots.every(slot => Math.abs(slot.top - slots[0].top) < 1), "Five slots share one row");
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (width === 390 && process.env.PROFILE_TOP_FIVE_SCREENSHOT) {
      await page.screenshot({ path: process.env.PROFILE_TOP_FIVE_SCREENSHOT });
    }

    await page.locator("ol li").nth(2).getByRole("button").click();
    await page.getByRole("button", { name: "Choose duplicate", exact: true }).click();
    assert.match(await page.getByRole("dialog").innerText(), /already/);
    assert.equal(await page.evaluate(() => window.fixtureSaves.length), 0, "Duplicates never save");
    await page.getByRole("button", { name: "Choose test pick", exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll("ol a").length === 3);
    assert.equal(await page.evaluate(() => window.fixtureSaves[0].category), "book");
    assert.equal(await page.evaluate(() => window.fixtureSaves[0].revision), 1);
    await edit.click();
    await openActions("Book 1");
    assert(await page.getByRole("button", { name: "Move Book 1 earlier", exact: true }).isDisabled());
    await page.keyboard.press("Escape");
    assert.equal(await page.getByRole("button", { name: "Actions for Book 1", exact: true }).getAttribute("aria-expanded"), "false");
    await openActions("Book 2");
    await page.getByRole("button", { name: "Move Book 2 earlier", exact: true }).click();
    await page.waitForFunction(() => document.querySelector("ol a")?.getAttribute("aria-label") === "Open Book 2 details");
    await openActions("Book 2");
    await page.getByRole("button", { name: "Replace Book 2", exact: true }).click();
    await page.getByRole("button", { name: "Choose test pick", exact: true }).click();
    await page.getByRole("link", { name: "Open Book 4 details", exact: true }).waitFor();
    await openActions("Book 1");
    await page.getByRole("button", { name: "Remove Book 1", exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll("ol a").length === 2);
    await page.getByRole("button", { name: "Finish editing Top 5", exact: true }).click();
    assert.equal(await page.getByRole("button", { name: /Move |Remove |Replace / }).count(), 0);

    await edit.click();
    await category.selectOption("movie");
    assert.equal(await page.getByRole("button", { name: /Move |Remove |Replace / }).count(), 0);
    assert.equal(await page.locator("ol li").count(), 5);
    assert.equal(await page.locator("ol a").count(), 0);
    for (let count = 0; count < 5; count++) {
      await page.locator("ol li").nth(count).getByRole("button").click();
      await page.getByRole("button", { name: "Choose test pick", exact: true }).click();
      await page.waitForFunction(count => document.querySelectorAll("ol a").length === count, count + 1);
    }
    assert.match(await page.locator("section").innerText(), /5 of 5 picks/);
    assert.equal(await page.locator("ol").getByRole("button").count(), 0, "No sixth add action");
    await category.selectOption("book");
    assert.equal(await page.locator("ol a").count(), 2, "Other category picks survive");
    await page.evaluate(() => { window.fixtureSaveError = true; });
    await edit.click();
    await openActions("Book 4");
    await page.getByRole("button", { name: "Remove Book 4", exact: true }).click();
    await page.getByRole("alert").filter({ hasText: "Fixture save failed" }).waitFor();
    assert.equal(await page.locator("ol a").count(), 2, "Failed saves preserve visible picks");
    await page.evaluate(() => { window.fixtureSaveError = false; });
    if (width === 320) {
      await page.evaluate(() => { window.fixtureSaveDelay = 300; });
      await openActions("Book 4");
      await page.getByRole("button", { name: "Remove Book 4", exact: true }).click();
      assert(await category.isDisabled(), "Categories stay locked while saving");
      assert(await page.locator("ol li").nth(2).getByRole("button").isDisabled(), "Adding waits for the active save");
      await page.waitForFunction(() => document.querySelectorAll("ol a").length === 1);
      await page.evaluate(() => { window.fixtureSaveDelay = 0; });
    }

    await page.evaluate(() => window.mountTopFive(false));
    await page.getByRole("combobox").waitFor();
    assert.equal(await page.getByRole("button", { name: /Edit Top 5|Move |Remove |Replace / }).count(), 0);
    assert.equal(await page.locator("ol").getByRole("button").count(), 0, "Visitors cannot add");
    await page.getByRole("combobox").selectOption("movie");
    assert.equal(await page.locator("ol li").count(), 5);
    assert.equal(await page.locator("ol").getByRole("button").count(), 0, "Empty visitor slots are noninteractive");
    await page.evaluate(() => window.mountTopFive(true, "loading"));
    await page.getByLabel("Loading Top 5").waitFor();
    assert.equal(await page.getByRole("combobox").count(), 0);
    await page.evaluate(() => window.mountTopFive(true, "error"));
    await page.getByRole("alert").waitFor();
    assert.equal(await page.getByRole("combobox").count(), 0);
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    assert(await page.evaluate(() => window.retried));
    await page.close();
    console.log(`PASS ${width}px: five slots, dropdown, count, add/duplicate, edit/reorder/replace/remove, category persistence, full list, failed save, visitor and loading/error states.`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
