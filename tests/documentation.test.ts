import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../src/catalog.ts";
import { documentation } from "../src/documentation.ts";

test("every library links to its own documentation", () => {
  for (const { header, edition } of catalog) {
    const links = documentation(header);
    assert.ok(links.length, header);
    for (const { label, url } of links) {
      assert.ok(label && URL.canParse(url), header);
      // Unknown headers fall back to the standard C reference. A new library
      // must bring its own links instead.
      const standard = /cppreference\.com|\/C23_compat\//.test(url);
      assert.equal(standard, !!edition, header);
    }
  }
  assert.equal(
    documentation("stdio.h")[0].url,
    "https://en.cppreference.com/c/header/stdio",
  );
});

test("headers that C23 added to also link to our page about it", () => {
  const url = "https://github.com/S-L-A-K-E-R/C23_compat/blob/main/docs/";
  assert.equal(documentation("stdbit.h")[1].url, url + "stdbit.md");
  assert.equal(documentation("ctype.h").length, 1);
});

test("Clover's partial versions link to what they support first", () => {
  for (const header of ["raylib.h", "SDL3/SDL.h"])
    assert.deepEqual(
      documentation(header).map(({ label }) => label),
      ["Supported functions", "Official documentation"],
    );
});

test("the libraries made for Clover Notebook say how to use them elsewhere", () => {
  for (const header of [
    "plot.h",
    "picture.h",
    "sound.h",
    "stats.h",
    "soundfont.h",
    "microui_raylib.h",
  ])
    assert.match(documentation(header)[1].url, /clover-libraries.*#import-it$/);
});
