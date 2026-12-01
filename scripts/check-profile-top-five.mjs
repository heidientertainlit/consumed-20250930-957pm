// Real Top 5 component with isolated stateful transports; no auth bypass or network writes.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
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
              const scenario=window.fixtureScenario;
              const [rows,setRows]=useState(()=>scenario==="empty"?[]:scenario==="summary"
                ? ["movie","tv","book","music","podcast","game","youtube"].map(type=>({
                  media_type:type,revision:1,picks:[1,2].map(n=>({
                    title:type+" pick "+n,creator:"Author",media_type:type,external_source:"fixture",external_id:type+"-"+n,image_url:null
                  }))
                }))
                : [{media_type:"book",revision:1,picks:[1,2].map(n=>({
                title:"Book "+n,creator:"Author",media_type:"book",external_source:"googlebooks",external_id:String(n),image_url:null
              }))}]);
              const [saving,setSaving]=useState(false);
              const ready=["ready","summary","empty"].includes(scenario);
              return {
                query:{data:ready?rows:undefined,isSuccess:ready,
                  isPending:scenario==="loading",isError:scenario==="error",error:new Error("Fixture unavailable"),
                  refetch:()=>{window.retried=true;}},
                dnaRefresh:{isPending:Boolean(window.fixtureDnaPending)},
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
            ? 'import React from "react"; export const Link=props=><a {...props} onClick={event=>{props.onClick?.(event);if(!event.defaultPrevented){event.preventDefault();window.fixtureNavigation=props.href;}}}/>;'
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
  content: readdirSync("client/src/components")
    .filter(name => name.startsWith("profile-top-five") && name.endsWith(".tsx"))
    .map(name => ({ raw: readFileSync(`client/src/components/${name}`, "utf8"), extension: "tsx" })),
})]).process("@tailwind base; @tailwind utilities;", { from: undefined });
const browser = await chromium.launch({
  headless: true, args: ["--no-sandbox"],
  ...(existsSync("/repl/tools/bin/chromium") ? { executablePath: "/repl/tools/bin/chromium" } : {}),
});
const errors = [];
try {
  for (const width of [320, 375, 390, 768]) {
    const page = await browser.newPage({ viewport: { width, height: 850 }, hasTouch: true });
    page.on("pageerror", error => errors.push(error.message));
    await page.setContent(`<style>${css.css}</style><main style="padding:16px;background:#fbf8f5"><div id="root"></div></main>`);
    await page.addScriptTag({ content: result.outputFiles[0].text });
    const filters = page.getByRole("group", { name: "Top 5 media type", exact: true });
    const category = {
      inputValue: () => filters.locator('[aria-pressed="true"]').getAttribute("data-top-five-category"),
      isDisabled: () => filters.getByRole("button").first().isDisabled(),
      selectOption: async value => {
        const button = filters.locator(`[data-top-five-category="${value}"]`);
        await button.click();
        await page.waitForFunction(value => document.querySelector(`[data-top-five-category="${value}"]`)?.getAttribute("aria-pressed") === "true", value);
      },
    };
    const settleCarousel = () => page.getByTestId("profile-top-five-carousel").evaluate(el => new Promise((resolve, reject) => {
      let previous = -1, stable = 0, frames = 0;
      const tick = () => {
        stable = el.scrollLeft === previous ? stable + 1 : 0;
        previous = el.scrollLeft;
        if (stable >= 4) return resolve();
        if (++frames > 180) return reject(new Error("Poster carousel did not settle"));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }));
    const mouseReorder = async (from, to) => {
      await page.getByRole("button", { name: `Reorder ${from}`, exact: true }).scrollIntoViewIfNeeded();
      await page.getByRole("button", { name: `Reorder ${to}`, exact: true }).scrollIntoViewIfNeeded();
      await settleCarousel();
      const source = await page.getByRole("button", { name: `Reorder ${from}`, exact: true }).boundingBox();
      const target = await page.getByRole("button", { name: `Reorder ${to}`, exact: true }).boundingBox();
      assert.equal(await page.evaluate(({ x, y }) =>
        document.elementFromPoint(x, y)?.closest('[role="button"]')?.getAttribute("aria-label"),
      { x: source.x + source.width / 2, y: source.y + source.height / 2 }), `Reorder ${from}`, "Poster drag area is not covered by another control");
      await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
      await page.mouse.down();
      await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 12 });
      assert(await category.isDisabled(), "Categories lock during drag");
      assert(await page.getByRole("button", { name: /^Remove / }).evaluateAll(buttons => buttons.every(button => button.disabled)), "All removal controls lock during drag");
      await page.mouse.up();
    };
    const expectFirst = async title => {
      try {
        await page.waitForFunction(title => document.querySelector("ol a")?.getAttribute("aria-label") === `Open ${title} details`, title, { timeout: 5000 });
        await page.waitForFunction(() => document.querySelector("[data-top-five-category]")?.disabled === false);
      } catch (error) {
        console.error(await page.evaluate(() => ({
          titles: [...document.querySelectorAll("ol a")].map(a => a.getAttribute("aria-label")),
          saves: window.fixtureSaves.length,
          focused: document.activeElement?.getAttribute("aria-label"),
          notices: [...document.querySelectorAll('[role="status"],[aria-live]')].map(el => el.textContent),
        })));
        throw error;
      }
    };
    await filters.waitFor();
    const assertLightContrast = async locator => {
      const ratio = await locator.evaluate(el => {
        const luminance = rgb => rgb.map(c => {
          const s = c / 255;
          return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
        }).reduce((sum, c, index) => sum + c * [.2126, .7152, .0722][index], 0);
        const foreground = getComputedStyle(el).color.match(/[\d.]+/g).slice(0, 3).map(Number);
        let background = [251, 248, 245];
        for (let node = el; node; node = node.parentElement) {
          const rgba = getComputedStyle(node).backgroundColor.match(/[\d.]+/g)?.map(Number);
          if (rgba && (rgba.length === 3 || rgba[3] > 0)) {
            const alpha = rgba[3] ?? 1;
            background = rgba.slice(0, 3).map((c, i) => c * alpha + background[i] * (1 - alpha));
            break;
          }
        }
        const light = Math.max(luminance(background), luminance(foreground));
        const dark = Math.min(luminance(background), luminance(foreground));
        return (light + .05) / (dark + .05);
      });
      assert(ratio >= 4.5, `Text remains readable on the light background (${ratio.toFixed(2)}:1)`);
    };
    await assertLightContrast(page.getByRole("heading", { name: "My Top 5", exact: true }));
    await assertLightContrast(filters.locator('[aria-pressed="true"]'));
    await assertLightContrast(filters.locator('[data-top-five-category="book"]'));
    await assertLightContrast(page.locator("ol li p").first());
    await assertLightContrast(page.locator("ol li span[aria-label]").first());
    const settleDragMeasurements = () => page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await category.inputValue(), "all", "Default to the top pick from each type");
    assert.equal(await page.getByRole("link", { name: /^Open / }).count(), 1);
    assert.equal(await page.getByRole("link", { name: "Open Book 2 details", exact: true }).count(), 0, "All excludes second picks");
    assert.equal(await page.getByRole("button", { name: /^Add pick |^Remove |^Reorder / }).count(), 0, "Summary is not a separate editable ranking");
    const headingBox = await page.getByRole("heading", { name: "My Top 5", exact: true }).boundingBox();
    const filterBox = await filters.boundingBox();
    assert(filterBox.y >= headingBox.y + headingBox.height, "Pill filters sit beneath the heading like Trending Media");
    assert.equal(await filters.getByRole("button").count(), 8, "All and seven media types remain available");
    assert.equal(await page.getByRole("combobox").count(), 0, "Pills replace the dropdown");
    assert(await page.locator("section").evaluate(el => {
      const css = getComputedStyle(el);
      return parseFloat(css.borderRadius) >= 24 && css.backgroundColor === "rgb(255, 255, 255)";
    }), "Top 5 has the reference’s rounded white card");
    assert.doesNotMatch(await page.locator("section").innerText(), /\bLIVE\b/, "Personal picks are not a live chart");
    assert.doesNotMatch(await page.locator("section").innerText(), /\d+ of 5 picks/);
    const summaryCardBox = await page.getByTestId("profile-top-five-card").boundingBox();
    assert(summaryCardBox.height < (width < 640 ? 285 : 320), "Summary card stays compact for the profile tabs below");
    await page.evaluate(() => { window.fixtureDnaPending = true; window.mountTopFive(); });
    await filters.waitFor();
    assert.equal(await category.isDisabled(), false, "Background DNA refresh does not lock category selection");
    await category.selectOption("book");
    assert.equal(await page.locator("ol li").count(), 5);
    assert.equal(await page.locator("ol a").count(), 2);
    assert.doesNotMatch(await page.locator("section").innerText(), /\d+ of 5 picks/);
    assert.doesNotMatch(await page.locator("section").innerText(), /TMDB|googlebooks|Author/i);
    assert.equal(await page.getByRole("button", { name: /Edit Top 5|Actions for |Replace |Move / }).count(), 0);
    assert.equal(await page.getByRole("button", { name: /^Remove / }).count(), 2);
    assert.equal(await page.getByRole("button", { name: /^Reorder / }).count(), 2);
    assert.equal(await page.locator("ol li:has(a) > button").count(), 0, "No separate drag grips beneath posters");
    const posterDragBox = await page.getByRole("button", { name: "Reorder Book 1", exact: true }).boundingBox();
    const posterBox = await page.getByRole("link", { name: "Open Book 1 details", exact: true }).boundingBox();
    assert.equal(posterDragBox.height, posterBox.height, "The poster itself is the drag target");
    assert(posterBox.width <= (width < 640 ? 92 : 112), "Posters are slightly smaller");
    const categoryCardBox = await page.getByTestId("profile-top-five-card").boundingBox();
    const posterTitleBox = await page.locator("ol li p").first().boundingBox();
    assert(categoryCardBox.y + categoryCardBox.height - posterTitleBox.y - posterTitleBox.height <= 10,
      "Card ends closely beneath the poster title");
    const removeBox = await page.getByRole("button", { name: "Remove Book 1", exact: true }).boundingBox();
    const linkBox = await page.getByRole("link", { name: "Open Book 1 details", exact: true }).boundingBox();
    assert(removeBox.width >= 24 && removeBox.height >= 24, "Remove has a usable hit area");
    assert(removeBox.x >= linkBox.x && removeBox.y >= linkBox.y, "Remove stays on the poster, not below it");
    const slots = await page.locator("ol li").evaluateAll(items => items.map(item => {
      const box = item.getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top };
    }));
    assert(slots.every(slot => Math.abs(slot.top - slots[0].top) < 1), "Five slots share one row");
    const finalSlot = page.locator("ol li").last();
    await finalSlot.scrollIntoViewIfNeeded();
    const finalSlotBox = await finalSlot.boundingBox();
    assert(finalSlotBox.x >= 0 && finalSlotBox.x + finalSlotBox.width <= width, "Fifth slot is reachable within the poster carousel");
    await page.locator("ol li").first().scrollIntoViewIfNeeded();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (width === 390 && process.env.PROFILE_TOP_FIVE_SCREENSHOT) {
      await page.screenshot({ path: process.env.PROFILE_TOP_FIVE_SCREENSHOT });
    }
    await page.getByRole("link", { name: "Open Book 1 details", exact: true }).click();
    assert.equal(await page.evaluate(() => window.fixtureNavigation), "/media/book/googlebooks/1", "Poster still opens details");

    await page.locator("ol li").nth(2).getByRole("button").click();
    await page.getByRole("button", { name: "Choose duplicate", exact: true }).click();
    assert.match(await page.getByRole("dialog").innerText(), /already/);
    assert.equal(await page.evaluate(() => window.fixtureSaves.length), 0, "Duplicates never save");
    await page.getByRole("button", { name: "Choose test pick", exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll("ol a").length === 3);
    assert.equal(await category.isDisabled(), false, "Another pick can be added while DNA refresh is still running");
    assert.equal(await page.locator("ol li").nth(3).getByRole("button").isDisabled(), false,
      "The next empty slot is immediately available after saving");
    assert.equal(await page.evaluate(() => window.fixtureSaves[0].category), "book");
    assert.equal(await page.evaluate(() => window.fixtureSaves[0].revision), 1);
    let before = await page.evaluate(() => window.fixtureSaves.length);
    await mouseReorder("Book 2", "Book 1");
    await expectFirst("Book 2");
    assert.equal(await page.evaluate(() => window.fixtureSaves.length), before + 1, "Drop saves exactly once");
    await category.selectOption("all");
    await page.getByRole("link", { name: "Open Book 2 details", exact: true }).waitFor();
    assert.equal(await page.getByRole("link", { name: "Open Book 1 details", exact: true }).count(), 0, "Summary reflects the newly saved first pick");
    assert.equal(await page.evaluate(() => window.fixtureSaves.length), before + 1, "Opening All never writes");
    await category.selectOption("book");
    const keyboardGrip = page.getByRole("button", { name: "Reorder Book 2", exact: true });
    await keyboardGrip.focus();
    await page.keyboard.press("Space");
    await page.waitForFunction(() => document.querySelector("[data-top-five-category]")?.disabled === true);
    await settleDragMeasurements();
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(() => document.body.textContent.includes("Moving Book 2 to position 2"));
    await page.keyboard.press("Space");
    await expectFirst("Book 1");
    before = await page.evaluate(() => window.fixtureSaves.length);
    await page.getByRole("button", { name: "Reorder Book 1", exact: true }).focus();
    await page.keyboard.press("Space");
    await page.waitForFunction(() => document.querySelector("[data-top-five-category]")?.disabled === true);
    await settleDragMeasurements();
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(() => document.body.textContent.includes("Moving Book 1 to position 2"));
    await page.keyboard.press("Escape");
    await expectFirst("Book 1");
    assert.equal(await page.evaluate(() => window.fixtureSaves.length), before, "Cancel never saves");
    await page.getByRole("button", { name: "Reorder Book 1", exact: true }).focus();
    await page.keyboard.press("Space");
    await page.waitForFunction(() => document.querySelector("[data-top-five-category]")?.disabled === true);
    await page.keyboard.press("Space");
    assert.equal(await page.evaluate(() => window.fixtureSaves.length), before, "Same-position drop never saves");
    if (width === 390) {
      await page.getByRole("button", { name: "Reorder Book 2", exact: true }).scrollIntoViewIfNeeded();
      await page.getByRole("button", { name: "Reorder Book 1", exact: true }).scrollIntoViewIfNeeded();
      await settleCarousel();
      const source = await page.getByRole("button", { name: "Reorder Book 2", exact: true }).boundingBox();
      const target = await page.getByRole("button", { name: "Reorder Book 1", exact: true }).boundingBox();
      const cdp = await page.context().newCDPSession(page);
      const x = source.x + source.width / 2, y = source.y + source.height / 2;
      const dx = target.x + target.width / 2 - x;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
      await page.waitForTimeout(250);
      for (let step = 1; step <= 12; step++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + dx * step / 12, y, id: 1 }] });
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expectFirst("Book 2");
      assert.equal(await page.evaluate(() => window.fixtureSaves.length), before + 1, "Touch drop saves once");
      await cdp.detach();
    }
    await page.getByRole("button", { name: "Remove Book 2", exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll("ol a").length === 2);
    assert.equal(await page.evaluate(() => window.fixtureNavigation), "/media/book/googlebooks/1", "Drag and remove never activate poster navigation");
    await page.locator("ol li").nth(2).getByRole("button").click();
    await page.getByRole("button", { name: "Choose test pick", exact: true }).click();
    await page.getByRole("link", { name: "Open Book 4 details", exact: true }).waitFor();
    await page.getByRole("button", { name: "Remove Book 1", exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll("ol a").length === 2);

    await category.selectOption("movie");
    assert.equal(await page.getByRole("button", { name: /^Reorder |^Remove / }).count(), 0);
    assert.equal(await page.locator("ol li").count(), 5);
    assert.equal(await page.locator("ol a").count(), 0);
    for (let count = 0; count < 5; count++) {
      await page.locator("ol li").nth(count).getByRole("button").click();
      await page.getByRole("button", { name: "Choose test pick", exact: true }).click();
      await page.waitForFunction(count => document.querySelectorAll("ol a").length === count, count + 1);
    }
    assert.equal(await page.locator("ol a").count(), 5);
    assert.equal(await page.getByRole("button", { name: /^Add pick / }).count(), 0, "No sixth add action");
    await category.selectOption("book");
    assert.equal(await page.locator("ol a").count(), 2, "Other category picks survive");
    await category.selectOption("all");
    assert.equal(await page.getByRole("link", { name: /^Open / }).count(), 2, "All contains one first pick per populated category");
    await page.getByRole("link", { name: "Open Book 3 details", exact: true }).waitFor();
    await page.getByRole("link", { name: "Open Movie 5 details", exact: true }).waitFor();
    await category.selectOption("book");
    await page.evaluate(() => { window.fixtureSaveError = true; });
    before = await page.evaluate(() => window.fixtureSaves.length);
    await mouseReorder("Book 4", "Book 3");
    await page.getByRole("alert").filter({ hasText: "Fixture save failed" }).waitFor();
    await assertLightContrast(page.getByRole("alert").filter({ hasText: "Fixture save failed" }));
    await expectFirst("Book 3");
    assert.equal(await page.evaluate(() => window.fixtureSaves.length), before, "Failed reorder never persists");
    await page.getByRole("button", { name: "Remove Book 4", exact: true }).click();
    await page.getByRole("alert").filter({ hasText: "Fixture save failed" }).waitFor();
    assert.equal(await page.locator("ol a").count(), 2, "Failed saves preserve visible picks");
    await page.evaluate(() => { window.fixtureSaveError = false; });
    if (width === 320) {
      await page.evaluate(() => { window.fixtureSaveDelay = 300; });
      await page.getByRole("button", { name: "Remove Book 4", exact: true }).click();
      assert(await category.isDisabled(), "Categories stay locked while saving");
      assert(await page.locator("ol li").nth(2).getByRole("button").isDisabled(), "Adding waits for the active save");
      await page.waitForFunction(() => document.querySelectorAll("ol a").length === 1);
      await page.evaluate(() => { window.fixtureSaveDelay = 0; });
    }

    await page.evaluate(() => window.mountTopFive(false));
    await filters.waitFor();
    assert.equal(await page.getByRole("button", { name: /Edit Top 5|Reorder |Remove |Replace / }).count(), 0);
    assert.equal(await page.getByRole("button", { name: /^Add pick |^Remove |^Reorder / }).count(), 0, "Visitors cannot add");
    await category.selectOption("movie");
    assert.equal(await page.locator("ol li").count(), 5);
    assert.equal(await page.locator("ol").getByRole("button").count(), 0, "Empty visitor slots are noninteractive");
    await page.evaluate(() => window.mountTopFive(true, "summary"));
    await filters.waitFor();
    assert.equal(await category.inputValue(), "all");
    const summaryLinks = page.getByRole("link", { name: /^Open / });
    assert.equal(await summaryLinks.count(), 7, "All seven populated types are reachable");
    for (const type of ["movie", "tv", "book", "music", "podcast", "game", "youtube"]) {
      assert.equal(await page.getByRole("link", { name: `Open ${type} pick 1 details`, exact: true }).count(), 1);
      assert.equal(await page.getByRole("link", { name: `Open ${type} pick 2 details`, exact: true }).count(), 0);
    }
    const summarySlots = await summaryLinks.evaluateAll(links => links.map(link => {
      const rect = link.getBoundingClientRect(); return { top: rect.top, width: rect.width };
    }));
    assert(summarySlots.every(slot => Math.abs(slot.top - summarySlots[0].top) < 1), "All stays a compact single row");
    assert(summarySlots.every(slot => slot.width > 30), "Seven types never squeeze posters into tiny columns");
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Only the poster row may scroll");
    const lastSummary = page.getByRole("link", { name: "Open youtube pick 1 details", exact: true });
    await lastSummary.scrollIntoViewIfNeeded();
    const lastBox = await lastSummary.boundingBox();
    assert(lastBox.x >= 0 && lastBox.x + lastBox.width <= width, "Last summary pick scrolls into view");
    assert.equal(await page.evaluate(() => window.fixtureSaves.length), 0);
    if (width === 390 && process.env.PROFILE_TOP_FIVE_ALL_SCREENSHOT) {
      await summaryLinks.first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: process.env.PROFILE_TOP_FIVE_ALL_SCREENSHOT });
    }
    await page.evaluate(() => window.mountTopFive(true, "empty"));
    await filters.waitFor();
    assert.equal(await page.getByRole("link", { name: /^Open / }).count(), 0, "Empty All invents no picks");
    await category.selectOption("movie");
    assert.equal(await page.getByRole("button", { name: /^Add pick / }).count(), 5, "Empty summaries still allow starting a category");
    await page.evaluate(() => window.mountTopFive(true, "loading"));
    await page.getByLabel("Loading Top 5").waitFor();
    assert.equal(await filters.count(), 0);
    await page.evaluate(() => window.mountTopFive(true, "error"));
    await page.getByRole("alert").waitFor();
    await assertLightContrast(page.getByRole("alert").locator("p").first());
    assert.equal(await filters.count(), 0);
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    assert(await page.evaluate(() => window.retried));
    await page.close();
    console.log(`PASS ${width}px: rounded white card, category pills, readable titles, first-pick summary, reachable poster carousel, and preserved owner/visitor/edit/save behavior${width === 390 ? ", real touch sorting" : ""}.`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
