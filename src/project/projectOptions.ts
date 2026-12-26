import type { Doc } from "../model.ts";
import {
  basename,
  dirname,
  isInside,
  join,
  parents,
  resolvePath,
} from "../paths.ts";
import { defineName, type BuildOptions } from "./buildOptions.ts";
import { readCMake, type CMakeOptions } from "./cmake.ts";
import { readMakefile } from "./makefile.ts";
import {
  projectFileName,
  readProjectFile,
  type ProjectFile,
} from "./projectFile.ts";

// How the programs of a workspace are compiled: where their headers are and
// which macros they get. It comes from the build file, and the user can set it
// in Project settings, which writes a file of its own.

export type ProjectOptions = BuildOptions & {
  // What the build files say, before the user's own settings.
  build: BuildOptions;
  // The build files that say something, by path.
  from: string[];
  // The user's settings, and where they are or would be.
  file: ProjectFile;
  path: string;
  // Why the file of the settings can't be read.
  problem?: string;
};

const makefiles = ["GNUmakefile", "makefile", "Makefile"];
const isBuildFile = (path: string) =>
  makefiles.includes(basename(path)) || basename(path) === "CMakeLists.txt";
/** Whether this file can change how programs are compiled. */
export const setsOptions = (path: string) =>
  isBuildFile(path) ||
  /\.(mk|cmake)$/.test(path) ||
  basename(path) === projectFileName;
const mostFolders = 300;

class Project {
  readonly names: string[];
  readonly settings: Doc[];
  private readonly folders: string[];
  private readonly known = new Map<string, ProjectOptions>();
  private readonly makes = new Map<string, BuildOptions>();
  private readonly cmakes = new Map<string, CMakeOptions>();

  constructor(names: string[], settings: Doc[]) {
    this.names = names;
    this.settings = settings;
    this.folders = settings.length ? [...new Set(names.flatMap(parents))] : [];
  }
  same(names: string[], settings: Doc[]) {
    return (
      names.length === this.names.length &&
      settings.length === this.settings.length &&
      settings.every((doc, i) => doc.source === this.settings[i].source) &&
      names.every((name, i) => name === this.names[i])
    );
  }
  private readonly read = (path: string) =>
    this.settings.find((doc) => doc.name === path)?.source;

  // The build files around a program, the nearest first. If there are none, those
  // nearest to the root.
  private buildFiles(program: string) {
    const all = this.settings.map((doc) => doc.name).filter(isBuildFile);
    const depth = (path: string) => path.split("/").length;
    const around = all.filter((path) => isInside(program, dirname(path)));
    const least = Math.min(...all.map(depth));
    return (
      around.length ? around : all.filter((path) => depth(path) === least)
    ).sort((a, b) => depth(b) - depth(a));
  }

  of(program: string): ProjectOptions {
    const known = this.known.get(program);
    if (known) return known;
    const found: BuildOptions = { include: [], defines: [] };
    const from: string[] = [];
    const files = this.buildFiles(program);
    const add = (path: string, { include, defines }: BuildOptions) => {
      const useful = include.filter(
        (folder) => folder && this.folders.includes(folder),
      );
      if (useful.length || defines.length) from.push(path);
      found.include.push(...useful);
      // The nearest one wins.
      found.defines.unshift(...defines);
    };
    for (const path of files) {
      if (basename(path) === "CMakeLists.txt") continue;
      let read = this.makes.get(path);
      if (!read) {
        read = readMakefile(path, { read: this.read, folders: this.folders });
        this.makes.set(path, read);
      }
      add(path, read);
    }
    // One in a folder is a part of the one above it.
    const top = files.findLast((path) => basename(path) === "CMakeLists.txt");
    if (top) {
      let read = this.cmakes.get(top);
      if (!read)
        this.cmakes.set(top, (read = readCMake(top, { read: this.read })));
      const own = read.programs.find(({ sources }) =>
        sources.includes(program),
      );
      add(top, {
        include: read.include,
        defines: [...read.defines, ...(own?.defines ?? [])],
      });
    }
    const build = {
      include: [...new Set(found.include)].slice(0, mostFolders),
      defines: lastOfEach(found.defines),
    };

    const settings = this.settings
      .filter(
        ({ name }) =>
          basename(name) === projectFileName &&
          isInside(program, dirname(name)),
      )
      .sort((a, b) => b.name.length - a.name.length)[0];
    let file: ProjectFile = {};
    let problem: string | undefined;
    try {
      if (settings) file = readProjectFile(settings.source);
    } catch (error) {
      problem = (error as Error).message;
    }
    const path =
      settings?.name ?? join(dirname(files.at(-1) ?? ""), projectFileName);
    const options: ProjectOptions = {
      include:
        file.include?.map((folder) => fromRoot(path, folder)) ?? build.include,
      defines: file.defines ? lastOfEach(file.defines) : build.defines,
      build,
      from,
      file,
      path,
      problem,
    };
    this.known.set(program, options);
    return options;
  }
}

const fromRoot = (file: string, folder: string) =>
  resolvePath(join(dirname(file), folder));

// Clang warns about a macro that is defined twice.
const lastOfEach = (defines: string[]) => [
  ...new Map(defines.map((define) => [defineName(define), define])).values(),
];

const projects = new WeakMap<Doc[], Project>();
let latest: Project | undefined;

/** `files` are those of the workspace, and `program` is the path of a source file. */
export function projectOptions(files: Doc[], program: string): ProjectOptions {
  let project = projects.get(files);
  if (!project) {
    // Every key press makes a new list, and rarely changes any of this.
    const names = files.map((doc) => doc.name);
    const settings = files.filter((doc) => !doc.bytes && setsOptions(doc.name));
    project = latest?.same(names, settings)
      ? latest
      : new Project(names, settings);
    latest = project;
    projects.set(files, project);
  }
  return project.of(program);
}

/** Where the programs of a workspace find headers, apart from their own folder. */
export const includeFolders = (files: Doc[], program: string) =>
  projectOptions(files, program).include;
