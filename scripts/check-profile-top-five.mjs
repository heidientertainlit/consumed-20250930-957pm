// Isolated real-component interaction checks; no auth bypass or network writes.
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
      createRoot(document.getElementById("root")).render(<ProfileTopFive userId="owner" isOwnProfile />);`,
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
              const [rows,setRows] = useState([{media_type:"book", revision:1, picks:[1,2].map(n=>({
                title:"Book "+n, creator:"Author", media_type:"book", external_source:"googlebooks", external_id:String(n)
              }))}]);
              return {query:{data:rows,isSuccess:true}, dnaRefresh:{}, save:{mutateAsync:async row=>setRows([{...row,media_type:row.category}])}};
            }`
          : path === "wouter"
            ? 'import React from "react"; export const Link = props => <a {...props}/>;'
            : 'import React from "react"; export const ProfileTopFivePicker = props => props.open ? <div role="dialog">Picker open</div> : null;',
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
try {
  for (const width of [375, 768]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.setContent(`<style>${css.css}</style><main style="padding:16px;background:#241533"><div id="root"></div></main>`);
    await page.addScriptTag({ content: result.outputFiles[0].text });
    const edit = page.getByRole("button", { name: "Edit Top 5", exact: true });
    await edit.waitFor();
    assert.equal(await page.getByRole("button", { name: /Move |Remove |Replace / }).count(), 0);
    const heading = await page.getByRole("heading", { name: "Top 5", exact: true }).boundingBox();
    const add = await page.getByRole("button", { name: "Add pick", exact: true }).boundingBox();
    assert.ok(Math.abs(heading.y + heading.height / 2 - add.y - add.height / 2) < 1, "heading and Add pick align");
    await edit.click();
    await page.getByRole("button", { name: "Move Book 2 earlier", exact: true }).click();
    await page.waitForFunction(() => document.querySelector("ol li p")?.textContent === "Book 2");
    await page.getByRole("button", { name: "Finish editing Top 5" }).click();
    assert.equal(await page.getByRole("button", { name: /Move |Remove |Replace / }).count(), 0);
    await edit.click();
    await page.getByRole("button", { name: "Movies", exact: true }).click();
    await page.getByRole("button", { name: "Books", exact: true }).click();
    assert.equal(await page.getByRole("button", { name: /Move |Remove |Replace / }).count(), 0);
    await edit.click();
    await page.getByRole("button", { name: "Remove Book 2", exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll("ol li").length === 1);
    await page.getByRole("button", { name: "Add pick", exact: true }).click();
    await page.getByRole("dialog").waitFor();
    await page.close();
    console.log(`Top 5 edit visibility, reorder, removal, picker, category reset, and alignment passed at ${width}px`);
  }
} finally {
  await browser.close();
}
