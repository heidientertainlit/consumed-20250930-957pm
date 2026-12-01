// Real production controls in an offline browser fixture. No auth bypasses,
// hosted database writes, or real accounts. Run build:app first for real CSS.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { chromium } from "playwright";

const fixture = `
import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import {StarRatingControl} from "./client/src/components/star-rating-control";
import {StarRater} from "./client/src/components/star-rater";
import {InlineFeedStarRater} from "./client/src/components/inline-feed-star-rater";
import {RatingStars} from "./client/src/components/rating-stars";
import {FinishedMediaFollowUpContent} from "./client/src/components/finished-media-follow-up";
import {Sheet,SheetContent,SheetTitle} from "./client/src/components/ui/sheet";
import {ShareRatingCard} from "./client/src/components/share-rating-card";
window.fx={commits:[],saved:[],canvas:[]};
const fillText=CanvasRenderingContext2D.prototype.fillText;
CanvasRenderingContext2D.prototype.fillText=function(text,...args){window.fx.canvas.push(String(text));return fillText.call(this,text,...args)};
function Fixture(){
 const p=new URLSearchParams(location.search),mode=p.get("mode")||"shared";
 const [value,setValue]=useState(p.has("value")?Number(p.get("value")):Number(localStorage.getItem("fixture-rating")||0));
 const [busy,setBusy]=useState(false);
 const change=next=>{window.fx.commits.push(next);setValue(next)};
 const save=()=>{localStorage.setItem("fixture-rating",String(value));window.fx.saved.push(value)};
 const control=<StarRatingControl value={value} onChange={change} disabled={busy} size={36}/>;
 const content=mode==="composer"?<StarRater value={value} onChange={change}/>:
   mode==="inline"?<InlineFeedStarRater value={value} onRate={change} disabled={busy}/>:
   mode==="finished"?<FinishedMediaFollowUpContent isOpen media={{title:"Offline fixture",mediaType:"movie"}} rating={value}
    reaction="" busy={busy} error={null} onRatingChange={change} onReactionChange={()=>{}} onSubmit={save} onClose={()=>{}}/>:control;
 return <main style={{padding:16}}>
  <h1>Isolated rating verification</h1>
  {mode==="share"?<ShareRatingCard isOpen onClose={()=>{}} mediaTitle="Offline fixture" rating={value} userName="Fixture"/>:
   mode==="sheet"?<Sheet open><SheetContent><SheetTitle>Offline sheet</SheetTitle>{control}</SheetContent></Sheet>:
   <div style={{width:p.get("width")?Number(p.get("width")):"100%",maxWidth:"100%"}}>{content}</div>}
  <button id="busy" onClick={()=>setBusy(x=>!x)}>Toggle busy</button>
  <button id="save" onClick={save}>Save fixture</button>
  <output id="value">{value}</output>
  <div id="display"><RatingStars value={value}/></div>
 </main>
}
createRoot(document.getElementById("root")).render(<Fixture/>);`;

