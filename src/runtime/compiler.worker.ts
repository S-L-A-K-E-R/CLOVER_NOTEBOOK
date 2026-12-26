import {
  BrowserClangRuntime,
  parseRuntimeManifest,
} from "@wasm-idle/llvm-core/clang";
import sdl from "../headers/SDL.h?raw";
import stats from "../../libraries/clover/stats/stats.h?raw";
import stb from "../../libraries/stb/stb_ds.h?raw";
import cjson from "../../libraries/cjson/cJSON.c?raw";
import jsonHeader from "../../libraries/cjson/cJSON.h?raw";
import raymath from "../../libraries/raymath/raymath.h?raw";
import raylib from "../headers/raylib.h?raw";
import plot from "../../libraries/clover/plot/plot.h?raw";
import picture from "../../libraries/clover/picture/picture.h?raw";
import sound from "../../libraries/clover/sound/sound.h?raw";
import { isC23, type Settings } from "../model.ts";
import { isCppSource, isSource } from "../language.ts";
import { warningFlags } from "../strictness.ts";
import { ownHeaderFlags } from "./projectHeaders.ts";
import { basename } from "../paths.ts";
import { diagnostics, MAX_STEPS, type Problem } from "../notebook.ts";
import {
  neededLibraries,
  unpackLibrary,
  type LibraryManifest,
  type NativeLibrary,
} from "./nativeLibraries.ts";
import {
  modernToolArguments,
  mountModern,
  type ModernManifest,
} from "./modernToolchain.ts";
import {
  checkedCompile,
  checkedLink,
  checkedMemory,
  checksObject,
} from "./checkedBuild.ts";
import {
  debugCompile,
  debuggerObject,
  debugLink,
} from "./debugger/debugBuild.ts";
import type { LibraryBuild } from "../userLibraries/use.ts";
import { supportParentPaths } from "./parentPaths.ts";
import {
  headersFile,
  headersOf,
  headersSource,
  questionArguments,
  type HeaderSet,
  type Question,
} from "./precompiled.ts";
import type { Language } from "../language.ts";
import {
  compileUserLibraries,
  inCloverNotebook,
  mountUserLibraries,
  readableLog,
} from "./userLibraries.ts";
import {
  err,
  type Build,
  type CompletionQuery,
  type CheckQuery,
  type LookQuery,
  type Compiled,
  type TrialBuild,
} from "./protocol.ts";
import { t } from "../i18n/translate.ts";

type ArtifactOptions = NonNullable<
  Parameters<BrowserClangRuntime["compileArtifact"]>[1]
>;
class CloverRuntime extends BrowserClangRuntime {
  // Whether a file of the program is C++, which then sets how all are built.
  private cpp = false;
  // Whether the program uses the newer C library, which C++ and C23 need.
  private modern = false;
  private standards = { C: "", CPP: "" };
  // C++ takes long to compile, so keep the result for each file of a program.
  // It holds until something changes that every file could see.
  private compiledUnits = new Map<
    string,
    { code: string; object: Uint8Array; log: string }
  >();
  // How the program is changed for its run.
  private way: RunWay | undefined;
  private shared = "";
  private compiledFor = "";

  prepare(
    { standard, cppStandard }: Settings,
    cpp: boolean,
    shared?: string,
    way?: RunWay,
  ) {
    this.way = way;
    this.cpp = cpp;
    this.modern = needsModern(standard, cpp);
    this.standards = { C: "-std=" + standard, CPP: "-std=" + cppStandard };
    // Without it nothing is kept, as for the queries of the editor.
    this.shared = shared
      ? JSON.stringify([this.standards, way?.object]) + shared
      : "";
    this.cacheTranslationUnits = false;
  }

