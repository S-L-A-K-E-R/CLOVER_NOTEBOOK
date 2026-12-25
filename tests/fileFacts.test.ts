import assert from "node:assert/strict";
import test from "node:test";
import {
  Directory,
  File,
  PreopenDirectory,
  WASI,
  type Inode,
} from "@bjorn3/browser_wasi_shim";
import { keepFileFacts } from "../src/runtime/fileFacts.ts";

const factsAt = 1024;
const openedAt = 2048;
const createNew = 1 | 4;
const allRights = 0xffffffffn;

type Settle = Parameters<typeof keepFileFacts>[1];

// A program's side of the calls, with one folder open as number 0.
function start(settle: Settle = (_at, _size, write) => write()) {
  const memory = new WebAssembly.Memory({ initial: 1 });
  const folder = new Map<string, Inode>([
    ["a.txt", new File(new TextEncoder().encode("first"))],
    ["box", new Directory(new Map())],
  ]);
  const wasi = new WASI([], [], [new PreopenDirectory(".", folder)]);
  wasi.inst = { exports: { memory } } as unknown as typeof wasi.inst;
  keepFileFacts(wasi, settle);
  const calls = wasi.wasiImport;
  const text = (value: string, at: number) => {
    const bytes = new TextEncoder().encode(value);
    new Uint8Array(memory.buffer).set(bytes, at);
    return [at, bytes.length] as const;
  };
  const view = () => new DataView(memory.buffer);
  return {
    memory,
    facts(path: string) {
      const status = calls.path_filestat_get(0, 0, ...text(path, 0), factsAt);
      assert.equal(status, 0, path);
      return {
        size: view().getBigUint64(factsAt + 32, true),
        names: view().getBigUint64(factsAt + 24, true),
        accessed: view().getBigUint64(factsAt + 40, true),
        modified: view().getBigUint64(factsAt + 48, true),
      };
    },
    setTimes: (path: string, accessed: bigint, modified: bigint) =>
      calls.path_filestat_set_times(
        0,
        0,
        ...text(path, 0),
        accessed,
        modified,
        1 | 4,
      ),
    open(path: string, flags = 0) {
      const status = calls.path_open(
        0,
        0,
        ...text(path, 0),
        flags,
        allRights,
        allRights,
        0,
        openedAt,
      );
      assert.equal(status, 0, path);
      return view().getUint32(openedAt, true);
    },
    write(file: number, value: string) {
      const [at, length] = text(value, 512);
      view().setUint32(256, at, true);
      view().setUint32(260, length, true);
      assert.equal(calls.fd_write(file, 256, 1, 264), 0);
    },
    link: (from: string, to: string) =>
      calls.path_link(0, 0, ...text(from, 0), 0, ...text(to, 100)),
    rename: (from: string, to: string) =>
      calls.path_rename(0, ...text(from, 0), 0, ...text(to, 100)),
    remove: (path: string) => calls.path_unlink_file(0, ...text(path, 0)),
  };
}

test("times start with the program, change on writing and can be set", () => {
  const before = BigInt(Date.now()) * 1000000n;
  const program = start();
  const first = program.facts("a.txt");
  assert.equal(first.size, 5n);
  assert.ok(first.modified >= before);

  assert.equal(program.setTimes("a.txt", 7n, 9n), 0);
  assert.deepEqual(program.facts("a.txt"), {
    size: 5n,
    names: 1n,
    accessed: 7n,
    modified: 9n,
  });
  const file = program.open("a.txt");
  assert.equal(program.facts("a.txt").modified, 9n, "opening changes nothing");
  program.write(file, "other");
  assert.ok(program.facts("a.txt").modified >= before);
  assert.equal(program.facts("a.txt").accessed, 7n);
  assert.notEqual(program.setTimes("missing.txt", 7n, 9n), 0);
});

test("a folder changes when a name in it comes or goes", () => {
  const program = start();
  const changes = (action: () => unknown) => {
    program.setTimes("box", 1n, 1n);
    action();
    return program.facts("box").modified !== 1n;
  };
  assert.equal(
    changes(() => program.open("box/new.txt", createNew)),
    true,
  );
  assert.equal(
    changes(() => program.write(program.open("box/new.txt"), "text")),
    false,
  );
  assert.equal(
    changes(() => program.rename("box/new.txt", "box/old.txt")),
    true,
  );
  assert.equal(
    changes(() => program.remove("box/old.txt")),
    true,
  );
});

test("names of one file are counted", () => {
  const program = start();
  assert.equal(program.link("a.txt", "b.txt"), 0);
  assert.equal(program.facts("a.txt").names, 2n);
  assert.equal(program.link("a.txt", "b.txt"), 20, "never over another file");
  assert.equal(program.rename("a.txt", "b.txt"), 0);
  assert.equal(program.facts("a.txt").names, 2n, "both names stay");
  assert.equal(program.remove("a.txt"), 0);
  assert.equal(program.facts("b.txt").names, 1n);
});

test("a cell that runs again sees the times that it saw before", () => {
  const seen: Uint8Array[] = [];
  const recorded = start((at, size, write) => {
    write();
    seen.push(new Uint8Array(recorded.memory.buffer).slice(at, at + size));
  });
  const run = (program: ReturnType<typeof start>) => {
    const first = program.facts("a.txt");
    program.write(program.open("a.txt"), "x");
    return [first, program.facts("a.txt"), program.facts("a.txt")];
  };
  const result = run(recorded);
  assert.equal(seen.length, 2, "times that did not change are not kept twice");
  // Values that no clock gives now, as if the cell had run long ago.
  const old = seen.map((bytes, index) => bytes.map(() => index + 1));
  const again = start((at) =>
    new Uint8Array(again.memory.buffer).set(old.shift()!, at),
  );
  const replayed = run(again);
  assert.equal(replayed[0].modified, 0x0101010101010101n);
  assert.equal(replayed[1].modified, 0x0202020202020202n);
  assert.deepEqual(replayed[2], replayed[1]);
  assert.deepEqual(result[2], result[1]);
});
