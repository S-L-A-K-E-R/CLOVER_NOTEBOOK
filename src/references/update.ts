import { allFolders, type Doc, type Workspace } from "../model.ts";
import {
  basename,
  dirname,
  isInside,
  join,
  parents,
  relativePath,
  resolvePath,
  splitExtension,
} from "../paths.ts";
import { includeFolders } from "../project/projectOptions.ts";
import { withCells } from "../workspace.ts";
import { parts, type Mention } from "./mentions.ts";

// After files or folders get another path, finds every place that names them,
// and what to write there instead. The files themselves can move too, which
// changes how they reach others.

export type PathUpdate = {
  // Stays the same while the user types the new name.
  key: string;
  // The file with this place, as it was before, and the cell or file id.
  doc: Doc;
  part: string;
  source: string;
  from: number;
  to: number;
  // Missing where only the user can tell, such as after a variable.
  text?: string;
};

/** A folder that got another path, with everything in it. */
export type MovedFolder = { from: string; to: string };

const sources = [".c", ".cpp", ".cc", ".cxx", ".C"];

class Paths {
  readonly files: Map<string, string>;
  readonly folders: Set<string>;
  private readonly byName = new Map<string, string[]>();
  constructor(w: Workspace) {
    this.files = new Map(w.files.map((f) => [f.name, f.id]));
    this.folders = new Set(allFolders(w));
    for (const { name } of w.files) {
      const same = this.byName.get(basename(name));
      if (same) same.push(name);
      else this.byName.set(basename(name), [name]);
    }
  }
  /** Every file whose path ends in this one. */
  endingIn(path: string) {
    return (this.byName.get(basename(path)) ?? []).filter(
      (name) => name === path || name.endsWith("/" + path),
    );
  }
}

type Found = {
  target: string;
  // What follows a folder, as in src/*.c.
  rest: string;
  // From the file, from the root, or from another folder.
  base: "file" | "root" | { through: string };
};