  // The package can't build C and C++ in one program with a standard each.
  override async compile(options: {
    input: string;
    code: string;
    obj: string;
    language: string;
    compileArgs: string[];
  }) {
    const { compileArgs, language, input, code } = options;
    const own = compileArgs.some((arg) => arg.startsWith("-std="));
    // What comes with Clover has no mistakes that the user could correct.
    const added = ourUnit.test(input) ? [] : (this.way?.compile ?? []);
    const complete = {
      ...options,
      compileArgs: own
        ? compileArgs
        : [
            this.standards[language === "C" ? "C" : "CPP"],
            ...compileArgs,
            ...added,
          ],
    };
    if (own || language === "C" || !this.shared) return super.compile(complete);
    if (this.compiledFor !== this.shared) this.compiledUnits.clear();
    this.compiledFor = this.shared;
    const known = this.compiledUnits.get(input);
    if (known?.code === code) {
      this.memfs.addFile(options.obj, known.object);
      logs += known.log;
      return null;
    }
    const start = logs.length;
    const result = await super.compile(complete);
    // The date in a program is the one of its build.
    if (!/__(DATE|TIME|TIMESTAMP)__/.test(code))
      this.compiledUnits.set(input, {
        code,
        object: this.memfs.getFileContents(options.obj).slice(),
        log: logs.slice(start),
      });
    return result;
  }
  // Compiled libraries for the next link, by their path in the file system
  libraryObjects: string[] = [];

  // Reuse the host's workspace snapshot, target and include paths. The
  // public artifact API only exposes object builds. For a question of the editor
  // change the cc1 action and stop the pipeline before it tries to link.
  question?: Question;
  // Which headers are ready for the next question, or can't be prepared
  private prepared = new Map<
    HeaderSet,
    { key: string; source: Uint8Array; ready: boolean }
  >();
  override async run(
    module: WebAssembly.Module,
    out: boolean,
    ...args: string[]
  ) {
    if (args[0] === "clang" && this.question) {
      const { set } = this.question;
      if (set)
        this.memfs.addFile(headersSource(set), this.prepared.get(set)!.source);
      const question = questionArguments(args, this.question);
      try {
        await super.run(module, out, ...question);
      } catch (error) {
        // It also answers about a program with mistakes.
        if (this.question.output || !/ exited with code 1\b/.test(err(error)))
          throw error;
      }
      throw questionDone;
    }
    return super.run(module, out, ...args);
  }

  hasHeaders(set: HeaderSet, key: string) {
    const known = this.prepared.get(set);
    return !!known?.ready && known.key === key;
  }
  // Needs the same options as the question that comes after it.
  async prepareHeaders(
    set: HeaderSet,
    key: string,
    code: string,
    options: ArtifactOptions,
  ) {
    if (!code || this.prepared.get(set)?.key === key) return;
    const entry = { key, source: new TextEncoder().encode(code), ready: false };
    this.prepared.set(set, entry);
    const known = logs;
    this.question = { action: "-emit-pch", output: headersFile(set) };
    try {
      await this.compileArtifact(code, {
        ...options,
        fileName: headersSource(set),
      });
    } catch (error) {
      if (error !== questionDone) throw error;
      // Clang writes the file only if there was no mistake.
      this.memfs.getFileContents(headersFile(set));
      entry.ready = true;
    } finally {
      this.question = undefined;
      logs = known;
    }
  }

  override runWithOptions(
    ...[module, out, args, ...rest]: Parameters<
      BrowserClangRuntime["runWithOptions"]
    >
  ) {
    return super.runWithOptions(
      module,
      out,
      [
        ...(this.modern ? modernToolArguments(args, this.cpp) : args),
        ...(args[0] === "wasm-ld" ? (this.way?.link ?? []) : []),
      ],
      ...rest,
    );
  }

  override link(
    ...[objects, ...options]: Parameters<BrowserClangRuntime["link"]>
  ) {
    const inputs = typeof objects === "string" ? [objects] : [...objects];
    inputs.push(...this.libraryObjects);
    if (this.way) inputs.push(this.way.object);
    return super.link(inputs, ...options);
  }
}

// Options of Clang and the linker, and an object that goes with them.
type RunWay = {
  description: string;
  object: string;
  compile: string[];
  link: string[];
};
// Finds mistakes with memory and arithmetic.
const withChecks: RunWay = {
  description: "checks.json",
  object: checksObject,
  compile: checkedCompile,
  link: checkedLink,
};
const inDebugger: RunWay = {
  description: "debugger.json",
  object: debuggerObject,
  compile: debugCompile,
  link: debugLink,
};

// Source files that Clover adds to a program.
const ourUnit = /^(__)?clover_\w+\.c$/;

// Clang offers thousands of names after "std::", and what it understood of a
// program is far longer than the program.
const logLimit = 150_000,
  questionLimit = 40_000_000;
