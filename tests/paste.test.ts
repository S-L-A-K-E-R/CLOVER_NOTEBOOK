import { test } from "node:test";
import assert from "node:assert/strict";
import { previewPaste } from "../src/runtime/paste.ts";

test("single-line paste stays native, mixed newlines and selections preserve the exact tail", () => {
  assert.equal(previewPaste("one", "", 0, 0), undefined);
  assert.deepEqual(previewPaste("alpha\r\n\rbeta\n", "", 0, 0), {
    lines: ["alpha", "", "beta"],
    draft: "",
    finalNewline: true,
  });
  assert.deepEqual(previewPaste("α\nβ", "aXXb", 1, 3), {
    lines: ["aα"],
    draft: "βb",
    finalNewline: false,
  });
  assert.deepEqual(previewPaste("\n\n", "", 0, 0), {
    lines: ["", ""],
    draft: "",
    finalNewline: true,
  });
});
