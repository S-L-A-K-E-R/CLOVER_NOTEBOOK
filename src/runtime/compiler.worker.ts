import {
  BrowserClangRuntime,
  parseRuntimeManifest,
} from "@wasm-idle/llvm-core/clang";
import sdl from "../headers/SDL.h?raw";
import stats from "../headers/stats.h?raw";
import stb from "../../libraries/stb/stb_ds.h?raw";
import cjson from "../../libraries/cjson/cJSON.c?raw";
import jsonHeader from "../../libraries/cjson/cJSON.h?raw";
import raymath from "../../libraries/raymath/raymath.h?raw";
import raylib from "../headers/raylib.h?raw";
import plot from "../headers/plot.h?raw";
import picture from "../headers/picture.h?raw";
import sound from "../headers/sound.h?raw";
import { availableStandard, c23Preview, isC23 } from "../model.ts";
import { basename } from "../paths.ts";
import { diagnostics, MAX_STEPS } from "../notebook.ts";
import {
  neededLibraries,
  unpackLibrary,
  type LibraryManifest,
  type NativeLibrary,
} from "./nativeLibraries.ts";
import type { LibraryBuild } from "../userLibraries/use.ts";
import { supportParentPaths } from "./parentPaths.ts";
import {
  compileUserLibraries,
  mountUserLibraries,
  readableLog,
} from "./userLibraries.ts";
import {
  err,
  type Build,
  type CompletionQuery,
  type Compiled,
  type TrialBuild,
} from "./protocol.ts";
import { t } from "../i18n/translate.ts";

// Link before libc.a so all narrow printf functions use the same formatter,
// including calls from other translation units and exported Wasm programs.
const formatter = "bin/vfprintf.o.bin";
class CloverRuntime extends BrowserClangRuntime {
  c23 = false;
  // Compiled libraries for the next link, by their path in the file system
  libraryObjects: string[] = [];

  // Reuse the host's workspace snapshot, target and include paths. The
  // public artifact API only exposes object builds. For a completion query
  // change the cc1 action and stop the pipeline before it tries to link.
  override async run(
    module: WebAssembly.Module,
    out: boolean,
    ...args: string[]
  ) {
    if (
      args[0] === "clang" &&
      args.some((arg) => arg.startsWith("-code-completion-at="))
    ) {
      await super.run(
        module,
        out,
        ...args.map((arg) => (arg === "-emit-obj" ? "-fsyntax-only" : arg)),
      );
      throw completionDone;
    }
    return super.run(module, out, ...args);
  }

  override link(
    ...[objects, ...options]: Parameters<BrowserClangRuntime["link"]>
  ) {
    const inputs = typeof objects === "string" ? [objects] : [...objects];
    inputs.push(...this.libraryObjects);
    if (c23Preview && this.c23) inputs.push(formatter);
    return super.link(inputs, ...options);
  }
}

const completionDone = new Error("Syntax-only completion finished");
const report = (m: Compiled) => self.postMessage(m);
let compiler: CloverRuntime | undefined,
  logs = "";
const headers: Record<string, string> = {
  "SDL3/SDL.h": sdl,
  "stats.h": stats,
  "stb_ds.h": stb,
  "cJSON.h": jsonHeader,
  "raymath.h": raymath,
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
      if (logs.length < 150000) logs += chunk;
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
  if (c23Preview) {
    const object = bytes.get(base + formatter);
    if (!object)
      throw Error(
        t("Missing C23 formatter. Reload CLOVER to refresh the compiler."),
      );
    runtime.memfs.addDirectory("bin");
    runtime.memfs.addFile(formatter, object);
  }
  await runtime.getModule(runtime.assetUrls.lld);
  return runtime;
}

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
const bundledHeaders = ({ libraries = [] }: Build) => {
  const own = new Set(libraries.flatMap((library) => library.headers));
  return Object.entries(headers)
    .filter(([path]) => !own.has(path))
    .map(([path, content]) => ({ path, content }));
};

