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
let description, heading, subtitle, groupOpening;
function visit(node) {
  if (ts.isFunctionDeclaration(node) && node.name?.text === "ExpandableProfileText") description = node.getText(parsed);
  if (ts.isJsxElement(node) && node.openingElement.tagName.getText(parsed) === "h2" && node.getText(parsed).includes("{archetypeName}")) {
    heading = node.getText(parsed);
  }
  if (ts.isJsxElement(node) && node.openingElement.getText(parsed).includes('data-testid="dna-secondary-archetypes"')) {
    subtitle = node.getText(parsed);
  }
  if (ts.isJsxElement(node) && node.openingElement.getText(parsed).includes('data-testid="dna-archetype-group"')) {
    groupOpening = node.openingElement.getText(parsed);
  }
  ts.forEachChild(node, visit);
}
visit(parsed);
assert(description && heading && subtitle && groupOpening, "Use the production description, archetype and subtitle JSX");
const compiled = await build({
  stdin: {
    contents: `import React,{useState} from "react";
      import {createRoot} from "react-dom/client";
      import {ChevronDown,ChevronUp,MessageCircle,Sparkles} from "lucide-react";
      ${description}
      function Fixture({text,name}){const archetypeName=name;const names=name==="The Comfort Rewatcher"?["Theory Crafter","Story Sharer"]:["Comfort Rewatcher","Story Sharer"];return <>${groupOpening}{${heading}}{${subtitle}}</div><ExpandableProfileText text={text} dark/></>;}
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
  content: [{ raw: `${description}\n${heading}\n${subtitle}\n${groupOpening}`, extension: "tsx" }],
})]).process("@tailwind base;@tailwind utilities;", { from: undefined });
const font = readFileSync("server/assets/Poppins-SemiBold.ttf").toString("base64");
const browser = await chromium.launch({
  headless: true, args: ["--no-sandbox"],
  ...(existsSync("/repl/tools/bin/chromium") ? { executablePath: "/repl/tools/bin/chromium" } : {}),
});
try {
  const page = await browser.newPage();
  const copy = page.locator("#root > p");
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setContent(`<style>${css.css}
    @font-face{font-family:Poppins;src:url(data:font/ttf;base64,${font});font-weight:600}
    </style><main style="padding:32px;background:#241533"><div id="root"></div></main>`);
  await page.addScriptTag({ content: compiled.outputFiles[0].text });
  await page.evaluate(() => document.fonts.ready);
  const first = "You thrive on intricate mysteries and stories worth discussing.";
  const rest = "The rest of your profile stays here, including every detail and recommendation.";
  const text = `${first} ${rest}`;
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 600 });
    await page.evaluate(text => window.mount(text), text);
    const readMore = page.getByRole("button", { name: "Read More", exact: true });
    await readMore.waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await readMore.getAttribute("aria-expanded"), "false");
    const title = page.getByRole("heading", { name: "The Theory Crafter", exact: true });
    assert((await title.evaluate(el => getComputedStyle(el).fontFamily)).includes("Poppins"), "Archetype matches the People heading font");
    assert.equal(await title.evaluate(el => getComputedStyle(el).fontWeight), "600");
    assert(await title.evaluate(el => parseFloat(getComputedStyle(el).fontSize) > Math.min(30, Math.max(20, innerWidth * .064))), "Archetype is larger than the previous heading");
    const titleBox = await title.boundingBox();
    const subtitleBox = await page.getByText("with shades of", { exact: true }).boundingBox();
    assert(Math.abs(subtitleBox.y - titleBox.y - titleBox.height - 12) < 1, "Divider sits closely beneath the archetype");
    const divider = page.getByTestId("dna-secondary-archetypes");
    const dividerBox = await divider.boundingBox();
    assert(Math.abs(dividerBox.x + dividerBox.width - titleBox.x - titleBox.width) < 1, "Divider ends at the end of the archetype title");
    assert(Math.abs(subtitleBox.x + subtitleBox.width / 2 - dividerBox.x - dividerBox.width / 2) < 1, "With shades of is centered");
    assert.equal(await divider.locator('span[aria-hidden="true"]').count(), 2, "Thin lines frame both sides of the divider");
    assert.equal(await page.getByText("with shades of", { exact: true }).evaluate(el => getComputedStyle(el).textTransform), "uppercase");
    assert.equal(await page.getByText("with shades of", { exact: true }).evaluate(el => getComputedStyle(el).fontSize), "8px", "Divider caption is much smaller");
    const secondary = page.getByRole("list", { name: "Secondary archetypes" });
    assert.deepEqual(await secondary.getByRole("listitem").allTextContents(), ["Comfort Rewatcher", "Story Sharer"]);
    assert.equal(await secondary.getByRole("button").count(), 0, "Archetype labels are not pretend buttons");
    const labels = await secondary.getByRole("listitem").evaluateAll(items => items.map(el => {
      const css = getComputedStyle(el), box = el.getBoundingClientRect();
      return { radius: parseFloat(css.borderRadius), border: parseFloat(css.borderTopWidth), background: css.backgroundImage, x: box.x, right: box.right, y: box.y, height: box.height };
    }));
    assert(labels.every(label => label.radius > 20 && label.border === 1 && label.background.includes("linear-gradient")), "Secondary archetypes have soft gradient fills and subtle outlines");
    assert(labels.every(label => label.x >= 0 && label.right <= width), "Labels fit without horizontal overflow");
    assert(labels.every(label => label.y > subtitleBox.y + subtitleBox.height), "Pills sit below the centered divider");
    assert(Math.abs(labels[0].x - titleBox.x) < 1, "Pills align to the left edge of the title");
    assert(Math.abs(labels[0].y - labels[1].y) < 1 && Math.abs(labels[0].height - labels[1].height) < 1, "Badges stay side by side at matching heights on every viewport");
    assert.equal(await secondary.locator("svg.lucide-sparkles").count(), 1);
    assert.equal(await secondary.locator("svg.lucide-message-circle").count(), 1);
    assert(await title.evaluate(el => el.getBoundingClientRect().height <= parseFloat(getComputedStyle(el).lineHeight) + 1), "Theory Crafter fits on one line");
    assert.equal(await readMore.evaluate(el => el.parentElement.tagName), "P", "Read more belongs to the same paragraph");
    assert.equal(await readMore.evaluate(el => getComputedStyle(el).display), "inline-flex");
    assert.equal(await readMore.evaluate(el => parseFloat(getComputedStyle(el).marginTop)), 0);
    assert.equal(await readMore.locator("svg.lucide-chevron-down").count(), 1);
    assert.equal(await copy.evaluate(el => el.firstChild.textContent), "You thrive on...", "Collapsed copy is only the literal three-word teaser");
    assert(!(await copy.innerText()).includes("intricate mysteries"), "No part of the opening sentence leaks into the teaser");
    assert(!(await copy.innerText()).includes(rest), "Remainder is collapsed, not deleted");
    await readMore.click();
    const showLess = page.getByRole("button", { name: "Show less", exact: true });
    assert.equal(await showLess.getAttribute("aria-expanded"), "true");
    assert((await copy.innerText()).includes(text), "Expansion retains the full profile");
    assert.equal(await showLess.locator("svg.lucide-chevron-up").count(), 1);
    await showLess.focus();
    await page.keyboard.press("Enter");
    await readMore.waitFor();
    assert(!(await copy.innerText()).includes(rest));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (width === 390 && process.env.PROFILE_DNA_COPY_SCREENSHOT) {
      await page.locator("main").screenshot({ path: process.env.PROFILE_DNA_COPY_SCREENSHOT });
    }
  }
  await page.setViewportSize({ width: 390, height: 600 });
  await page.evaluate(text => window.mount(text, "The Comfort Rewatcher"), text);
  await page.getByRole("heading", { name: "The Comfort Rewatcher", exact: true }).waitFor();
  const rewatcherBox = await page.getByRole("heading").boundingBox();
  const rewatcherDivider = await page.getByTestId("dna-secondary-archetypes").boundingBox();
  assert(Math.abs(rewatcherBox.x + rewatcherBox.width - rewatcherDivider.x - rewatcherDivider.width) < 1, "Right divider ends with Rewatcher");
  const currentPills = await page.getByRole("listitem").evaluateAll(items => items.map(el => ({ x: el.getBoundingClientRect().x, y: el.getBoundingClientRect().y })));
  assert(Math.abs(currentPills[0].x - rewatcherBox.x) < 1 && Math.abs(currentPills[0].y - currentPills[1].y) < 1, "Theory Crafter and Story Sharer stay left-aligned together");
  if (process.env.PROFILE_DNA_COPY_SCREENSHOT) await page.locator("main").screenshot({ path: process.env.PROFILE_DNA_COPY_SCREENSHOT });
  await page.evaluate(() => window.mount("You thrive on mysteries."));
  await page.getByRole("heading").waitFor();
  await page.getByRole("button", { name: "Read More", exact: true }).click();
  assert((await copy.innerText()).includes("You thrive on mysteries."), "Even short profiles start with the literal teaser and expand in full");
  const long = "You thrive on " + "thoughtful storytelling ".repeat(15);
  await page.evaluate(text => window.mount(text), long);
  await page.getByRole("button", { name: "Read More", exact: true }).click();
  assert((await copy.innerText()).includes(long.trim()), "Unpunctuated text also expands in full");
  assert.deepEqual(errors, []);
  console.log("PASS: inline Read more/chevrons, expansion/collapse/keyboard, full text preservation, and single-line Theory Crafter at 320/390/768px.");
} finally {
  await browser.close();
}
