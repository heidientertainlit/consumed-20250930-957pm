import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

test("normal conversation composer keeps media, filters and text on one white surface", () => {
  const text = readFileSync("client/src/components/feed-composer-bar.tsx", "utf8");
  const source = ts.createSourceFile("composer.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let body: ts.JsxElement | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node) && node.openingElement.attributes.properties.some(attribute =>
      ts.isJsxAttribute(attribute) && attribute.name.getText(source) === "data-testid" &&
      attribute.initializer?.getText(source).includes('"say-something-body"'))) body = node;
    node.forEachChild(visit);
  };
  visit(source);
  assert.ok(body, "The normal composer must have a shared surface");
  const opening = body.openingElement.getText(source);
  assert.match(opening, /postAddFollowUp \? undefined : "[^"]*\brounded-2xl bg-white"/);
  assert.match(opening, /max-h-\[calc\(84dvh-3rem\)\] overflow-y-auto overscroll-contain/);
  const children = body.getText(source);
  assert.match(children, /!postAddFollowUp && mediaAndScopeControls/);
  assert.match(children, /<RoomComposer/);
  assert.match(children, /onSubmit=\{handleComposeSubmit\}/);
  assert.match(text, /aria-label="Close"/);
});

test("normal composer is taller with inset, quieter scope pills without changing the follow-up", () => {
  const text = readFileSync("client/src/components/feed-composer-bar.tsx", "utf8");
  assert.match(text, /bodyRows=\{postAddFollowUp \? 7 : 9\}/);
  assert.match(text, /mb-2 space-y-1\.5 \$\{postAddFollowUp \? "" : "mx-3"\}/);
  assert.match(text, /postAddFollowUp \? "bg-purple-600 border-purple-600 text-white" : "bg-purple-100 border-purple-200 text-purple-700"/);
  assert.match(text, /postAddFollowUp \? "bg-white border-gray-200 text-gray-600" : "bg-stone-50 border-gray-200 text-gray-500"/);
});
