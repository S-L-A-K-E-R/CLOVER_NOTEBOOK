import assert from "node:assert/strict";
import test from "node:test";
import { docFromBytes, fileBytes } from "../src/contents.ts";
import {
  allFolders,
  MAX_FILE,
  newDoc,
  serialize,
  type Workspace,
} from "../src/model.ts";
import { blobSha } from "../src/sync/blob.ts";
import { connect, GitHubError, Repository } from "../src/sync/github.ts";
import { sync } from "../src/sync/sync.ts";
import {
  addFolder,
  deleteFiles,
  deleteFolder,
  insertFile,
  renameFile,
  renameFolder,
} from "../src/workspace.ts";
import { FakeGitHub } from "./fakeGitHub.ts";

const workspace = (name: string, files: Record<string, string>): Workspace => {
  const docs = Object.entries(files).map(([path, text]) => newDoc(path, text));
  return {
    name,
    files: docs,
    tabs: docs.map((f) => f.id),
    active: docs[0]?.id ?? "",
  };
};
const example = { "main.c": "int main(void) {}\n", "utils.h": "#define A 1\n" };

class Device {
  workspaces: Workspace[];
  repository?: Repository;
  github: FakeGitHub;
  // Edits the user makes while a sync is on its way.
  typing?: () => void;
  constructor(github: FakeGitHub, ...workspaces: Workspace[]) {
    this.github = github;
    this.workspaces = workspaces;
  }
  async sync() {
    this.repository ??= new Repository(
      await connect(this.github.token, "", this.github.fetch),
      this.github.fetch,
    );
    const typing = this.typing;
    this.typing = undefined;
    const running = sync(this.repository, this.workspaces, {
      isUntouched: (w) =>
        w.files.length === 2 &&
        w.files.every(
          (f) => f.source === example[f.name as keyof typeof example],
        ),
      update: (index, change) => {
        this.workspaces = this.workspaces.with(
          index,
          change(this.workspaces[index]),
        );
      },
      add: (added) => {
        this.workspaces = [...this.workspaces, ...added];
      },
    });
    typing?.();
    return running;
  }
  change(update: (w: Workspace) => Workspace, index = 0) {
    this.workspaces = this.workspaces.with(
      index,
      update(this.workspaces[index]),
    );
  }
  write(path: string, source: string, index = 0) {
    this.change((w) => {
      const doc = w.files.find((f) => f.name === path);
      return doc
        ? {
            ...w,
            files: w.files.map((f) => (f === doc ? { ...f, source } : f)),
          }
        : insertFile(w, newDoc(path, source));
    }, index);
  }
  files(index = 0) {
    return Object.fromEntries(
      this.workspaces[index].files
        .map((f) => [f.name, serialize(f, false)])
        .sort(([a], [b]) => (a < b ? -1 : 1)),
    );
  }
}
// Two devices that have already synced the same workspace.
async function pair(
  files: Record<string, string> = { "a.c": "1", "b.c": "1" },
) {
  const github = new FakeGitHub();
  const phone = new Device(github, workspace("Game", files));
  await phone.sync();
  const laptop = new Device(github, workspace("My workspace", example));
  await laptop.sync();
  assert.deepEqual(laptop.files(), files);
  return { github, phone, laptop };
}

test("hashes content like Git does", async () => {
  // From `printf 'hello\n' | git hash-object --stdin`.
  assert.equal(
    await blobSha("hello\n", "SHA-1"),
    "ce013625030ba8dba906f756967f9e9ca394464a",
  );
  assert.equal(
    await blobSha("", "SHA-1"),
    "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391",
  );
});

test("the first sync fills an empty repository with readable files", async () => {
  const github = new FakeGitHub();
  const device = new Device(
    github,
    workspace("My game: two/three", { "src/main.c": "int x;\n" }),
    workspace("Notes", { "todo.md": "- ship\n" }),
  );
  await device.sync();
  const files = github.list();
  assert.deepEqual(Object.keys(files), [
    "My game- two-three/.clover.json",
    "My game- two-three/src/main.c",
    "Notes/.clover.json",
    "Notes/todo.md",
    "README.md",
  ]);
  assert.equal(files["My game- two-three/src/main.c"], "int x;\n");
  const before = github.head;
  const { sent, received } = await device.sync();
  assert.deepEqual([sent, received, github.head], [0, [], before]);
});