export function pathUpdates(
  before: Workspace,
  after: Workspace,
  folder?: MovedFolder,
): PathUpdate[] {
  const old = new Paths(before);
  // Where the build of the project looks for headers.
  const foldersFor = (path: string) => includeFolders(before.files, path);
  const next = new Paths(after);
  const names = new Map(after.files.map((f) => [f.id, f.name]));
  const moved = before.files.filter((f) => {
    const name = names.get(f.id);
    return name !== undefined && name !== f.name;
  });
  if (!moved.length && !folder) return [];
  const movedIds = new Set(moved.map((f) => f.id));
  const newFolder = (path: string) =>
    folder && (path === folder.from || isInside(path, folder.from))
      ? folder.to + path.slice(folder.from.length)
      : path;
  const newPath = (path: string) => {
    const id = old.files.get(path);
    return (id !== undefined && names.get(id)) || newFolder(path);
  };
  // Most files name none of the moved ones, so a quick look rules them out.
  const hints = new Set<string>(folder ? [basename(folder.from)] : []);
  for (const f of moved) {
    hints.add(splitExtension(basename(f.name))[0]);
    hints.add(basename(names.get(f.id)!));
  }
  const spaced = [...hints].some((hint) => /[^\w.-]/.test(hint));
  const mayName = (source: string) =>
    spaced || [...hints].some((hint) => source.includes(hint));

  const updates: PathUpdate[] = [];
  for (const doc of before.files) {
    const name = names.get(doc.id);
    if (name === undefined) continue;
    for (const { id: part, source, mentions } of parts(doc)) {
      if (!movedIds.has(doc.id) && !mayName(source)) continue;
      for (const mention of mentions().toSorted((a, b) => a.from - b.from)) {
        const text = rewritten(mention, doc.name, name);
        if (text === mention.path) continue;
        const { from, to } = mention;
        updates.push({
          key: [part, from, mention.path].join(":"),
          doc,
          part,
          source,
          from,
          to,
          text,
        });
      }
    }
  }
  return updates;

  // The path as it should be written, or undefined if only the user can tell.
  function rewritten(
    mention: Mention,
    from: string,
    to: string,
  ): string | undefined {
    const { path: raw, kind } = mention;
    if (kind === "object") return rewrittenObject(mention, from, to);
    const link = kind === "link";
    const path = link ? decoded(raw) : raw.replaceAll("\\", "/");
    const found = find({ ...mention, path }, from);
    // Not a file of the workspace.
    if (!found) return raw;
    if (found === "unclear") return undefined;
    const target = newPath(found.target);
    const was = written(found.target, found, dirname(from), found.base);
    const base =
      typeof found.base === "object"
        ? { through: newFolder(found.base.through) }
        : found.base;
    let now = written(target, found, dirname(to), base);
    const included = kind === "quoted" || kind === "angled";
    if (included) {
      const id = old.files.get(found.target);
      const reaches = (text: string | undefined) =>
        text !== undefined &&
        includePath(next, text, dirname(to), kind) === target;
      if (id !== undefined && !reaches(now ?? path)) {
        const nearby = relativePath(dirname(to), target);
        // Clang looks for <…> only from the root and the folders it is given.
        if (kind === "quoted" && typeof base !== "object") now = nearby;
        else if (now === undefined) now = kind === "quoted" ? nearby : target;
      }
    }
    // A name in a sentence is no more wrong after the file moved.
    if (now === undefined) return kind === "prose" ? raw : undefined;
    if (now === was) return raw;
    if (path.startsWith("/")) now = "/" + now;
    else if (path.startsWith("./") && !now.startsWith(".")) now = "./" + now;
    if (path.endsWith("/") && !now.endsWith("/")) now += "/";
    if (link) return encoded(now);
    return raw.includes("\\") && !raw.includes("/")
      ? now.replaceAll("/", "\\")
      : now;
  }

  // list.o follows list.c, wherever the Makefile puts it.
  function rewrittenObject(mention: Mention, from: string, to: string): string {
    const { path } = mention;
    const [stem, extension] = splitExtension(path);
    for (const source of sources) {
      const whole = rewritten(
        { ...mention, kind: "word", path: stem + source },
        from,
        to,
      );
      if (whole !== undefined && whole !== stem + source)
        return splitExtension(whole)[0] + extension;
    }
    const matches = sources.flatMap((source) =>
      old.endingIn(basename(stem) + source),
    );
    if (matches.length !== 1) return path;
    const name = splitExtension(basename(newPath(matches[0])))[0];
    return join(dirname(path), name + extension);
  }

  function find(mention: Mention, from: string): Found | "unclear" | undefined {
    const { path, kind } = mention;
    const here = dirname(from);
    const bases: [Found["base"], string][] =
      kind === "quoted" || kind === "word" || kind === "prose"
        ? [
            ["file", join(here, path)],
            ["root", path],
          ]
        : kind === "link"
          ? [path.startsWith("/") ? ["root", path] : ["file", join(here, path)]]
          : kind === "variable"
            ? []
            : [["root", path]];
    for (const [base, full] of bases) {
      const target = resolvePath(full);
      if (old.files.has(target)) return { target, rest: "", base };
    }
    const included = kind === "quoted" || kind === "angled";
    if (included)
      for (const through of foldersFor(from)) {
        const target = resolvePath(join(through, path));
        if (old.files.has(target))
          return { target, rest: "", base: { through } };
      }
    else
      for (const [base, full] of bases) {
        const target = resolvePath(full);
        if (old.folders.has(target)) {
          // "src" alone is only a folder where the reader expects one.
          if (mention.folder || path.includes("/"))
            return { target, rest: "", base };
          continue;
        }
        const inside = parents(target).findLast((p) => old.folders.has(p));
        if (inside)
          return { target: inside, rest: target.slice(inside.length), base };
      }
    if (kind === "string" || kind === "link") return;
    // Reached through a folder that the build adds, such as -Iinclude.
    const name = resolvePath(path);
    const matches = old.endingIn(name);
    if (matches.length === 1) {
      const [target] = matches;
      const through = target.slice(0, -name.length - 1);
      return { target, rest: "", base: { through } };
    }
    // Several files could be meant. It only matters if one of them moved.
    if (
      kind !== "prose" &&
      matches.length &&
      matches.some((match) => newPath(match) !== match)
    )
      return "unclear";
  }

  function written(
    target: string,
    { rest }: Found,
    here: string,
    base: Found["base"],
  ) {
    if (base === "root") return target + rest;
    if (base === "file") {
      if (target === here) return rest ? rest.slice(1) : ".";
      return relativePath(here, target) + rest;
    }
    if (!isInside(target, base.through)) return;
    return base.through ? target.slice(base.through.length + 1) : target;
  }
}

// The file that an #include reaches, as Clang looks for it here.
function includePath(
  paths: Paths,
  text: string,
  here: string,
  kind: "quoted" | "angled",
) {
  return [...(kind === "quoted" ? [join(here, text)] : []), text]
    .map(resolvePath)
    .find((path) => paths.files.has(path));
}

function decoded(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
const encoded = (path: string) =>
  path.replace(/[\s%?#()<>"]/g, (c) =>
    /[()]/.test(c)
      ? "%" + c.charCodeAt(0).toString(16).toUpperCase()
      : encodeURIComponent(c),
  );

/** The files with the new paths written in, except where the user said no. */
export function applyUpdates(
  w: Workspace,
  updates: PathUpdate[],
  skipped: ReadonlySet<string> = new Set(),
): Workspace {
  const byPart = new Map<string, PathUpdate[]>();
  for (const update of updates) {
    if (update.text === undefined || skipped.has(update.key)) continue;
    byPart.set(update.part, [...(byPart.get(update.part) ?? []), update]);
  }
  if (!byPart.size) return w;
  const edited = (id: string, source: string) =>
    (byPart.get(id) ?? [])
      .toSorted((a, b) => b.from - a.from)
      .reduce(
        (text, { from, to, text: path }) =>
          text.slice(0, from) + path + text.slice(to),
        source,
      );
  return {
    ...w,
    files: w.files.map((doc) => {
      if (doc.cells)
        return doc.cells.some((c) => byPart.has(c.id))
          ? withCells(
              doc,
              doc.cells.map((c) =>
                byPart.has(c.id) ? { ...c, source: edited(c.id, c.source) } : c,
              ),
            )
          : doc;
      return byPart.has(doc.id)
        ? { ...doc, source: edited(doc.id, doc.source) }
        : doc;
    }),
  };
}
