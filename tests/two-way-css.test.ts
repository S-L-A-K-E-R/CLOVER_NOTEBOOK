import test from "node:test";
import assert from "node:assert/strict";
import postcss from "postcss";
import { twoWayCss } from "../scripts/two-way-css.ts";

const convert = (css: string, from = "/src/style.css") =>
  postcss([twoWayCss()]).process(css, { from }).css;

test("turns left and right into start and end", () => {
  assert.equal(
    convert("a { left: 0; margin-right: 2px; text-align: left; float: right }"),
    "a { inset-inline-start: 0; margin-inline-end: 2px; text-align: start; float: inline-end }",
  );
});

test("splits a shorthand only when its two sides differ", () => {
  assert.equal(convert("a { padding: 1px 2px }"), "a { padding: 1px 2px }");
  assert.equal(
    convert("a { padding: 1px 2px 3px 2px }"),
    "a { padding: 1px 2px 3px 2px }",
  );
  assert.equal(
    convert("a { padding: 0 calc(1px + var(--a, 2px)) 0 4px }"),
    "a { padding-block: 0 0; padding-inline: 4px calc(1px + var(--a, 2px)) }",
  );
  assert.equal(
    convert("a { border-radius: 4px 0 0 4px }"),
    "a { border-start-start-radius: 4px; border-start-end-radius: 0; border-end-end-radius: 0; border-end-start-radius: 4px }",
  );
});

test("leaves other rules, exceptions and packages alone", () => {
  for (const css of [
    "a { transform: translate(1px); --left: 1px; border-radius: 8px }",
    "a { /* same in every direction: centered */ left: 50% }",
  ])
    assert.equal(convert(css), css);
  const css = "a { left: 0 }";
  assert.equal(convert(css, "/node_modules/katex/katex.css"), css);
});