test("a new device swaps its example for the real code and lists the rest", async () => {
  const github = new FakeGitHub();
  await new Device(
    github,
    workspace("Game", { "game.c": "int main(void) {}\n" }),
    workspace("Notes", { "todo.md": "- ship\n" }),
  ).sync();
  const phone = new Device(github, workspace("My workspace", example));
  const report = await phone.sync();
  assert.deepEqual(
    phone.workspaces.map((w) => w.name),
    ["Game", "Notes"],
  );
  assert.deepEqual(phone.files(), { "game.c": "int main(void) {}\n" });
  const [game] = phone.workspaces;
  assert.equal(game.active, game.files[0].id);
  assert.deepEqual(game.tabs, [game.active]);
  assert.deepEqual(report.added, ["Notes"]);
  assert.equal(report.sent, 0);
});

test("repositories with SHA-256 hashes sync too", async () => {
  const github = new FakeGitHub();
  github.kind = "SHA-256";
  const phone = new Device(github, workspace("Game", { "a.c": "1" }));
  await phone.sync();
  const laptop = new Device(github, workspace("My workspace", example));
  await laptop.sync();
  phone.write("a.c", "2");
  await phone.sync();
  const { conflicts, received } = await laptop.sync();
  assert.deepEqual([conflicts, received], [[], ["a.c"]]);
  assert.deepEqual(laptop.files(), { "a.c": "2" });
  assert.equal((await laptop.sync()).sent, 0);
});

test("an identical workspace that was never linked is not stored twice", async () => {
  const { github, phone } = await pair();
  phone.change(({ sync: _, ...w }) => w);
  phone.repository = undefined;
  const before = github.head;
  await phone.sync();
  assert.equal(github.head, before);
  assert.equal(phone.workspaces.length, 1);
});

test("nothing is saved once the repository becomes public", async () => {
  const { github, phone } = await pair();
  phone.write("a.c", "secret");
  github.isPrivate = false;
  const before = github.head;
  await assert.rejects(phone.sync(), /is public/);
  assert.equal(github.head, before);
  assert.equal(phone.files()["a.c"], "secret");
  github.isPrivate = true;
  await phone.sync();
  assert.equal(github.list()["Game/a.c"], "secret");
});

test("a device with work of its own keeps it next to a workspace of the same name", async () => {
  const github = new FakeGitHub();
  await new Device(github, workspace("Work", { "a.c": "phone" })).sync();
  const laptop = new Device(github, workspace("Work", { "a.c": "laptop" }));
  const { renamed } = await laptop.sync();
  assert.deepEqual(renamed, [{ from: "Work", to: "Work (2)" }]);
  assert.deepEqual(
    laptop.workspaces.map((w) => [w.name, w.files[0].source]),
    [
      ["Work (2)", "laptop"],
      ["Work", "phone"],
    ],
  );
  assert.equal(github.list()["Work/a.c"], "phone");
  assert.equal(github.list()["Work (2)/a.c"], "laptop");
});

test("edits to different files on two devices both arrive", async () => {
  const { phone, laptop } = await pair();
  phone.write("a.c", "phone");
  laptop.write("b.c", "laptop");
  laptop.write("src/new.c", "new");
  await phone.sync();
  await laptop.sync();
  const { conflicts } = await phone.sync();
  assert.deepEqual(conflicts, []);
  const expected = { "a.c": "phone", "b.c": "laptop", "src/new.c": "new" };
  assert.deepEqual(phone.files(), expected);
  assert.deepEqual(laptop.files(), expected);
});

test("the same file edited on two devices keeps both versions everywhere", async () => {
  const { github, phone, laptop } = await pair();
  phone.write("a.c", "phone");
  laptop.write("a.c", "laptop");
  await phone.sync();
  const { conflicts } = await laptop.sync();
  assert.deepEqual(conflicts, [{ path: "a.c", copy: "a-github.c" }]);
  await phone.sync();
  const expected = { "a-github.c": "phone", "a.c": "laptop", "b.c": "1" };
  assert.deepEqual(laptop.files(), expected);
  assert.deepEqual(phone.files(), expected);
  assert.equal(github.list()["Game/a-github.c"], "phone");
  // And it is over: no further changes.
  assert.equal((await laptop.sync()).sent, 0);
});

