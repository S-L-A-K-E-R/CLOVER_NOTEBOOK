import assert from "node:assert/strict";
import { test } from "node:test";
import {
  codeFontIds,
  defaultCodeFont,
  restoreCodeFont,
} from "../src/codeFonts.ts";

test("a saved code font is kept, and an unknown one becomes the default", () => {
  for (const id of codeFontIds) assert.equal(restoreCodeFont(id), id);
  for (const saved of [undefined, "comic-sans", "constructor", 3])
    assert.equal(restoreCodeFont(saved), defaultCodeFont);
});
