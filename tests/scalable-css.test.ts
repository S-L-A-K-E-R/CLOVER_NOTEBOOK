import test from "node:test";
import assert from "node:assert/strict";
import postcss from "postcss";
import { pxToRem, scalableCss } from "../scripts/scalable-css.ts";

const convert = (css: string) =>
  postcss([scalableCss()]).process(css, { from: undefined }).css;

test("turns every px length in a value into rem", () => {
  assert.equal(pxToRem("8px 24px 0 -4px"), "0.5rem 1.5rem 0 -0.25rem");
  assert.equal(pxToRem("calc(100% - 8px)"), "calc(100% - 0.5rem)");
  assert.equal(pxToRem("var(--sw, 224px)"), "var(--sw, 14rem)");
  assert.equal(pxToRem(".5px"), "0.03125rem");
});

test("leaves names, strings and URLs alone", () => {
  for (const value of ['"16px"', "url(icon-16px.svg)", "var(--gap-16px)"])
    assert.equal(pxToRem(value), value);
});

test("keeps hairlines sharp but scales letter spacing", () => {
  assert.equal(
    convert("a { border: 1px solid; letter-spacing: 1px }"),
    "a { border: 1px solid; letter-spacing: 0.0625rem }",
  );
});

test("scales container queries, and keeps media queries and the root size", () => {
  assert.equal(
    convert("@container notebook (max-width: 400px) { a { top: 32px } }"),
    "@container notebook (max-width: 25rem) { a { top: 2rem } }",
  );
  const unchanged =
    "@media (max-width: 800px) { html { font-size: clamp(16px, 1vw, 24px) } }";
  assert.equal(convert(unchanged), unchanged);
});
