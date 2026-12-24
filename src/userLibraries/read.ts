import { catalog } from "../catalog.ts";
import { cppEdition, cppYear } from "../cppHeaders.ts";
import { isCppSource, isSource } from "../language.ts";
import { uid } from "../model.ts";
import { basename, dirname, isInside, join, resolvePath } from "../paths.ts";
import type { Source } from "../runtime/protocol.ts";
import {
  includesOf,
  isHeader,
  languageOfLibrary,
  manifestName,
  sortHeaders,
  type LibraryOrigin,
  type UserLibrary,
} from "./library.ts";
import { matches, readManifest } from "./manifest.ts";
import { t } from "../i18n/translate.ts";

export const maxFiles = 500;
const maxBytes = 8 * 1024 * 1024;

// Folders that hold no part of the library itself.
const tests =
  /^(\..*|tests?|testing|unit-?tests?|bench(marks?)?|fuzz(ing|ers?)?|node_modules|__MACOSX)$/i;
const extras =
  /^(docs?|tools?|scripts?|build|cmake.*|contrib|extras?|programs?|apps?|deprecated|oss-?fuzz)$/i;
const exampleFolder = /^(examples?|demos?|samples?)$/i;
const code =
  /\.(c|cc|cpp|cxx|h|hh|hpp|hxx|h\+\+|inc|inl|ipp|tpp|tcc|txx|def|tbl|tab|x)$/i;
const readme = /^readme(\.\w+)?$/i;
const licenseFile = /^(licen[cs]e|copying|unlicense)([.-].*)?$/i;

const isUseful = (path: string) => {
  const name = basename(path);
  return (
    code.test(name) ||
    name === manifestName ||
    readme.test(name) ||
    licenseFile.test(name)
  );
};
const foldersOf = (path: string) => path.split("/").slice(0, -1);
// Inside these, a folder such as "tools" is a part of the library.
const beforeCode = (folders: string[]) => {
  const at = folders.findIndex((folder) => /^(include|src)$/i.test(folder));
  return at < 0 ? folders : folders.slice(0, at);
};
const isBesides = (path: string) =>
  foldersOf(path).some((folder) => tests.test(folder)) ||
  beforeCode(foldersOf(path)).some((folder) => extras.test(folder));
const inExamples = (path: string) =>
  beforeCode(foldersOf(path)).some((folder) => exampleFolder.test(folder));

// Whether to read this file at all, before the whole library is known. Archives
// put everything in one folder, whose name says nothing.
export const mayBelong = (path: string) =>
  isUseful(path) && !isBesides(path.slice(path.indexOf("/") + 1));