test("an edit wins over a deletion, on either side", async () => {
  const { phone, laptop } = await pair();
  const remove = (path: string) => (w: Workspace) =>
    deleteFiles(
      w,
      w.files.filter((f) => f.name === path),
    );
  phone.change(remove("a.c"));
  phone.write("b.c", "edited on phone");
  laptop.write("a.c", "edited on laptop");
  laptop.change(remove("b.c"));
  await phone.sync();
  await laptop.sync();
  await phone.sync();
  const expected = { "a.c": "edited on laptop", "b.c": "edited on phone" };
  assert.deepEqual(laptop.files(), expected);
  assert.deepEqual(phone.files(), expected);
});

test("deleting, renaming and moving reach the other device", async () => {
  const { phone, laptop } = await pair({
    "a.c": "a",
    "b.c": "b",
    "src/list.c": "list",
  });
  const list = laptop.workspaces[0].files.find((f) => f.name === "src/list.c")!;
  phone.change((w) => deleteFiles(w, [w.files[0]]));
  phone.change((w) => renameFile(w, w.files[0].id, "c.c"));
  phone.change((w) => renameFolder(w, "src", "lib"));
  phone.change((w) => ({ ...addFolder(w, "empty"), name: "Engine" }));
  await phone.sync();
  await laptop.sync();
  assert.deepEqual(laptop.files(), { "c.c": "b", "lib/list.c": "list" });
  const [w] = laptop.workspaces;
  assert.equal(w.name, "Engine");
  assert.deepEqual(allFolders(w), ["empty", "lib"]);
  // The same document, so an open tab stays open.
  assert.equal(w.files.find((f) => f.name === "lib/list.c")!.id, list.id);
  laptop.change((w) => deleteFolder(w, "empty"));
  await laptop.sync();
  await phone.sync();
  assert.deepEqual(allFolders(phone.workspaces[0]), ["lib"]);
});

test("typing during a sync is never replaced", async () => {
  const { phone, laptop } = await pair();
  phone.write("a.c", "phone");
  await phone.sync();
  laptop.typing = () => laptop.write("a.c", "typed meanwhile");
  await laptop.sync();
  assert.equal(laptop.files()["a.c"], "typed meanwhile");
  await laptop.sync();
  assert.deepEqual(laptop.files(), {
    "a-github.c": "phone",
    "a.c": "typed meanwhile",
    "b.c": "1",
  });
});

test("when another device saves first, sync merges and tries again", async () => {
  const { github, phone, laptop } = await pair();
  laptop.write("b.c", "laptop");
  phone.write("a.c", "phone");
  github.beforeUpdate = async () => {
    await phone.sync();
  };
  await laptop.sync();
  assert.deepEqual(laptop.files(), { "a.c": "phone", "b.c": "laptop" });
  assert.equal(github.list()["Game/a.c"], "phone");
  assert.equal(github.list()["Game/b.c"], "laptop");
});

test("an outdated answer right after a save does not undo it", async () => {
  const { github, phone } = await pair();
  const before = github.head;
  phone.write("a.c", "new");
  await phone.sync();
  github.stale = before;
  await phone.sync();
  assert.equal(phone.files()["a.c"], "new");
  assert.equal(github.list()["Game/a.c"], "new");
});

test("commits files that are not text without changing a byte", async () => {
  const { github, phone } = await pair();
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
  const bom = new Uint8Array([0xef, 0xbb, 0xbf, 0x61, 0x0d, 0x0a]);
  await phone.repository!.commit(
    await phone.repository!.head(),
    [
      { path: "logo.png", content: bytes },
      { path: "bom.txt", content: bom },
    ],
    "Add files",
  );
  for (const content of [bytes, bom])
    assert.deepEqual(
      await phone.repository!.read(await blobSha(content, "SHA-1")),
      content,
    );
  assert.equal(Object.keys(github.list()).includes("logo.png"), true);
});

test("a sync stopped after sending causes no conflict later", async () => {
  const { phone, laptop } = await pair();
  phone.write("a.c", "phone");
  const unsaved = phone.workspaces;
  await phone.sync();
  // The page closed before it could note that the file was sent.
  phone.workspaces = unsaved;
  phone.repository = undefined;
  const { conflicts, sent } = await phone.sync();
  assert.deepEqual([conflicts, sent], [[], 0]);
  await laptop.sync();
  assert.equal(laptop.files()["a.c"], "phone");
});