// Single-thread Clang cannot accept concurrent jobs. Only keep the newest
// queued editor query and always give a Run request priority.
let pending: CompletionQuery | undefined;
let queue = Promise.resolve();
self.onmessage = ({
  data: job,
}: MessageEvent<Build | CompletionQuery | TrialBuild>) => {
  pending?.completion.reply.postMessage("");
  pending?.completion.reply.close();
  pending = "completion" in job ? job : undefined;
  queue = queue.then(async () => {
    if ("completion" in job) {
      if (pending !== job) return;
      pending = undefined;
      const { reply, line, column } = job.completion;
      logs = "";
      try {
        compiler ??= await load(job.base);
        const included = await librariesFor(job);
        const libraryArgs = mountUserLibraries(compiler, job.libraries);
        logs = "";
        await compiler.compileArtifact(job.code, {
          language: "C",
          fileName: job.fileName,
          workspaceFiles: [
            ...bundledHeaders(job),
            ...included.flatMap((library) => library.headers),
            ...job.files,
          ],
          compileArgs: [
            "-fgnuc-version=4.2.1",
            "-std=" + job.settings.standard,
            "-I.",
            ...libraryArgs,
            "-DRAYMATH_STATIC_INLINE",
            "-w",
            "-fbracket-depth",
            String(MAX_STEPS + 256),
            `-code-completion-at=${job.fileName}:${line}:${column}`,
          ],
        });
      } catch (error) {
        // A partially typed expression can still yield useful results.
        if (error !== completionDone && !logs.includes("COMPLETION:"))
          logs = "";
      } finally {
        reply.postMessage(logs);
        reply.close();
        logs = "";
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

async function build(job: Build, send = report) {
  try {
    if (!availableStandard(job.settings.standard)) {
      send({
        type: "failed",
        message: t(
          "This C standard is unavailable. Choose a supported version in Compiler settings.",
        ),
      });
      return;
    }
    compiler ??= await load(job.base);
    const included = await librariesFor(job);
    logs = "";
    send({ type: "compiling" });
    const { settings: s, code, files, fileName, libraries: added = [] } = job;
    compiler.c23 = c23Preview && isC23(s.standard);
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
      workspaceFiles.push({ path: "clover_cjson.c", content: cjson });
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
        content: '#define STB_DS_IMPLEMENTATION\n#include "stb_ds.h"\n',
      });
    const libraryArgs = mountUserLibraries(compiler, added);
    try {
      compiler.libraryObjects.push(
        ...(await compileUserLibraries(
          compiler,
          added,
          workspaceFiles.filter((f) => !f.path.endsWith(".c")),
        )),
      );
    } catch (error) {
      const { text, problems } = diagnostics(readableLog(logs, added));
      send({ type: "compiled", problems, text: text || err(error) });
      return;
    }
    workspaceFiles.push(...files);
    // Keep an interactive printf prompt visible even when it lacks a newline.
    const init = `#include <stdio.h>
__attribute__((constructor)) static void __clover_stdio(void) {
    setvbuf(stdout, NULL, _IONBF, 0);
    setvbuf(stderr, NULL, _IONBF, 0);
}`;
    workspaceFiles.push({ path: "__clover_stdio.c", content: init });
    let failure = "";
    const result = await compiler
      .compileArtifact(code, {
        language: "C",
        fileName,
        workspaceFiles,
        maxWasmMemoryBytes: 128 * 1024 * 1024,
        compileArgs: [
          "-fgnuc-version=4.2.1",
          "-std=" + s.standard,
          "-O" + s.optimization,
          "-I.",
          ...libraryArgs,
          ...(job.notebook ? ["-fbracket-depth", String(MAX_STEPS + 256)] : []),
          "-DRAYMATH_STATIC_INLINE",
          ...(s.warnings ? ["-Wall", "-Wextra"] : []),
        ],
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
