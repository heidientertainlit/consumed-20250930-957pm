// Actual profile JSX in isolation; no sign-in bypass, requests, or data writes.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { build } from "esbuild";
import { chromium } from "playwright";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import ts from "typescript";

const source = readFileSync("client/src/pages/user-profile.tsx", "utf8");
const parsed = ts.createSourceFile("profile.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let description, heading;
function visit(node) {
  if (ts.isFunctionDeclaration(node) && node.name?.text === "ExpandableProfileText") description = node.getText(parsed);
  if (ts.isJsxElement(node) && node.openingElement.tagName.getText(parsed) === "h2" && node.getText(parsed).includes("{archetypeName}")) {
    heading = node.getText(parsed);
  }
  ts.forEachChild(node, visit);
}
visit(parsed);
assert(description && heading, "Use the production description and archetype JSX");
const compiled = await build({
  stdin: {
    contents: `import React,{useState} from "react";
      import {createRoot} from "react-dom/client";
      import {ChevronDown,ChevronUp} from "lucide-react";
      ${description}
      function Fixture({text,name}){const archetypeName=name;return <>{${heading}}<ExpandableProfileText text={text} dark/></>;}
      let root;
      window.mount=(text,name="The Theory Crafter")=>{
        root?.unmount();root=createRoot(document.getElementById("root"));
        root.render(<Fixture text={text} name={name}/>);
      };`,
    resolveDir: process.cwd(), loader: "tsx",
  },
  bundle: true, write: false, format: "iife", jsx: "automatic",
});
const css = await postcss([tailwindcss({
  content: [{ raw: `${description}\n${heading}`, extension: "tsx" }],
})]).process("@tailwind base;@tailwind utilities;", { from: undefined });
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
    h2{font-family:Poppins,sans-serif}
    </style><main style="padding:32px;background:#241533"><div id="root"></div></main>`);
  await page.addScriptTag({ content: compiled.outputFiles[0].text });
  await page.evaluate(() => document.fonts.ready);
  const first = "You thrive on intricate mysteries and stories worth discussing.";
  const rest = "The rest of your profile stays here, including every detail and recommendation.";
  const text = `${first} ${rest}`;
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 600 });
    await page.evaluate(text => window.mount(text), text);
    const readMore = page.getByRole("button", { name: "Read more", exact: true });
    await readMore.waitFor();
    assert.equal(await readMore.getAttribute("aria-expanded"), "false");
    const title = page.getByRole("heading", { name: "The Theory Crafter", exact: true });
    assert(await title.evaluate(el => el.getBoundingClientRect().height <= parseFloat(getComputedStyle(el).lineHeight) + 1), "Theory Crafter fits on one line");
    assert.equal(await readMore.evaluate(el => el.parentElement.tagName), "P", "Read more belongs to the same paragraph");
    assert.equal(await readMore.evaluate(el => getComputedStyle(el).display), "inline-flex");
    assert.equal(await readMore.evaluate(el => parseFloat(getComputedStyle(el).marginTop)), 0);
    assert.equal(await readMore.locator("svg.lucide-chevron-down").count(), 1);
    assert.match(await page.locator("p").innerText(), /You thrive on/);
    assert(!(await page.locator("p").innerText()).includes(rest), "Remainder is collapsed, not deleted");
    await readMore.click();
    const showLess = page.getByRole("button", { name: "Show less", exact: true });
    assert.equal(await showLess.getAttribute("aria-expanded"), "true");
    assert((await page.locator("p").innerText()).includes(text), "Expansion retains the full profile");
    assert.equal(await showLess.locator("svg.lucide-chevron-up").count(), 1);
    await showLess.focus();
    await page.keyboard.press("Enter");
    await readMore.waitFor();
    assert(!(await page.locator("p").innerText()).includes(rest));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.evaluate(() => window.mount("You thrive on mysteries."));
  await page.getByRole("heading").waitFor();
  assert.equal(await page.getByRole("button").count(), 0, "Short text needs no expansion control");
  const long = "You thrive on " + "thoughtful storytelling ".repeat(15);
  await page.evaluate(text => window.mount(text), long);
  await page.getByRole("button", { name: "Read more", exact: true }).click();
  assert((await page.locator("p").innerText()).includes(long.trim()), "Unpunctuated text also expands in full");
  assert.deepEqual(errors, []);
  console.log("PASS: inline Read more/chevrons, expansion/collapse/keyboard, full text preservation, and single-line Theory Crafter at 320/390/768px.");
} finally {
  await browser.close();
}
