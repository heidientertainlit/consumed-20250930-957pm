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
  assert.match(opening, /postAddFollowUp \? undefined : "rounded-2xl bg-white"/);
  const children = body.getText(source);
  assert.match(children, /!postAddFollowUp && mediaAndScopeControls/);
  assert.match(children, /<RoomComposer/);
  assert.match(children, /onSubmit=\{handleComposeSubmit\}/);
  assert.match(text, /aria-label="Close"/);
});
