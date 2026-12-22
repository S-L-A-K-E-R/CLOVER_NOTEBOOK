import {
  BrowserClangRuntime,
  parseRuntimeManifest,
} from "@wasm-idle/llvm-core/clang";
import sdl from "../headers/SDL.h?raw";
import stats from "../headers/stats.h?raw";
import stb from "../vendor/stb_ds.h?raw";
import cjson from "../vendor/cJSON.c?raw";
import jsonHeader from "../vendor/cJSON.h?raw";
import raymath from "../vendor/raymath.h?raw";
import raylib from "../headers/raylib.h?raw";
import plot from "../headers/plot.h?raw";
import { availableStandard, c23Preview, isC23 } from "../model.ts";
import { basename } from "../paths.ts";
import { diagnostics, MAX_STEPS } from "../notebook.ts";
import { supportParentPaths } from "./parentPaths.ts";
import {
  err,
  type Build,
  type CompletionQuery,
  type Compiled,
} from "./protocol.ts";

// Link before libc.a so all narrow printf functions use the same formatter,
// including calls from other translation units and exported Wasm programs.
const formatter = "bin/vfprintf.o.bin";
class CloverRuntime extends BrowserClangRuntime {
  c23 = false;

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
    if (!c23Preview || !this.c23) return super.link(objects, ...options);
    const inputs = typeof objects === "string" ? [objects] : objects;
    return super.link([...inputs, formatter], ...options);
  }
}

const completionDone = new Error("Syntax-only completion finished");
const send = (m: Compiled) => self.postMessage(m);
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
};

// A cached 404 can outlive a Pages deployment. Retry once with a fresh URL.
async function fetchAsset(url: string) {
  let response = await fetch(url);
  if (response.status === 404) {
    response = await fetch(url + "?retry=" + Date.now(), { cache: "no-store" });
  }
  if (!response.ok || !response.body)
    throw Error(
      `Could not fetch ${new URL(url).pathname} (${response.status}). Check the site address and reopen CLOVER online.`,
    );
  return response;
}

// Cache only verified compressed assets. Private browsing may disable CacheStorage.
async function load(base: string) {
  const manifestResponse = await fetchAsset(base + "assets.json");
  const metadata = (await manifestResponse.json()) as Record<
    string,
    { bytes: number; hash: string }
  >;
  const total = Object.values(metadata).reduce((sum, f) => sum + f.bytes, 0);
  let received = 0,
    previous = -1;
  function progress(n: number) {
    received += n;
    const percent = Math.min(100, Math.floor((100 * received) / total));
    if (percent !== previous) send({ type: "loading", percent });
    previous = percent;
  }
  const cache = await globalThis.caches
    ?.open("clover-llvm-22-v1")
    .catch(() => undefined);
  // A Pages rename changes the URL, but verified binaries on this origin
  // can still be used. Never fetch from a former deployment.
  const keys = await cache?.keys().catch(() => undefined);
  const bytes = new Map<string, Uint8Array<ArrayBuffer>>();
  await Promise.all(
    Object.entries(metadata).map(async ([name, info]) => {
      const file = name + (name.endsWith(".gz") ? ".bin" : "");
      const url = base + file;
      const alternatives = (keys ?? []).filter(
        ({ url: key }) =>
          key !== url &&
          new URL(key).origin === self.location.origin &&
          key.endsWith("/toolchain/" + file),
      );
      let data: Uint8Array<ArrayBuffer> | undefined;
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
          data = candidate;
          progress(data.length);
          break;
        }
      }
      if (!data) {
        const response = await fetchAsset(url);
        data = new Uint8Array(info.bytes);
        const reader = response.body!.getReader();
        let offset = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          data.set(value, offset);
          offset += value.byteLength;
          progress(value.byteLength);
        }
        if (offset !== info.bytes || !(await valid(data)))
          throw Error(`Incomplete compiler asset: ${name}. Retry when online.`);
        await cache?.put(url, new Response(data)).catch(() => undefined);
      }
      bytes.set(base + name, data);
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
      if (!asset) throw Error("Unknown compiler resource: " + url);
      return new Response(asset);
    },
  });
  await runtime.ready;
  supportParentPaths(runtime.memfs);
  if (c23Preview) {
    const object = bytes.get(base + formatter);
    if (!object)
      throw Error(
        "Missing C23 formatter. Reload CLOVER to refresh the compiler.",
      );
    runtime.memfs.addDirectory("bin");
    runtime.memfs.addFile(formatter, object);
  }
  await runtime.getModule(runtime.assetUrls.lld);
  return runtime;
}

// Single-thread Clang cannot accept concurrent jobs. Only keep the newest
// queued editor query and always give a Run request priority.
let pending: CompletionQuery | undefined;
let queue = Promise.resolve();
self.onmessage = ({ data: job }: MessageEvent<Build | CompletionQuery>) => {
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
        logs = "";
        await compiler.compileArtifact(job.code, {
          language: "C",
          fileName: job.fileName,
          workspaceFiles: [
            ...Object.entries(headers).map(([path, content]) => ({
              path,
              content,
            })),
            ...job.files,
          ],
          compileArgs: [
            "-fgnuc-version=4.2.1",
            "-std=" + job.settings.standard,
            "-I.",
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
    } else await build(job);
  });
};

async function build(job: Build) {
  try {
    if (!availableStandard(job.settings.standard)) {
      send({
        type: "failed",
        message:
          "This C standard is unavailable. Choose a supported version in Compiler settings.",
      });
      return;
    }
    compiler ??= await load(job.base);
    logs = "";
    send({ type: "compiling" });
    const { settings: s, code, files, fileName } = job;
    compiler.c23 = c23Preview && isC23(s.standard);
    const usesJSON = [code, ...files.map((f) => f.content)].some((t) =>
      /#\s*include\s*[<"]cJSON\.h[>"]/.test(t),
    );
    const workspaceFiles = Object.entries(headers).map(([path, content]) => ({
      path,
      content,
    }));
    if (
      usesJSON &&
      ![fileName, ...files.map((f) => f.path)].some((path) =>
        ["cJSON.h", "cJSON.c"].includes(basename(path)),
      )
    )
      workspaceFiles.push({ path: "clover_cjson.c", content: cjson });
    const sources = [code, ...files.map((f) => f.content)];
    if (
      sources.some((t) => /^\s*#\s*include\s*[<"]stb_ds\.h[>"]/m.test(t)) &&
      !sources.some((t) =>
        /^\s*#\s*define\s+STB_DS_IMPLEMENTATION\b/m.test(t),
      ) &&
      ![fileName, ...files.map((f) => f.path)].some((path) =>
        ["stb_ds.h", "clover_stb.c"].includes(basename(path)),
      )
    )
      workspaceFiles.push({
        path: "clover_stb.c",
        content: '#define STB_DS_IMPLEMENTATION\n#include "stb_ds.h"\n',
      });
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
          ...(job.notebook ? ["-fbracket-depth", String(MAX_STEPS + 256)] : []),
          "-DRAYMATH_STATIC_INLINE",
          ...(s.warnings ? ["-Wall", "-Wextra"] : []),
        ],
      })
      .catch((e) => {
        failure = err(e);
        return null;
      });
    const { text, problems } = diagnostics(logs);
    const bytes = result ? new Uint8Array(result.bytes) : undefined;
    send({ type: "compiled", problems, text: text || failure, bytes });
  } catch (e) {
    compiler = undefined;
    send({ type: "failed", message: err(e) });
  }
}
