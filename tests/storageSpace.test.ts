import test from "node:test";
import assert from "node:assert/strict";
import { isFull, isLow, lowSpace, makeRoom } from "../src/storageSpace.ts";

test("making room removes only what Clover can get again", async () => {
  const names = new Set([
    "clover-llvm-22-v1",
    "clover-user-libraries-llvm-22-v1",
    "clover-shell-abc",
    "another-app",
  ]);
  const storage = {
    keys: async () => [...names],
    delete: async (name: string) => names.delete(name),
  } as unknown as CacheStorage;
  assert.equal(await makeRoom(storage), true);
  assert.deepEqual([...names], ["clover-shell-abc", "another-app"]);
  assert.equal(await makeRoom(storage), false);
});

test("a browser without caches has no room to make", async () => {
  assert.equal(await makeRoom(undefined), false);
});

test("a full browser and a nearly full one are told apart from other problems", () => {
  assert.equal(isFull(new DOMException("", "QuotaExceededError")), true);
  assert.equal(isFull(new DOMException("", "AbortError")), false);
  assert.equal(isFull(null), false);
  const space = { used: 0, kept: false };
  assert.equal(isLow({ ...space, left: lowSpace - 1 }), true);
  assert.equal(isLow({ ...space, left: lowSpace }), false);
  assert.equal(isLow(undefined), false);
});
