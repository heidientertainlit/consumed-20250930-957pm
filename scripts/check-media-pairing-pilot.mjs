// Real component + real request helper + real handler with controlled transport.
// No real accounts, provider requests, project DB, or production writes.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { build } from "esbuild";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import { chromium } from "playwright";
import { createPairingHandler } from "../supabase/functions/_shared/media-pairing-handler.ts";

const root = process.cwd();
let rows = [], operations = [], failList = false, failSave = false;
const handler = createPairingHandler({
  authenticate: async token => token === "fixture-token" ? "fixture-user" : null,
  list: async () => { if (failList) throw new Error("Unavailable"); return rows; },
  verify: async item => ({ ...item, title: item.type === "book" ? "Verified book" : "Verified movie" }),
  save: async (_, item) => {
    if (failSave) throw new Error("Storage failure");
    rows = [...rows, { id: `row-${rows.length}`, suggested_title: item.title, suggested_media_type: item.type,
      suggested_external_source: item.source, suggested_external_id: item.externalId }];
  },
  remove: async (_, item) => { rows = rows.filter(r => r.suggested_external_id !== item.externalId); },
});
const doubles = {
  "@/lib/auth": `export const useAuth=()=>({session:{user:{id:"fixture-user"},access_token:"fixture-token"}});`,
  "@/lib/supabase": `export const supabase={functions:{invoke:async(name,{body})=>{
    const r=await fetch("/pairing",{method:"POST",headers:{Authorization:"Bearer fixture-token"},body:JSON.stringify(body)});
    if(!r.ok)return {data:null,error:{context:r}};return {data:await r.json(),error:null};
  }}};`,
  "@/components/media-search-panel": `export async function requestMediaSearch({query,type,signal}){
    const r=await fetch("/search",{method:"POST",body:JSON.stringify({query,type}),signal});return r.json();
  }`,
};
const bundle = await build({
  stdin: { contents: `
    import React from "react";import {createRoot} from "react-dom/client";import {useLocation,Link} from "wouter";
    import {CommunityMediaPilot} from "./client/src/components/community-media-pilot";
    import MoreLikeThis from "./client/src/components/more-like-this";
    import {isPairingPilot} from "./shared/media-pairing";
    const slots=[0,1,2,3].map(i=>({key:"slot"+i,status:"ready",item:{title:"Automatic "+i,type:"tv",poster_url:"",
      external_source:"tmdb",external_id:String(600+i)}}));
    function App(){const [path]=useLocation();const pending=location.search.includes("pending");
      const props={slots:pending?[]:slots,isGenerating:pending,onAdd:item=>document.getElementById("added").textContent=item.title};
      const pilot=isPairingPilot({type:"tv",source:"tmdb",externalId:path.split("/").pop()});
      return <main style={{padding:"20px 16px",maxWidth:620,margin:"auto",background:"linear-gradient(to right,#0a0a0f,#12121f,#2d1f4e)",minHeight:"100vh"}}>
        <h1 style={{color:"white",fontSize:24,marginBottom:24}}>The Hunting Wives</h1>
        {pilot?<CommunityMediaPilot {...props}/>:<MoreLikeThis {...props} appearance="inverse"/>}
        <Link href="/media/tv/tmdb/30957" id="other-title">Other title</Link><output id="added"/>
      </main>;}
    createRoot(document.getElementById("root")).render(<App/>);`, loader: "tsx", resolveDir: root },
  bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic",
  alias: { "@": `${root}/client/src`, "@shared": `${root}/shared` },
  plugins: [{ name: "controlled-services", setup(api) {
    api.onResolve({ filter: /.*/ }, ({ path }) => path in doubles ? { path, namespace: "double" } : undefined);
    api.onLoad({ filter: /.*/, namespace: "double" }, ({ path }) => ({ contents: doubles[path], loader: "tsx" }));
  } }],
});
const css = await postcss([tailwindcss({ config: `${root}/tailwind.config.ts` })])
  .process(await readFile("client/src/index.css", "utf8"), { from: "client/src/index.css" });