let limit = logLimit;
const questionDone = new Error("Clang answered without building");
const report = (m: Compiled) => self.postMessage(m);
let compiler: CloverRuntime | undefined,
  logs = "";
// In version 5.5, "v /= 2" multiplies by 2 in C++.
const fixedRaymath = raymath.replace(
  /(operator \/= \(Vector\d& lhs, const float& rhs\)\s*\{\s*lhs = Vector\dScale\(lhs, )(?=rhs\))/g,
  (start) => start + "1.0f/",
);
const headers: Record<string, string> = {
  "SDL3/SDL.h": sdl,
  "stats.h": stats,
  "stb_ds.h": stb,
  "cJSON.h": jsonHeader,
  "raymath.h": fixedRaymath,
  "raylib.h": raylib,
  "plot.h": plot,
  "picture.h": picture,
  "sound.h": sound,
};

// A cached 404 can outlive a Pages deployment. Retry once with a fresh URL.
async function fetchAsset(url: string) {
  let response = await fetch(url);
  if (response.status === 404) {
    response = await fetch(url + "?retry=" + Date.now(), { cache: "no-store" });
  }
  if (!response.ok || !response.body)
    throw Error(
      t(
        "Could not fetch {pathname} ({status}). Check the site address and reopen CLOVER online.",
        { pathname: new URL(url).pathname, status: response.status },
      ),
    );
  return response;
}

type AssetInfo = { bytes: number; hash: string };

// Cache only verified compressed assets. Private browsing may disable CacheStorage.
const openCache = async () =>
  globalThis.caches?.open("clover-llvm-22-v1").catch(() => undefined);

async function loadAsset(
  base: string,
  file: string,
  info: AssetInfo,
  progress: (bytes: number) => void = () => {},
) {
  const cache = await openCache();
  // A Pages rename changes the URL, but verified binaries on this origin
  // can still be used. Never fetch from a former deployment.
  const keys = await cache?.keys().catch(() => undefined);
  const url = base + file;
  const alternatives = (keys ?? []).filter(
    ({ url: key }) =>
      key !== url &&
      new URL(key).origin === self.location.origin &&
      key.endsWith("/toolchain/" + file),
  );
  const valid = async (buf: Uint8Array<ArrayBuffer>) => {
    if (buf.length !== info.bytes) return false;
    const hash = await crypto.subtle.digest("SHA-256", buf);
    return (
      Array.from(new Uint8Array(hash), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("") === info.hash
    );
  };
  for (const key of [url, ...alternatives]) {
    const cached = await cache?.match(key).catch(() => undefined);
    if (!cached) continue;
    const candidate = new Uint8Array(await cached.arrayBuffer());
    if (await valid(candidate)) {
      progress(candidate.length);
      return candidate;
    }
  }
  const response = await fetchAsset(url);
  const data = new Uint8Array(info.bytes);
  const reader = response.body!.getReader();
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    // A longer file than announced fails the check below.
    if (offset + value.byteLength <= data.length) data.set(value, offset);
    offset += value.byteLength;
    progress(value.byteLength);
  }
  if (offset !== info.bytes || !(await valid(data)))
    throw Error(
      t("Incomplete compiler asset: {file}. Retry when online.", { file }),
    );
  await cache?.put(url, new Response(data)).catch(() => undefined);
  return data;
}

async function load(base: string) {
  const metadata = (await (
    await fetchAsset(base + "assets.json")
  ).json()) as Record<string, AssetInfo>;
  const total = Object.values(metadata).reduce((sum, f) => sum + f.bytes, 0);
  let received = 0,
    previous = -1;
  function progress(n: number) {
    received += n;
    const percent = Math.min(100, Math.floor((100 * received) / total));
    if (percent !== previous) report({ type: "loading", percent });
    previous = percent;
  }
  const bytes = new Map<string, Uint8Array<ArrayBuffer>>();
  await Promise.all(
    Object.entries(metadata).map(async ([name, info]) => {
      const file = name + (name.endsWith(".gz") ? ".bin" : "");
      bytes.set(base + name, await loadAsset(base, file, info, progress));
    }),
  );
  // The host checks instanceof SharedArrayBuffer even in single-thread mode.
  if (typeof SharedArrayBuffer === "undefined")
    Object.defineProperty(globalThis, "SharedArrayBuffer", { value: class {} });
  const manifest = parseRuntimeManifest(
    JSON.parse(
      new TextDecoder().decode(bytes.get(base + "runtime-manifest.v1.json")),
    ),
  );
  const runtime = new CloverRuntime({
    runtimeBaseUrl: base,
    manifest,
    log: true,
    stdout: (chunk) => {
      if (logs.length < limit) logs += chunk;
    },
    fetchImpl: async (input) => {
      const url = input instanceof Request ? input.url : input.toString();
      const asset = bytes.get(url);
      if (!asset) throw Error(t("Unknown compiler resource: {url}", { url }));
      return new Response(asset);
    },
  });
  await runtime.ready;
  supportParentPaths(runtime.memfs);
  await runtime.getModule(runtime.assetUrls.lld);
  return runtime;
}

const needsModern = (standard: Settings["standard"], cpp: boolean) =>
  cpp || isC23(standard);

// Downloads the newer C library with the first program in C23, and the C++
// library as well with the first in C++.
const modernParts = new Map<keyof ModernManifest, Promise<void>>();
let modernManifest: Promise<ModernManifest> | undefined;
let modernCompiler: CloverRuntime | undefined;
async function loadModern(base: string, runtime: CloverRuntime, cpp: boolean) {
  if (modernCompiler !== runtime) modernParts.clear();
  modernCompiler = runtime;
  modernManifest ??= fetchAsset(base + "modern.json").then((r) => r.json());
  // A failed download can work on the next Run.
  modernManifest.catch(() => (modernManifest = undefined));
  const manifest = await modernManifest;
  const needed = (cpp ? ["c", "cpp"] : ["c"]) as (keyof ModernManifest)[];
  const missing = needed.filter((name) => !modernParts.has(name));
  const total = missing.reduce((sum, name) => sum + manifest[name].bytes, 0);
  let received = 0;
  for (const name of missing) {
    const info = manifest[name];
    const ready = loadAsset(base, info.file, info, (bytes) => {
      received += bytes;
      report({
        type: "loading",
        percent: Math.min(100, Math.floor((100 * received) / total)),
      });
    }).then((archive) => mountModern(runtime.memfs, archive));
    modernParts.set(name, ready);
    ready.catch(() => modernParts.delete(name));
  }
  await Promise.all(needed.map((name) => modernParts.get(name)));
}

// Downloads the object with the first program that wants it.
const waysReady = new WeakMap<CloverRuntime, Map<RunWay, Promise<void>>>();
function loadWay(base: string, runtime: CloverRuntime, way: RunWay) {
  const ways = waysReady.get(runtime) ?? new Map<RunWay, Promise<void>>();
  waysReady.set(runtime, ways);
  let ready = ways.get(way);
  if (!ready) {
    ready = fetchAsset(base + way.description)
      .then((response) => response.json())
      .then((info) => loadAsset(base, info.file, info))
      .then((object) => runtime.memfs.addFile(way.object, object));
    ways.set(way, ready);
    ready.catch(() => ways.delete(way));
  }
  return ready;
}

const languageOption = (path: string) => (isCppSource(path) ? "CPP" : "C");
const usesCpp = ({ fileName, files, libraries = [] }: Build) =>
  [
    fileName,
    ...files.map((file) => file.path),
    ...libraries.flatMap(({ units }) => units.map((unit) => unit.path)),
  ].some(isCppSource);

// What the user's libraries need from the ones that come with Clover.
const outsideIncludes = (added: LibraryBuild[]) =>
  added.flatMap(({ outside }) =>
    outside.map((header) => `#include "${header}"`),
  );

// Download a library the first time a program includes it.
let manifest: Promise<LibraryManifest> | undefined;
const libraries = new Map<string, Promise<NativeLibrary>>();
async function librariesFor({
  base,
  code,
  files,
  fileName,
  libraries: added = [],
}: Build) {
  manifest ??= fetchAsset(base + "libraries.json").then((r) => r.json());
  manifest.catch(() => (manifest = undefined));
  const known = await manifest;
  const needed = neededLibraries(
    known,
    [code, ...files.map((f) => f.content), ...outsideIncludes(added)],
    [fileName, ...files.map((f) => f.path), ...added.flatMap((l) => l.headers)],
  );
  return Promise.all(
    needed.map((id) => {
      const ready =
        libraries.get(id) ??
        loadAsset(base, known[id].file, known[id]).then(
          (zip) => unpackLibrary(id, zip),
          () => {
            throw Error(
              t(
                "Could not download the library for {header}. Check your connection and run again. After the first time, it also works offline.",
                { header: known[id].headers[0] },
              ),
            );
          },
        );
      libraries.set(id, ready);
      // A failed download can work on the next Run.
      ready.catch(() => libraries.delete(id));
      return ready;
    }),
  );
}

// Clover's own copy of a header steps aside for one that the user added.
// Nobody here can edit these headers, so they give no warnings.
const quiet = "#pragma clang system_header\n#line 1\n";
// The same for a source file.
const quietSource =
  '#pragma clang diagnostic ignored "-Weverything"\n#line 1\n';
const bundledHeaders = ({ libraries = [] }: Build) => {
  const own = new Set(libraries.flatMap((library) => library.headers));
  return Object.entries(headers)
    .filter(([path]) => !own.has(path))
    .map(([path, content]) => ({ path, content: quiet + content }));
};

// Single-thread Clang cannot accept concurrent jobs. Only keep the newest
// queued editor query of each kind and always give a Run request priority.
const pending = new Map<string, { reply: MessagePort }>();
let queue = Promise.resolve();
self.onmessage = ({
  data: job,
}: MessageEvent<
  Build | CompletionQuery | LookQuery | CheckQuery | TrialBuild
>) => {
  const query =
    "completion" in job
      ? { kind: job.completion.kind, asked: job.completion }
      : "check" in job
        ? { kind: "check", asked: job.check }
        : undefined;
  for (const [kind, { reply }] of pending) {
    if (query && query.kind !== kind) continue;
    reply.postMessage("");
    reply.close();
    pending.delete(kind);
  }
  if (query) pending.set(query.kind, query.asked);
  queue = queue.then(async () => {
    if ("completion" in job) {
      const { kind, reply, line, column, language } = job.completion;
      if (pending.get(kind) !== job.completion) return;
      pending.delete(kind);
      const place = `-code-completion-at=${job.fileName}:${line}:${column}`;
      let later: (() => Promise<void> | undefined) | undefined;
      try {
        const asked = await ask(job, language, "-fsyntax-only", [place]);
        later = asked.later;
        // A partially typed expression can still yield useful results.
        reply.postMessage(
          asked.answered || /^(COMPLETION|OVERLOAD):/m.test(asked.text)
            ? asked.text
            : "",
        );
      } catch {
        reply.postMessage("");
      } finally {
        reply.close();
      }
      // The next question about this program is then answered at once.
      await later?.();
    } else if ("check" in job) {
      const { reply, language, header } = job.check;
      if (pending.get("check") !== job.check) return;
      pending.delete("check");
      let later: (() => Promise<void> | undefined) | undefined;
      let problems: Problem[] | undefined;
      try {
        const asked = await ask(
          job,
          language,
          "-fsyntax-only",
          [
            ...warningFlags(job.settings.strictness, job.notebook),
            ...(header ? headerAlone : []),
            ...ownHeaderFlags(job.files),
          ],
          { warn: true },
        );
        later = asked.later;
        if (asked.answered)
          problems = diagnostics(
            readableLog(asked.text, job.libraries ?? []),
          ).problems;
      } catch {
        // Without the compiler nothing is known. A build says why.
      }
      reply.postMessage(problems);
      reply.close();
      await later?.();
    } else if ("look" in job) {
      const { reply, language, only } = job.look;
      try {
        const { text, answered } = await ask(
          job,
          language,
          only === "mistakes" ? "-fsyntax-only" : "-ast-dump",
          ["-ferror-limit", "0", "-fno-spell-checking"],
          { names: true },
        );
        if (!answered || text.length >= questionLimit)
          throw Error(t("Clang could not read this program."));
        reply.postMessage({ text });
      } catch (error) {
        reply.postMessage({ error: err(error) });
      } finally {
        reply.close();
      }
    } else if ("trial" in job) {
      const { reply } = job.trial;
      await build(job, (message) => {
        if (message.type !== "compiling") reply.postMessage(message);
      });
      reply.close();
    } else await build(job);
  });
};

const projectFlags = ({ include = [], defines = [] }: Build) => [
  ...include.map((folder) => "-I" + (folder || ".")),
  ...defines.map((define) => "-D" + define),
];

const headerAlone = [
  "-Wno-pragma-once-outside-header",
  "-Wno-unused-function",
  "-Wno-unused-const-variable",
];

// Has Clang look at a program without building it.
async function ask(
  job: Build,
  language: Language,
  action: string,
  extra: string[],
  {
    // For names, it does not matter how a program configures a library. Without
    // this, headers are only prepared for the next question.
    names = false,
    warn = false,
  } = {},
) {
  compiler ??= await load(job.base);
  const runtime = compiler;
  const cpp = language === "c++";
  if (needsModern(job.settings.standard, cpp))
    await loadModern(job.base, runtime, cpp);
  runtime.prepare(job.settings, cpp);
  const included = await librariesFor(job);
  const compileArgs = [
    "-fgnuc-version=4.2.1",
    inCloverNotebook,
    ...projectFlags(job),
    "-I.",
    ...mountUserLibraries(runtime, job.libraries),
    "-DRAYMATH_STATIC_INLINE",
    "-fbracket-depth",
    String(MAX_STEPS + 256),
  ];
  const libraryFiles = [
    ...bundledHeaders(job),
    ...included.flatMap((library) => library.headers),
  ];
  const options = {
    language: cpp ? ("CPP" as const) : ("C" as const),
    fileName: job.fileName,
    cVersion: job.settings.standard,
    cppVersion: job.settings.cppStandard,
    workspaceFiles: [...libraryFiles, ...job.files],
    compileArgs,
  };
  const own = new Set(job.files.map((file) => basename(file.path)));
  const libraryNames = [
    ...libraryFiles.map((file) => file.path),
    ...(job.libraries ?? []).flatMap((library) => library.headers),
  ].filter((path) => !own.has(basename(path)));
  const sources = [job.code, ...job.files.map((file) => file.content)];
  const version = cpp ? job.settings.cppStandard : job.settings.standard;
  const standard = headersOf(sources);
  const keyOf = (headers: string) =>
    JSON.stringify([language, version, compileArgs, headers]);
  const prepare = (set: HeaderSet, headers: string) =>
    runtime
      .prepareHeaders(set, keyOf(headers), headers, {
        ...options,
        compileArgs: [...compileArgs, "-w"],
        workspaceFiles: libraryFiles,
      })
      .catch(() => {});

  async function answer(set: HeaderSet, headers: string) {
    logs = "";
    limit = questionLimit;
    runtime.question = {
      action,
      set: runtime.hasHeaders(set, keyOf(headers)) ? set : undefined,
    };
    let answered = false;
    try {
      await runtime.compileArtifact(job.code, {
        ...options,
        compileArgs: [...compileArgs, ...(warn ? [] : ["-w"]), ...extra],
      });
    } catch (error) {
      answered = error === questionDone;
    } finally {
      runtime.question = undefined;
      limit = logLimit;
    }
    const text = logs;
    logs = "";
    return { text, answered };
  }

  if (!names) {
    const answered = await answer("standard", standard);
    const later = () => (cpp ? prepare("standard", standard) : undefined);
    return { ...answered, later };
  }
  const all = headersOf(sources, libraryNames);
  if (all !== standard) {
    await prepare("libraries", all);
    if (runtime.hasHeaders("libraries", keyOf(all))) {
      const found = await answer("libraries", all);
      // Some libraries only work with the settings that the program makes.
      if (action !== "-ast-dump" || !/^.*: (fatal )?error: /m.test(found.text))
        return { ...found, later: undefined };
    }
  }
  await prepare("standard", standard);
  return { ...(await answer("standard", standard)), later: undefined };
}

async function build(job: Build, send = report) {
  try {
    compiler ??= await load(job.base);
    const cpp = usesCpp(job);
    const modern = needsModern(job.settings.standard, cpp);
    if (modern) await loadModern(job.base, compiler, cpp);
    const way = job.debug ? inDebugger : job.checked ? withChecks : undefined;
    if (way) await loadWay(job.base, compiler, way);
    const included = await librariesFor(job);
    logs = "";
    send({ type: "compiling" });
    const { settings: s, code, files, fileName, libraries: added = [] } = job;
    const sources = [
      code,
      ...files.map((f) => f.content),
      ...outsideIncludes(added),
    ];
    // The copies that the user brings, in the workspace or a library
    const own = new Set(
      [
        fileName,
        ...files.map((f) => f.path),
        ...added.flatMap((library) => library.headers),
      ].map(basename),
    );
    const usesJSON = sources.some((t) =>
      /#\s*include\s*[<"]cJSON\.h[>"]/.test(t),
    );
    const workspaceFiles = bundledHeaders(job);
    workspaceFiles.push(...included.flatMap((library) => library.headers));
    compiler.libraryObjects = [];
    for (const { name, bytes } of included.flatMap((l) => l.objects)) {
      compiler.memfs.addFile(name, bytes);
      compiler.libraryObjects.push(name);
    }
    if (usesJSON && !own.has("cJSON.h") && !own.has("cJSON.c"))
      workspaceFiles.push({
        path: "clover_cjson.c",
        content: quietSource + cjson,
      });
    if (
      sources.some((t) => /^\s*#\s*include\s*[<"]stb_ds\.h[>"]/m.test(t)) &&
      ![
        ...sources,
        ...added.flatMap((library) => library.files.map((f) => f.content)),
      ].some((t) => /^\s*#\s*define\s+STB_DS_IMPLEMENTATION\b/m.test(t)) &&
      !own.has("stb_ds.h") &&
      !own.has("clover_stb.c")
    )
      workspaceFiles.push({
        path: "clover_stb.c",
        content:
          quietSource + '#define STB_DS_IMPLEMENTATION\n#include "stb_ds.h"\n',
      });
    const libraryArgs = mountUserLibraries(compiler, added);
    const options = [
      "-fgnuc-version=4.2.1",
      inCloverNotebook,
      "-O" + s.optimization,
      ...projectFlags(job),
      "-I.",
      ...libraryArgs,
      ...(job.notebook ? ["-fbracket-depth", String(MAX_STEPS + 256)] : []),
      "-DRAYMATH_STATIC_INLINE",
      ...warningFlags(s.strictness, job.notebook),
      ...ownHeaderFlags(files),
    ];
    compiler.prepare(
      s,
      cpp,
      JSON.stringify([
        options,
        [...workspaceFiles, ...files].filter(({ path }) => !isSource(path)),
      ]),
      way,
    );
    try {
      compiler.libraryObjects.push(
        ...(await compileUserLibraries(
          compiler,
          added,
          workspaceFiles.filter((f) => !isSource(f.path)),
          modern,
        )),
      );
    } catch (error) {
      const { text, problems } = diagnostics(readableLog(logs, added));
      send({ type: "compiled", problems, text: text || err(error) });
      return;
    }
    workspaceFiles.push(...files);
    // Keep an interactive printf prompt visible even when it lacks a newline.
    // For C++, scripts/cpp-support.cpp does it.
    const init = `#include <stdio.h>
__attribute__((constructor)) static void __clover_stdio(void) {
    setvbuf(stdout, NULL, _IONBF, 0);
    setvbuf(stderr, NULL, _IONBF, 0);
}`;
    if (!cpp) workspaceFiles.push({ path: "__clover_stdio.c", content: init });
    let failure = "";
    const result = await compiler
      .compileArtifact(code, {
        language: languageOption(fileName),
        fileName,
        // The compiler package only reads these to notice a change.
        cVersion: s.standard,
        cppVersion: s.cppStandard,
        workspaceFiles,
        maxWasmMemoryBytes:
          way === withChecks ? checkedMemory : 128 * 1024 * 1024,
        compileArgs: options,
      })
      .catch((e) => {
        failure = err(e);
        return null;
      });
    const { text, problems } = diagnostics(readableLog(logs, added));
    const bytes = result ? new Uint8Array(result.bytes) : undefined;
    send({ type: "compiled", problems, text: text || failure, bytes });
  } catch (e) {
    compiler = undefined;
    send({ type: "failed", message: err(e) });
  }
}