test("every kind of file reaches the other device byte for byte", async () => {
  const { github, phone, laptop } = await pair();
  const files = {
    "logo.png": Uint8Array.from({ length: 256 }, (_, i) => i),
    "windows.txt": new TextEncoder().encode("\uFEFFone\r\ntwo\r\n"),
    "mixed.txt": new TextEncoder().encode("one\r\ntwo\nthree\r"),
    "latin.c": new Uint8Array([0x2f, 0x2f, 0x20, 0xe9, 0x0a]),
    "broken.ccnb": new TextEncoder().encode("{"),
    Makefile: new TextEncoder().encode("all:\n\tcc main.c\n"),
  };
  phone.change((w) =>
    Object.entries(files)
      .map(([name, bytes]) => docFromBytes(name, bytes))
      .reduce(insertFile, w),
  );
  await phone.sync();
  const { received, skipped } = await laptop.sync();
  assert.deepEqual([received.length, skipped], [6, []]);
  for (const [name, bytes] of Object.entries(files)) {
    const sha = await blobSha(bytes, "SHA-1");
    assert.deepEqual(github.blobs.get(sha), bytes, name);
    const doc = laptop.workspaces[0].files.find((f) => f.name === name)!;
    assert.deepEqual(fileBytes(doc), bytes, name);
  }
  // Opening them changed nothing, so there is nothing to send back.
  assert.equal((await laptop.sync()).sent, 0);

  // A file that both sides replaced keeps both versions too.
  const replace = (device: Device, bytes: Uint8Array) =>
    device.change((w) => ({
      ...w,
      files: w.files.map((f) => (f.name === "logo.png" ? { ...f, bytes } : f)),
    }));
  replace(phone, new Uint8Array([0, 1]));
  replace(laptop, new Uint8Array([0, 2]));
  await phone.sync();
  const { conflicts } = await laptop.sync();
  assert.deepEqual(conflicts, [{ path: "logo.png", copy: "logo-github.png" }]);
  const copy = laptop.workspaces[0].files.find(
    (f) => f.name === "logo-github.png",
  )!;
  assert.deepEqual(copy.bytes, new Uint8Array([0, 1]));
});

test("a file and a folder with the same name are both kept", async () => {
  const { github, phone, laptop } = await pair();
  phone.write("data", "phone");
  laptop.write("data/list.c", "laptop");
  await phone.sync();
  const { renamedFiles } = await laptop.sync();
  assert.deepEqual(renamedFiles, [{ from: "data", to: "data-2" }]);
  await phone.sync();
  const expected = {
    "a.c": "1",
    "b.c": "1",
    "data-2": "phone",
    "data/list.c": "laptop",
  };
  assert.deepEqual(laptop.files(), expected);
  assert.deepEqual(phone.files(), expected);
  assert.equal(github.list()["Game/data-2"], "phone");
  assert.equal((await laptop.sync()).sent, 0);

  // The other way round: the folder arrives where this device has a new file.
  laptop.write("notes/a.txt", "laptop");
  phone.write("notes", "phone");
  await laptop.sync();
  await phone.sync();
  assert.equal(phone.files()["notes-2"], "phone");
  assert.equal(phone.files()["notes/a.txt"], "laptop");
});

test("a folder can take the name of a deleted file, and back", async () => {
  const { phone, laptop } = await pair({ "a.c": "1", data: "text" });
  phone.change((w) =>
    deleteFiles(
      w,
      w.files.filter((f) => f.name === "data"),
    ),
  );
  phone.write("data/list.c", "2");
  await phone.sync();
  await laptop.sync();
  assert.deepEqual(laptop.files(), { "a.c": "1", "data/list.c": "2" });
  laptop.change((w) => deleteFolder(w, "data"));
  laptop.write("data", "again");
  await laptop.sync();
  await phone.sync();
  assert.equal(Object.values(phone.files()).includes("again"), true);
  assert.equal(phone.files()["data/list.c"], undefined);
});

test("a very long name can still be copied", async () => {
  const long = "a." + "b".repeat(92);
  const { phone, laptop } = await pair({ [long]: "1" });
  phone.write(long, "phone");
  laptop.write(long, "laptop");
  await phone.sync();
  const { conflicts } = await laptop.sync();
  assert.equal(laptop.files()[conflicts[0].copy], "phone");
});