const server = createServer(async (req, res) => {
  try {
    if (req.url === "/test.js") { res.setHeader("Content-Type", "text/javascript"); return res.end(bundle.outputFiles[0].text); }
    if (req.url === "/pairing" || req.url === "/search") {
      let text = ""; for await (const chunk of req) text += chunk;
      const body = JSON.parse(text);
      if (req.url === "/search") {
        operations.push({ action: "search", ...body });
        if (body.query === "slow") await new Promise(r => setTimeout(r, 650));
        const results = [{ title: body.query === "slow" ? "Stale title" : "Selected title", type: body.type,
          external_source: body.type === "book" ? "googlebooks" : "tmdb", external_id: body.type === "book" ? "book123" : "123" }];
        res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify(results));
      }
      operations.push(body);
      const response = await handler(new Request("https://fixture.invalid", {
        method: "POST", headers: { authorization: req.headers.authorization || "" }, body: text,
      }));
      res.statusCode = response.status;
      res.setHeader("Content-Type", "application/json"); return res.end(await response.text());
    }
    res.setHeader("Content-Type", "text/html");
    res.end(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css.css}</style><style>body{margin:0}</style><div id="root"></div><script src="/test.js"></script>`);
  } catch (error) { res.statusCode = 500; res.end(String(error)); }
});
await new Promise(resolve => server.listen(8099, "0.0.0.0", resolve));
const browser = await chromium.launch({ executablePath: "/repl/tools/bin/chromium", args: ["--no-sandbox"] });
const errors = [];
await mkdir("generated-artifacts/media-pairing-pilot", { recursive: true });
try {
  const page = await browser.newPage();
  page.on("pageerror", e => errors.push(e.message));
  for (const width of [320, 390, 768]) {
    rows = []; operations = []; failList = false; failSave = false;
    await page.setViewportSize({ width, height: 844 });
    await page.goto("http://127.0.0.1:8099/media/tv/tmdb/244447");
    await page.getByRole("heading", { name: "More from the Consumed Community" }).waitFor();
    assert.equal(await page.locator('[data-testid^="similar-media-"]').filter({ has: page.locator('a') }).count(), 2);
    await page.getByTestId("community-suggest-title").waitFor({ state: "visible" });
    assert.equal(await page.getByRole("button", { name: "Suggest a similar title", exact: true }).count(), 1);
    assert.equal(await page.getByText("Automatic pick", { exact: true }).count(), 0);
    const plus = await page.getByTestId("community-suggest-title").boundingBox();
    assert.ok(plus.x >= 0 && plus.x + plus.width <= width, "Plus remains visible on mobile");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.getByRole("button", { name: "Add Automatic 0 to list" }).click();
    assert.equal(await page.locator("#added").textContent(), "Automatic 0");
    await page.getByTestId("community-suggest-title").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("Type at least two characters to search.").waitFor();
    const input = dialog.getByRole("textbox");
    await input.fill("picked");
    const suggest = dialog.getByRole("button", { name: "Suggest Selected title", exact: true });
    await suggest.waitFor(); await suggest.click();
    await dialog.getByText("Suggestion submitted", { exact: true }).waitFor();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].suggested_title, "Verified movie", "Persist catalog truth, not supplied UI title");
    assert.ok(operations.some(op => op.action === "submit" && op.source.externalId === "244447"));
    await dialog.getByRole("button", { name: "Selected title, already in your suggestions" }).waitFor();
    assert.equal(await dialog.getByRole("button", { name: "Selected title, already in your suggestions" }).isDisabled(), true);
    // Cross-media selection uses the same confirmed-submit contract.
    await dialog.getByRole("button", { name: "Books", exact: true }).click();
    await dialog.getByRole("button", { name: "Suggest Selected title", exact: true }).click();
    await dialog.getByText("Verified book", { exact: true }).waitFor();
    assert.equal(rows.length, 2);
    if (width === 390) await page.screenshot({ path: "generated-artifacts/media-pairing-pilot/picker-mobile.jpg" });
    await dialog.getByRole("button", { name: "Remove your suggestion Verified movie" }).click();
    await dialog.getByText("Your suggestion was removed", { exact: true }).waitFor();
    assert.equal(rows.length, 1);
    // A failed save must not create fake success or add a public poster.
    await dialog.getByRole("button", { name: "Movies", exact: true }).click();
    failSave = true;
    await dialog.getByRole("button", { name: "Suggest Selected title", exact: true }).click();
    await dialog.getByRole("alert").filter({ hasText: "hasn't been confirmed" }).waitFor();
    assert.equal(await dialog.getByText("Suggestion submitted", { exact: true }).count(), 0);
    failSave = false;
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await page.locator('[role="dialog"]').waitFor({ state: "detached" });
    assert.equal(await page.locator('[data-testid^="similar-media-"]').filter({ has: page.locator('a') }).count(), 2);
    if (width === 390) await page.screenshot({ path: "generated-artifacts/media-pairing-pilot/row-mobile.jpg" });
    // List failures fail closed, expose Retry, then recover real own submissions.
    failList = true;
    await page.getByTestId("community-suggest-title").click();
    await dialog.getByRole("button", { name: "Retry" }).waitFor();
    await input.fill("another");
    await dialog.getByRole("button", { name: "Suggest Selected title", exact: true }).waitFor();
    assert.equal(await dialog.getByRole("button", { name: "Suggest Selected title", exact: true }).isDisabled(), true);
    failList = false;
    await dialog.getByRole("button", { name: "Retry" }).click();
    await dialog.getByText("Verified book", { exact: true }).waitFor();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    // Existing title behavior remains the original component with four cards.
    await page.locator("#other-title").click();
    await page.getByRole("heading", { name: "More like this", exact: true }).waitFor();
    assert.equal(await page.getByTestId("community-suggest-title").count(), 0);
    assert.equal(await page.locator('[data-testid^="similar-media-"]').filter({ has: page.locator('a') }).count(), 4);
    console.log(`PASS pilot UI + private submit/remove/error lifecycle at ${width}px`);
  }
  await page.goto("http://127.0.0.1:8099/media/tv/tmdb/244447?pending");
  await page.getByTestId("community-suggest-title").click();
  await page.getByRole("dialog").waitFor();
  assert.equal(await page.getByTestId("similar-media-pending-0").count(), 1);
  assert.deepEqual(errors, []);
  console.log("PASS plus remains usable during generation; no browser errors");
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
