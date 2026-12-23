import assert from "node:assert/strict";
import { test } from "node:test";
import {
  currentPage,
  larger,
  layoutPages,
  maximumScale,
  pageAt,
  pageGap,
  smaller,
  widthScale,
} from "../src/pdf/layout.ts";
import {
  findInPage,
  joinPieces,
  matchPoints,
  queryPattern,
} from "../src/pdf/search.ts";

const page = { width: 600, height: 800 };
const wide = { width: 1200, height: 500 };

test("pages are placed one below the other", () => {
  const layout = layoutPages([page, wide, page], 0.5);
  assert.deepEqual(layout.pages, [
    { top: pageGap, width: 300, height: 400 },
    { top: 2 * pageGap + 400, width: 600, height: 250 },
    { top: 3 * pageGap + 650, width: 300, height: 400 },
  ]);
  assert.equal(layout.width, 600 + 2 * pageGap);
  assert.equal(layout.height, 1050 + 4 * pageGap);
});

test("pages fill whole device pixels", () => {
  const { pages } = layoutPages([page, page], 0.333, 1.25);
  for (const { width, height } of pages) {
    assert.ok(Number.isInteger(Math.round(width * 1.25 * 1e6) / 1e6));
    assert.ok(Number.isInteger(Math.round(height * 1.25 * 1e6) / 1e6));
  }
});

test("finds the page at a height and the one to name", () => {
  const layout = layoutPages(Array(50).fill(page), 1);
  for (const [i, { top }] of layout.pages.entries()) {
    assert.equal(pageAt(layout, top), i);
    assert.equal(pageAt(layout, top + 799), i);
  }
  assert.equal(pageAt(layout, -100), 0);
  assert.equal(currentPage(layout, 0, 5000), 0);
  assert.equal(currentPage(layout, layout.pages[7].top, 900), 7);
  // The page before the last is higher up, but there is no more to scroll.
  assert.equal(currentPage(layout, layout.height - 1700, 1700), 49);
});

test("zoom fits the widest page and has limits", () => {
  assert.equal(widthScale([page, wide], 1200 + 2 * pageGap), 1);
  assert.equal(larger(1, 5), 1.1);
  assert.equal(smaller(1), 0.9);
  assert.equal(larger(5, 5), undefined);
  assert.equal(smaller(0.1), undefined);
  assert.equal(maximumScale([page]), 5);
  // Browsers can't scroll through 10,000 pages at any size.
  const many = Array(10_000).fill(page);
  const most = maximumScale(many);
  assert.ok(layoutPages(many, most).height < 15_100_000);
  assert.equal(larger(1.8, 1.85), 1.85);
});

const text = joinPieces([
  { str: "The quick", hasEOL: true },
  { str: "", hasEOL: false },
  { str: "brown ", hasEOL: false },
  { str: "Fox (1.5)", hasEOL: false },
]);
const find = (query: string) => findInPage(text, queryPattern(query)!, 3);

test("finds text across pieces and lines, in any case", () => {
  assert.deepEqual(find("QUICK brown fox"), [{ page: 3, start: 4, end: 19 }]);
  assert.deepEqual(matchPoints(text, find("quick brown")[0]), [
    { piece: 0, offset: 4 },
    { piece: 2, offset: 5 },
  ]);
  assert.deepEqual(matchPoints(text, find("fox")[0]), [
    { piece: 3, offset: 0 },
    { piece: 3, offset: 3 },
  ]);
  assert.equal(find("o").length, 2);
});

test("special characters are ordinary text and blanks find nothing", () => {
  assert.equal(find("(1.5)").length, 1);
  assert.equal(find("1x5").length, 0);
  assert.equal(find("a-b/c").length, 0);
  assert.equal(queryPattern("  "), undefined);
});