test("files Clover can't open stay on GitHub untouched", async () => {
  const { github, phone } = await pair();
  const large = "x".repeat(MAX_FILE + 1);
  await github.edit({
    "Game/a.c": large,
    "Game/what?.txt": "name",
    "Game/B.c": "same name as b.c",
    "Game/raw": large,
    "other/readme.md": "mine",
  });
  const before = github.list();
  const { skipped } = await phone.sync();
  assert.deepEqual(skipped.sort(), ["B.c", "a.c", "raw", "what?.txt"]);
  phone.write("a.c", "local edit");
  phone.write("b.c", "2");
  // On GitHub this folder would replace the file.
  phone.write("raw/list.c", "3");
  assert.equal((await phone.sync()).skipped.includes("raw/list.c"), true);
  assert.deepEqual(github.list(), { ...before, "Game/b.c": "2" });
  assert.equal(phone.files()["a.c"], "local edit");
  assert.equal(phone.files()["raw/list.c"], "3");
});

test("removing a workspace's folder on GitHub never empties the device", async () => {
  const { github, phone } = await pair();
  await github.edit({
    "Game/a.c": null,
    "Game/b.c": null,
    "Game/.clover.json": null,
  });
  await phone.sync();
  assert.deepEqual(phone.files(), { "a.c": "1", "b.c": "1" });
  assert.equal(github.list()["Game/a.c"], "1");
});

test("a damaged description stops the sync instead of duplicating the workspace", async () => {
  const { github, phone } = await pair();
  await github.edit({ "Game/.clover.json": '{"version":2}' });
  const before = github.head;
  await assert.rejects(phone.sync(), /can't read Game\/\.clover\.json/);
  assert.equal(github.head, before);
});

test("notebook outputs stay on the device and never conflict", async () => {
  const book = JSON.stringify({
    format: "clover-c-notebook",
    version: 1,
    cells: [
      { kind: "code", source: "int a;" },
      { kind: "code", source: "int b;" },
    ],
  });
  const { github, phone, laptop } = await pair({
    "n.ccnb": serialize(newDoc("n.ccnb", book)),
  });
  const run = (device: Device, text: string) =>
    device.change((w) => ({
      ...w,
      files: w.files.map((f) => ({
        ...f,
        cells: f.cells!.map((c) => ({ ...c, output: { text, series: [] } })),
      })),
    }));
  run(phone, "phone");
  run(laptop, "laptop");
  assert.equal((await phone.sync()).sent, 0);
  phone.change((w) => ({
    ...w,
    files: w.files.map((f) => ({
      ...f,
      cells: f.cells!.with(1, { ...f.cells![1], source: "int c;" }),
    })),
  }));
  await phone.sync();
  const [first] = laptop.workspaces[0].files[0].cells!;
  const { conflicts } = await laptop.sync();
  assert.deepEqual(conflicts, []);
  const cells = laptop.workspaces[0].files[0].cells!;
  assert.deepEqual(
    cells.map((c) => [c.source, c.output?.text]),
    [
      ["int a;", "laptop"],
      ["int c;", undefined],
    ],
  );
  assert.equal(cells[0].id, first.id);
  assert.doesNotMatch(github.list()["Game/n.ccnb"], /laptop|phone/);
});

test("reconnecting to a different repository keeps every version", async () => {
  const { phone } = await pair();
  const other = new FakeGitHub();
  await other.edit({
    ...Object.fromEntries(Object.entries(phone.github.list())),
    "Game/a.c": "elsewhere",
  });
  phone.change((w) => ({ ...w, sync: { ...w.sync!, repository: 8 } }));
  phone.github = other;
  phone.repository = undefined;
  await phone.sync();
  assert.deepEqual(phone.files(), {
    "a-github.c": "elsewhere",
    "a.c": "1",
    "b.c": "1",
  });
});

test("explains problems with the key, the repository and the connection", async () => {
  const github = new FakeGitHub();
  const failure = (name: string) => (error: unknown) =>
    error instanceof GitHubError && error.failure === name;
  await assert.rejects(connect("wrong", "", github.fetch), failure("key"));
  await assert.rejects(
    connect(github.token, "ada/nothing", github.fetch),
    failure("missing"),
  );
  github.isPrivate = false;
  await assert.rejects(
    connect(github.token, "", github.fetch),
    failure("public"),
  );
  github.isPrivate = true;
  const device = new Device(github, workspace("Game", { "a.c": "1" }));
  await device.sync();
  github.online = false;
  device.write("a.c", "offline edit");
  await assert.rejects(device.sync(), failure("offline"));
  github.online = true;
  await device.sync();
  assert.equal(github.list()["Game/a.c"], "offline edit");
});
