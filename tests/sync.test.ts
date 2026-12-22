import assert from "node:assert/strict";
import test from "node:test";
import { allFolders, newDoc, serialize, type Workspace } from "../src/model.ts";
import { Gists } from "../src/sync/gists.ts";
import { connect, GitHub, GitHubError } from "../src/sync/github.ts";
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

const notebook = serialize(
  newDoc(
    "n.ccnb",
    JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      cells: [
        { kind: "code", source: "int a;" },
        { kind: "code", source: "int b;" },
      ],
    }),
  ),
);

class Device {
  workspaces: Workspace[];
  gists?: Gists;
  github: FakeGitHub;
  // Edits the user makes while a sync is on its way.
  typing?: () => void;
  constructor(github: FakeGitHub, ...workspaces: Workspace[]) {
    this.github = github;
    this.workspaces = workspaces;
  }
  async sync() {
    const { fetch, token } = this.github;
    this.gists ??= new Gists(
      new GitHub(token, undefined, fetch),
      (await connect(token, fetch)).login,
    );
    const typing = this.typing;
    this.typing = undefined;
    const running = sync(this.gists, this.workspaces, {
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

test("each workspace becomes a readable secret Gist", async () => {
  const github = new FakeGitHub();
  const device = new Device(
    github,
    workspace("My game", { "src/main.c": "int x;\n" }),
    workspace("Notes", { "todo.md": "- ship\n" }),
  );
  await device.sync();
  assert.deepEqual(github.names(), ["My game", "Notes"]);
  assert.equal(github.find("Notes").public, false);
  assert.equal(github.files("Notes")["todo.md"], "- ship\n");
  assert.equal(github.files("My game")["src%2Fmain.c"], "int x;\n");
  const before = structuredClone([...github.gists]);
  const { sent, received } = await device.sync();
  assert.deepEqual([sent, received], [0, []]);
  assert.deepEqual([...github.gists], before);
});

test("a new device swaps its example for the latest code and lists the rest", async () => {
  const github = new FakeGitHub();
  await new Device(
    github,
    workspace("Notes", { "todo.md": "- ship\n" }),
    workspace("Game", { "game.c": "int main(void) {}\n" }),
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
  assert.equal(github.files("Work")["a.c"], "phone");
  assert.equal(github.files("Work (2)")["a.c"], "laptop");
});

test("an identical workspace that was never linked is not stored twice", async () => {
  const { github, phone } = await pair();
  phone.change(({ sync: _, ...w }) => w);
  phone.gists = undefined;
  await phone.sync();
  assert.deepEqual(github.names(), ["Game"]);
  assert.equal(phone.workspaces.length, 1);
});

test("empty files, blank files and folders survive the trip", async () => {
  const github = new FakeGitHub();
  const phone = new Device(
    github,
    addFolder(
      workspace("Game", { "a.c": "x", "src/empty.h": "", "blank.txt": "\n\n" }),
      "assets/raw",
    ),
  );
  await phone.sync();
  const laptop = new Device(github, workspace("My workspace", example));
  await laptop.sync();
  assert.deepEqual(laptop.files(), phone.files());
  assert.deepEqual(allFolders(laptop.workspaces[0]), [
    "assets",
    "assets/raw",
    "src",
  ]);
  laptop.write("src/empty.h", "#define FULL");
  laptop.write("a.c", "");
  await laptop.sync();
  await phone.sync();
  assert.deepEqual(phone.files(), {
    "a.c": "",
    "blank.txt": "\n\n",
    "src/empty.h": "#define FULL",
  });
});

test("a file over 1 MB arrives whole", async () => {
  const big = "1234567\n".repeat(200_000);
  const { laptop } = await pair({ "big.csv": big });
  assert.equal(laptop.files()["big.csv"], big);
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
  assert.equal(github.files("Game")["a-github.c"], "phone");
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

test("a save by another device at the same moment is not lost", async () => {
  const { github, phone, laptop } = await pair({
    "a.c": "1",
    "b.c": "1",
    "c.c": "1",
  });
  // The laptop edits one file and deletes another. Before its save lands, the
  // phone saves changes to both of them and to a third.
  laptop.write("a.c", "laptop");
  laptop.change((w) =>
    deleteFiles(
      w,
      w.files.filter((f) => f.name === "b.c"),
    ),
  );
  phone.write("a.c", "phone");
  phone.write("b.c", "phone");
  phone.write("c.c", "phone");
  github.beforeSave = async () => {
    await phone.sync();
  };
  const { conflicts } = await laptop.sync();
  assert.deepEqual(conflicts, [{ path: "a.c", copy: "a-github.c" }]);
  const expected = {
    "a-github.c": "phone",
    "a.c": "laptop",
    "b.c": "phone",
    "c.c": "phone",
  };
  assert.deepEqual(laptop.files(), expected);
  for (let i = 0; i < 2; i++) {
    await phone.sync();
    await laptop.sync();
  }
  assert.deepEqual(phone.files(), expected);
  assert.deepEqual(laptop.files(), expected);
});

test("a save within the same second is still noticed", async () => {
  const { github, phone, laptop } = await pair();
  github.frozen = true;
  phone.write("a.c", "phone");
  await phone.sync();
  await laptop.sync();
  laptop.write("b.c", "laptop");
  await laptop.sync();
  await phone.sync();
  assert.equal(phone.files()["b.c"], "laptop");
});

test("an outdated list right after a save does not undo it", async () => {
  const { github, phone } = await pair();
  const gist = github.find("Game");
  const { updated } = gist;
  phone.write("a.c", "new");
  await phone.sync();
  gist.updated = updated;
  await phone.sync();
  assert.equal(phone.files()["a.c"], "new");
  assert.equal(github.files("Game")["a.c"], "new");
});

test("a sync stopped after sending causes no conflict later", async () => {
  const { phone, laptop } = await pair();
  phone.write("a.c", "phone");
  const unsaved = phone.workspaces;
  await phone.sync();
  // The page closed before it could note that the file was sent.
  phone.workspaces = unsaved;
  phone.gists = undefined;
  const { conflicts, sent } = await phone.sync();
  assert.deepEqual([conflicts, sent], [[], 0]);
  await laptop.sync();
  assert.equal(laptop.files()["a.c"], "phone");
});

test("files Clover can't open stay on GitHub untouched", async () => {
  const { github, phone } = await pair({ "a.c": "1", "n.ccnb": notebook });
  github.edit("Game", { "bad:name.c": "?", "n.ccnb": "{", "A.C": "again" });
  const { skipped } = await phone.sync();
  assert.deepEqual(skipped.sort(), ["A.C", "bad:name.c", "n.ccnb"]);
  assert.deepEqual(phone.files(), { "a.c": "1", "n.ccnb": notebook });
  phone.write("a.c", "2");
  await phone.sync();
  const files = github.files("Game");
  assert.deepEqual(
    [files["a.c"], files["bad:name.c"], files["n.ccnb"], files["A.C"]],
    ["2", "?", "{", "again"],
  );
});

test("deleting a Gist never deletes the work on a device", async () => {
  const { github, phone } = await pair();
  const old = github.find("Game").id;
  phone.change((w) => deleteFiles(w, [w.files[0]]));
  github.gists.clear();
  await phone.sync();
  assert.deepEqual(phone.files(), { "b.c": "1" });
  assert.equal(github.files("Game")["b.c"], "1");
  const { gist, files } = phone.workspaces[0].sync!;
  assert.notEqual(gist, old);
  assert.deepEqual(Object.keys(files), ["b.c"]);
  assert.equal((await phone.sync()).sent, 0);
});

test("another account gets its own Gists", async () => {
  const { github, phone } = await pair();
  // Anyone who has the address of a Gist can read it.
  github.login = "grace";
  phone.gists = undefined;
  phone.write("a.c", "grace");
  await phone.sync();
  assert.deepEqual(
    [...github.gists.values()].map((g) => [
      g.owner,
      g.versions[0].files["a.c"],
    ]),
    [
      ["ada", "1"],
      ["grace", "grace"],
    ],
  );
});

test("a damaged description stops the sync instead of duplicating the workspace", async () => {
  const { github, phone } = await pair();
  github.edit("Game", { ".clover.json": '{"version":2}' });
  await assert.rejects(phone.sync(), /can't read \.clover\.json/);
  assert.equal(github.gists.size, 1);
  assert.deepEqual(phone.files(), { "a.c": "1", "b.c": "1" });
});

test("a workspace too large for a Gist does not hold up the others", async () => {
  const github = new FakeGitHub();
  const many = Object.fromEntries(
    Array.from({ length: 300 }, (_, i) => [`f${i}.c`, "x"]),
  );
  const device = new Device(
    github,
    workspace("Huge", many),
    workspace("Small", { "a.c": "1" }),
  );
  await assert.rejects(device.sync(), /Huge: a Gist holds up to 299 files/);
  assert.deepEqual(github.names(), ["Small"]);
});

test("notebook outputs stay on the device and never conflict", async () => {
  const { github, phone, laptop } = await pair({ "n.ccnb": notebook });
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
  assert.doesNotMatch(github.files("Game")["n.ccnb"], /laptop|phone/);
});

test("explains problems with the key and the connection", async () => {
  const github = new FakeGitHub();
  const failure = (name: string) => (error: unknown) =>
    error instanceof GitHubError && error.failure === name;
  await assert.rejects(connect("wrong", github.fetch), failure("key"));
  const device = new Device(github, workspace("Game", { "a.c": "1" }));
  github.canWrite = false;
  await assert.rejects(device.sync(), failure("permission"));
  github.canWrite = true;
  await device.sync();
  github.online = false;
  device.write("a.c", "offline edit");
  await assert.rejects(device.sync(), failure("offline"));
  github.online = true;
  await device.sync();
  assert.equal(github.files("Game")["a.c"], "offline edit");
});
