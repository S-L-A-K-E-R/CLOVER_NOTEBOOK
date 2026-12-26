import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import { readUpdates } from "../scripts/news-list.ts";

const entries = new URL("../src/workbench/news/entries/", import.meta.url);

test("the home page gets every update with its drawing and pictures", async () => {
  const sources: string[] = [];
  const updates = await readUpdates((source) => {
    sources.push(source);
    return "assets/picture.webp";
  });
  const files = readdirSync(entries);
  assert.deepEqual(
    updates.map(({ id }) => id),
    files
      .filter((name) => name.endsWith(".tsx"))
      .toSorted()
      .reverse()
      .map((name) => name.replace(/^[\d-]+-|\.tsx$/g, "")),
  );
  assert.deepEqual(
    sources.toSorted(),
    files
      .filter((name) => name.endsWith(".webp"))
      .map((name) => "/src/workbench/news/entries/" + name),
  );
  for (const { id, date, title, text, details, banner } of updates) {
    assert.match(date, /^\d{4}-\d{2}-\d{2}$/, id);
    assert.ok(title && text && details.length, id);
    assert.match(banner, /^<svg class="news-banner".*<\/svg>$/s, id);
    // The home page has a style for these only.
    for (const [, tag] of details.join("").matchAll(/<(\w+)/g))
      assert.ok(["a", "b", "code", "kbd"].includes(tag), `${id}: <${tag}>`);
    for (const [, names] of banner.matchAll(/ class="([^"]*)"/g))
      for (const name of names.split(" "))
        assert.ok(drawn.has(name), `${id}: .${name} is new in a banner`);
  }
});

// The classes of banner.css, which the home page also has.
const drawn = new Set(
  "news-banner lines stroke thin solid surface soft ink paper brand-mark brand-hearts".split(
    " ",
  ),
);