// A main function that every build of the file has. Libraries often keep a small
// test program behind an #ifdef.
export function isProgram(source: string) {
  const main =
    /^[ \t]*(?:\w+[ \t]+)*main\s*\([^;{)]*\)\s*(?:->\s*int\s*)?\{/m.exec(
      source,
    );
  if (!main) return false;
  let depth = 0;
  for (const [, word] of source
    .slice(0, main.index)
    .matchAll(/^[ \t]*#[ \t]*(if|endif)/gm))
    depth += word === "if" ? 1 : -1;
  return depth <= 0;
}

// Take off the folders that all files share, unless they belong to the library.
function withoutRoot(files: Source[]) {
  const manifest = files
    .filter((file) => basename(file.path) === manifestName)
    .sort((a, b) => a.path.length - b.path.length)[0];
  const strip = (list: Source[], folder: string) =>
    folder
      ? list
          .filter((file) => isInside(file.path, folder))
          .map((file) => ({
            ...file,
            path: file.path.slice(folder.length + 1),
          }))
      : list;
  if (manifest) return strip(files, dirname(manifest.path));
  let result = files;
  for (;;) {
    const [first] = result[0]?.path.split("/") ?? [];
    if (
      !first ||
      /^(include|src|source|lib)$/i.test(first) ||
      !result.every((file) => isInside(file.path, first))
    )
      return result;
    result = strip(result, first);
  }
}

function describe(files: Source[]) {
  const text = files.find(
    (file) => !dirname(file.path) && readme.test(file.path),
  )?.content;
  // The first paragraph, without titles, badges, lists and code.
  const paragraph = text
    ?.replace(/^(```|~~~)[\s\S]*?^\1/gm, "")
    .replace(/<[^>]*>/g, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, (link, label) =>
      link.startsWith("!") ? "" : label,
    )
    .replace(/^#.*$|^.*\n[ \t]*(={3,}|-{3,})[ \t]*$/gm, "")
    .split(/\n\s*\n/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .find((part) => /^[A-Za-z0-9*_`"]/.test(part) && part.length > 15);
  const plain = paragraph?.replace(/[*`]|\b_|_\b/g, "");
  return plain && plain.length > 200 ? plain.slice(0, 199) + "…" : plain;
}

function findLicense(files: Source[]) {
  const text = files.find(
    (file) => !dirname(file.path) && licenseFile.test(file.path),
  )?.content;
  if (!text) return;
  const known: [RegExp, string][] = [
    [/apache license/i, "Apache-2.0"],
    [/affero general public/i, "AGPL"],
    [/lesser general public/i, "LGPL"],
    [/general public license/i, "GPL"],
    [/mozilla public/i, "MPL-2.0"],
    [/boost software license/i, "BSL-1.0"],
    [/permission is hereby granted, free of charge/i, "MIT"],
    [/redistribution and use in source and binary/i, "BSD"],
    [/provided 'as-is'/i, "zlib"],
    [/public domain/i, "Public domain"],
    [/permission to use, copy, modify, and/i, "ISC"],
  ];
  return (
    known.find(([pattern]) => pattern.test(text))?.[1] ?? t("See its license")
  );
}

const cHeaders = new Set(
  catalog.filter((entry) => entry.edition).map((entry) => entry.header),
);
const bundled = new Set(catalog.map((entry) => entry.header));

// Which headers programs include, and from which folders.
function findPublic(files: Source[], include?: string[]) {
  const headers = files.map((file) => file.path).filter(isHeader);
  const below = (folder: string) =>
    headers.filter((path) => isInside(path, folder));
  const beside = (folder: string) =>
    headers.filter((path) => dirname(path) === folder);
  const named = (folder: string, paths: string[]) =>
    paths.map((path) => (folder ? path.slice(folder.length + 1) : path));
  if (include) {
    const folders = include.map((folder) => resolvePath(folder));
    const empty = folders.find((folder) => !below(folder).length);
    if (empty !== undefined)
      throw Error(
        t(
          '{manifestName}: the folder "{folder}" in "include" has no headers.',
          { manifestName, folder: empty || "." },
        ),
      );
    return {
      folders,
      headers: folders.flatMap((folder) => named(folder, below(folder))),
    };
  }
  if (below("include").length)
    return {
      folders: ["include"],
      headers: named("include", below("include")),
    };
  if (beside("").length) return { folders: [""], headers: beside("") };
  const [folder] = headers
    .map(dirname)
    .sort(
      (a, b) => a.split("/").length - b.split("/").length || (a < b ? -1 : 1),
    );
  // Some are included as "name/name.h" instead.
  return folder === undefined
    ? { folders: [], headers: [] }
    : { folders: [folder, ""], headers: named(folder, beside(folder)) };
}

// The source files that belong to the library when no manifest says so. Projects keep
// other programs and copies of other libraries beside it.
function likelySources(
  paths: string[],
  headerFolder: string,
  singleFile: boolean,
) {
  // A single-file library is complete, whatever other folders hold.
  if (singleFile) return paths.filter((path) => dirname(path) === headerFolder);
  const inCode = (path: string) =>
    ["src", "source", "lib", headerFolder].some(
      (folder) => folder && isInside(path, folder),
    ) ||
    (!headerFolder && !dirname(path));
  return paths.some(inCode) ? paths.filter(inCode) : paths;
}

const implementation =
  /^[ \t]*#[ \t]*if(?:def)?\b[^\n]*?\b([A-Za-z_]\w*_(?:IMPLEMENTATION|IMPL))\b/m;

// The file of a C++ module, which Clover can't build. Libraries that have one
// also work with headers alone.
const isModule = /^\s*(export\s+)?module\s*[\w.:]*\s*;/m;

// The standard that the files ask for: C++17, or the one that brought a header
// they include or a word they use.
function neededCpp(files: Source[]) {
  if (!files.some(({ path }) => isCppSource(path) || /\.(hh|h..)$/i.test(path)))
    return;
  const years = files.flatMap(({ path, content }) => [
    /^\s*(concept\s+\w+\s*=|requires\b|co_(await|return|yield)\b|consteval\b|constinit\b)/m.test(
      isHeader(path) || isCppSource(path) ? content : "",
    )
      ? 2020
      : 2017,
    ...includesOf(content)
      .filter((entry) => !entry.conditional)
      .map(({ name }) => cppYear(cppEdition.get(name) ?? "C++17")),
  ]);
  // C++98 is 1998, so the newest is the largest.
  return "gnu++" + (Math.max(...years) % 100);
}

export type Reading = {
  library: UserLibrary;
  // Headers that nothing here has. The library may need another one.
  missing: string[];
};

// Works out what a folder of files offers. Throws what the user has to fix.
export function readLibrary(
  input: Source[],
  suggestedName: string,
  origin?: LibraryOrigin,
): Reading {
  const all = withoutRoot(input.filter((file) => isUseful(file.path))).filter(
    (file) => !isBesides(file.path),
  );
  const text = all.find((file) => file.path === manifestName)?.content;
  const manifest = text === undefined ? {} : readManifest(text);
  const own = all.filter(
    (file) => code.test(file.path) && !inExamples(file.path),
  );
  const programs = new Set(
    own
      .filter(({ path, content }) => isSource(path) && isProgram(content))
      .map((file) => file.path),
  );
  const kept = own.filter((file) => !programs.has(file.path));

  const found = findPublic(kept, manifest.include);
  // The C library always comes first, so offering these would mislead.
  const available = [...new Set(found.headers)].filter(
    (header) => !cHeaders.has(header),
  );
  const name =
    (manifest.name ?? suggestedName.replace(/\.(c|h)(pp|xx|\+\+|\1)?$/i, ""))
      .replace(/[^\w .+-]+/g, "-")
      .replace(/^[^a-z0-9_]+|[ .-]+$/gi, "")
      .slice(0, 48) || "library";
  const unknown = manifest.headers?.find((path) => !available.includes(path));
  if (unknown)
    throw Error(
      t(
        '{manifestName}: "{unknown}" in "headers" is not in {folders}. Write it as programs include it.',
        {
          manifestName,
          unknown,
          folders:
            found.folders
              .map((folder) => folder || t("the main folder"))
              .join(", ") || t("any folder"),
        },
      ),
    );
  const headers = manifest.headers?.length
    ? manifest.headers
    : sortHeaders(available, name);
  if (!headers.length)
    throw Error(
      all.length || !input.length
        ? t(
            "There is no header here. A library needs at least one .h or .hpp file that programs can include.",
          )
        : t("There are no C or C++ files here."),
    );

  const fileOf = (header: string) =>
    kept.find(({ path }) =>
      found.folders.some((folder) => join(folder, header) === path),
    );
  const mainHeader = fileOf(headers[0]);
  const macros = headers.flatMap((header) => {
    const file = fileOf(header);
    const macro = implementation.exec(file?.content ?? "")?.[1];
    return macro ? [{ header, macro }] : [];
  });
  const codeFiles = kept.filter(
    (file) =>
      isSource(file.path) &&
      !(isCppSource(file.path) && isModule.test(file.content)),
  );
  // Files that others include whole. Some have an #if around it to borrow parts of
  // a file that is compiled by itself too.
  const included = new Set(
    kept.flatMap(({ path, content }) =>
      includesOf(content)
        .filter((entry) => !entry.conditional)
        .map((entry) => resolvePath(join(dirname(path), entry.name))),
    ),
  );
  let sources: string[];
  if (manifest.sources) {
    sources = [
      ...new Set(
        manifest.sources.flatMap((pattern) => {
          const list = own
            .map((file) => file.path)
            .filter((path) => isSource(path) && matches(pattern, path));
          if (!list.length)
            throw Error(
              t(
                '{manifestName}: no source file matches "{pattern}" in "sources".',
                {
                  manifestName,
                  pattern,
                },
              ),
            );
          return list;
        }),
      ),
    ];
    const program = sources.find((path) => programs.has(path));
    if (program)
      throw Error(
        t(
          '{program} has a main function, so it can\'t be part of a library. Take it out of "sources".',
          { program },
        ),
      );
  }
  // A source file that another file includes is compiled as a part of that one.
  else
    sources = likelySources(
      codeFiles.map((file) => file.path),
      found.folders[0],
      macros.length > 0,
    ).filter((path) => !included.has(path));

  const isExample = (path: string) =>
    inExamples(path) ||
    (!dirname(path) && /^(example|demo|sample)/i.test(basename(path)));
  const examples = all
    .filter(
      ({ path, content }) =>
        isSource(path) &&
        isProgram(content) &&
        (manifest.examples
          ? manifest.examples.some((pattern) => matches(pattern, path))
          : isExample(path)),
    )
    .map((file) => file.path)
    .slice(0, 20);

  const { privateFolders, missing } = findPrivate(kept, found.folders);
  // Unless one of its own source files holds the code already.
  const implementations = macros.filter(
    ({ macro }) =>
      !sources.some((path) =>
        new RegExp(`^[ \\t]*#[ \\t]*define[ \\t]+${macro}\\b`, "m").test(
          kept.find((file) => file.path === path)?.content ?? "",
        ),
      ),
  );

  const files = all.filter(
    ({ path }) =>
      kept.some((file) => file.path === path) ||
      examples.includes(path) ||
      !code.test(path),
  );
  const size = files.reduce((sum, file) => sum + file.content.length, 0);
  if (files.length > maxFiles || size > maxBytes)
    throw Error(
      t(
        "This library is too large. Clover Notebook takes up to {maxFiles} files and {maxSize} MiB of code. It has {files} files and {size} MiB.",
        {
          maxFiles,
          maxSize: maxBytes / 1024 / 1024,
          files: files.length,
          size: Math.ceil(size / 1024 / 1024),
        },
      ),
    );
  return {
    library: {
      key: name.replace(/[^\w-]+/g, "-") + "-" + uid().slice(0, 8),
      name,
      version: manifest.version,
      description: manifest.description ?? describe(all),
      license: manifest.license ?? findLicense(all),
      documentation:
        manifest.documentation ??
        (origin ? "https://github.com/" + origin.path : undefined),
      keywords: manifest.keywords ?? [],
      headers,
      language:
        mainHeader &&
        languageOfLibrary(mainHeader, kept, found.folders, sources),
      cStandard: manifest.cStandard,
      cppStandard: manifest.cppStandard ?? neededCpp(kept),
      includeFolders: found.folders,
      privateFolders,
      sources,
      implementations,
      defines: manifest.defines ?? [],
      examples,
      files,
      origin,
    },
    missing,
  };
}

// Projects tell their build tool where headers are. Here the includes themselves
// say it: the folder that has the file is the one they mean.
function findPrivate(files: Source[], publicFolders: string[]) {
  const paths = new Set(files.map((file) => file.path));
  const folders = new Set<string>();
  const missing = new Set<string>();
  for (const { path, content } of files)
    for (const { name, quoted, conditional } of includesOf(content)) {
      const has = (folder: string) =>
        paths.has(resolvePath(join(folder, name)));
      if (
        (quoted && has(dirname(path))) ||
        publicFolders.some(has) ||
        [...folders].some(has) ||
        cHeaders.has(name)
      )
        continue;
      const match = [...paths]
        .filter((other) => other === name || other.endsWith("/" + name))
        .sort((a, b) => a.length - b.length)[0];
      if (match) folders.add(match.slice(0, -name.length).replace(/\/$/, ""));
      else if (quoted && !conditional && !bundled.has(name)) missing.add(name);
    }
  return { privateFolders: [...folders], missing: [...missing] };
}