const bundles = await Promise.all([true, false].map(async enabled => {
  const result = await build({
    stdin: { contents: fixture, loader: "tsx", resolveDir: process.cwd() },
    bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic",
    loader: { ".png": "dataurl" },
    define: { "process.env.NODE_ENV": '"development"', "import.meta.env": JSON.stringify({ VITE_QUARTER_STAR_RATINGS: String(enabled) }) },
  });
  return result.outputFiles[0].text;
}));
const cssFile = (await readdir("dist/public/assets")).find(name => /^index-.*\.css$/.test(name));
assert.ok(cssFile, "Build app CSS first");
const css = await readFile(`dist/public/assets/${cssFile}`);
const server = createServer((req, res) => {
  if (req.url === "/true.js" || req.url === "/false.js") {
    res.setHeader("Content-Type", "application/javascript");
    res.end(bundles[req.url === "/true.js" ? 0 : 1]);
  } else if (req.url === "/style.css") {
    res.setHeader("Content-Type", "text/css");res.end(css);
  } else {
    res.setHeader("Content-Type", "text/html");
    const enabled = !req.url.includes("enabled=false");
    res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><div id="root"></div><script src="/${enabled}.js"></script>`);
  }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on("pageerror", error => errors.push(error.message));
await page.route("**/*", route => route.request().url().startsWith(origin) || route.request().url().startsWith("data:")
  ? route.continue() : route.abort());
const visit = async query => {
  await page.goto(`${origin}/?value=0&${query}`);
  // A real open Sheet correctly hides background headings from accessibility.
  await page.locator("h1").waitFor({ state: "attached" });
};
const rate = value => page.getByRole("button", { name: `Rate ${value} out of 5`, exact: true });
const val = () => page.locator("#value").textContent().then(Number);
const commits = () => page.evaluate(() => window.fx.commits);
const expectValue = async value => {
  await page.waitForFunction(expected => Number(document.querySelector("#value").textContent) === expected, value);
  assert.equal(await val(), value);
};
const starBounds = () => rate(0.25).evaluate(el => Array.from(el.parentElement.parentElement.children).map(star => {
  const r=star.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};
}));
try {
  // All twenty values, −/+, keyboard, clear, and exact proportional display.
  await visit("");
  for (let i = 1; i <= 20; i++) {
    await rate(i / 4).focus();await page.keyboard.press("Enter");await expectValue(i / 4);
  }
  assert.equal((await commits()).length, 20);
  await page.getByRole("button", { name: "Decrease rating" }).click();
  await expectValue(4.75);
  await page.getByRole("button", { name: "Increase rating" }).click();
  await expectValue(5);
  assert.equal(await page.getByRole("button", { name: "Increase rating" }).isDisabled(), true);
  await rate(3.25).focus();await page.keyboard.press("Space");await expectValue(3.25);
  await page.locator("#save").click();
  await page.goto(origin);await expectValue(3.25);
  const clipped = await page.locator("#display svg").nth(7).evaluate(el => el.style.clipPath);
  assert.equal(clipped, "inset(0px 75% 0px 0px)");
  await page.getByRole("button", { name: "Clear", exact: true }).click();await expectValue(0);
  await page.getByRole("button", { name: "Increase rating" }).click();await expectValue(0.25);
  assert.equal(await page.getByRole("button", { name: "Decrease rating" }).isDisabled(), true);
  // Default-off build never exposes quarter hit areas.
  await visit("enabled=false");
  assert.equal(await rate(0.25).count(), 0);
  await rate(3.5).focus();await page.keyboard.press("Enter");await expectValue(3.5);
  await page.getByRole("button", { name: "Increase rating" }).click();await expectValue(4);
  // Real mouse drag, including release outside the original star.
  await visit("");
  let stars = await starBounds();
  await page.mouse.move(stars[0].x + 2, stars[0].y + 10);await page.mouse.down();
  await page.mouse.move(stars[3].x + stars[3].width * 0.625, stars[3].y + 10, { steps: 8 });
  await page.mouse.up();await expectValue(3.75);
  assert.deepEqual(await commits(), [3.75]);
  // CDP touch exercises React's actual touch events and synthetic mouse clicks.
  const cdp = await context.newCDPSession(page);
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", {
    type, touchPoints: type === "touchEnd" || type === "touchCancel" ? [] : [{ x, y, id: 11 }],
  });
  for (const mode of ["shared", "composer", "inline", "finished", "sheet"]) {
    await visit(`mode=${mode}`);
    await rate(0.25).waitFor({ state: "visible" });
    await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))));
    stars = await starBounds();
    const before = stars.map(star => [star.x, star.width]);
    await touch("touchStart", stars[0].x + 2, stars[0].y + 14);
    await touch("touchMove", stars[3].x + stars[3].width * 0.125, stars[3].y + 14);
    await touch("touchEnd");
    await expectValue(3.25);await page.waitForTimeout(850);
    assert.deepEqual(await commits(), [3.25], `${mode} touch commits once`);
    assert.deepEqual((await starBounds()).map(star => [star.x, star.width]), before, `${mode} stable geometry`);
    await touch("touchStart", stars[0].x + 2, stars[0].y + 14);
    await touch("touchCancel");
    assert.deepEqual(await commits(), [3.25], `${mode} canceled touch does not save`);
    await page.waitForTimeout(850);
    await touch("touchStart", stars[1].x + stars[1].width * 0.125, stars[1].y + 14);
    await touch("touchEnd");await expectValue(1.25);
    await page.waitForTimeout(850);
    assert.deepEqual(await commits(), [3.25, 1.25], `${mode} tap commits once`);
  }
  // Responsive and small recommendation-card widths; no misaligned hit targets.
  for (const width of [112, 160, 280]) {
    await visit(`width=${width}`);
    stars = await starBounds();
    for (let i = 0; i < 5; i++) {
      const drawn = await rate(i + 0.25).evaluate(el => {
        const r=el.parentElement.querySelector("svg").getBoundingClientRect();return {x:r.x,width:r.width};
      });
      assert.ok(Math.abs(drawn.width - stars[i].width) < 1, `aligned width ${width}`);
      assert.ok(Math.abs(drawn.x - stars[i].x) < 1, `aligned x ${width}`);
    }
    const overflow = await page.getByRole("group", { name: "Rating", exact: true }).evaluate(el => el.scrollWidth - el.clientWidth);
    assert.ok(overflow <= 1, `${width}px control overflow: ${overflow}`);
  }
  await visit("");
  await page.locator("#busy").click();
  assert.equal(await rate(3.25).isDisabled(), true);
  assert.equal(await page.getByRole("button", { name: "Increase rating" }).isDisabled(), true);
  assert.deepEqual(await commits(), []);
  // Use the real share-image renderer; record actual canvas text.
  for (const value of [0.25, 3.25, 3.75, 5]) {
    await page.goto(`${origin}/?mode=share&value=${value}`);
    await page.waitForFunction(expected => window.fx.canvas.includes(expected), `${value} / 5`);
  }
  await visit("value=0&width=280");
  await rate(3.75).focus();await page.keyboard.press("Enter");
  await mkdir("generated-artifacts/quarter-stars", { recursive: true });
  await page.screenshot({ path: "generated-artifacts/quarter-stars/control-mobile.png" });
  assert.deepEqual(errors, []);
  console.log("PASS: quarter and default-off builds; all 20 values; tap/mouse/touch drag; canceled touch; keyboard; −/+ limits; clear/reload; busy; stable narrow geometry; real share-canvas precision.");
} finally {
  await context.close();await browser.close();
  await new Promise(resolve => server.close(resolve));
}
