import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { themes } from "../src/themes.ts";

const root = new URL("../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root));

test("the install icons exist and have the size the manifest says", () => {
  const { icons } = JSON.parse(
    read("public/manifest.webmanifest").toString(),
  ) as { icons: { src: string; sizes: string; purpose?: string }[] };
  assert.ok(icons.some((icon) => icon.purpose === "maskable"));
  for (const { src, sizes } of icons) {
    const png = read("public/" + src);
    assert.equal(png.toString("latin1", 1, 4), "PNG", src);
    // A PNG starts with its width and height.
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src);
  }
});

test("every image the page names is in the published site", () => {
  const page = read("index.html").toString();
  const local = [...page.matchAll(/(?:href|src)="\.\/([^"]+)"/g)];
  const social = page.match(
    /og:image" content="https:\/\/ide\.clover-notebook\.net\/([^"]+)"/,
  );
  assert.ok(local.length >= 5 && social);
  for (const [, path] of [...local, social])
    assert.ok(existsSync(new URL("public/" + path, root)), path);
});

test("Dark and Light use the brand colors", () => {
  assert.equal(themes.dark.colors.bg, "#0e111a");
  assert.equal(themes.dark.colors.accent, "#0ae2a2");
  assert.equal(themes.light.colors.bar, "#f5f7fa");
  assert.equal(themes.light.colors.fg, "#0e111a");
  assert.equal(themes.light.colors.accent, "#00835d");
});
