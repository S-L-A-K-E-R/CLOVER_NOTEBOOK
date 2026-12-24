import "./parameters.mjs";
import {
  copyFileSync,
  rmSync,
  readFileSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { cppNotice, prepareCpp } from "./cpp-sysroot.mjs";
import { libraryFile } from "./libraries.mjs";
import { nativeLibraries, prepareLibraries } from "./native-libraries.mjs";

const src = "node_modules/@live-codes/clang-wasm/assets/";
const preview = process.argv.includes("--c23");
const root = preview ? "preview-public/" : "public/";
if (preview) {
  mkdirSync(root, { recursive: true });
  for (const file of readdirSync("public", { withFileTypes: true }))
    if (file.isFile()) copyFileSync("public/" + file.name, root + file.name);
}
const dest = root + "toolchain/";
mkdirSync(dest + "bin", { recursive: true });
const info = {};
function asset(name, bytes) {
  writeFileSync(dest + name + (name.endsWith(".gz") ? ".bin" : ""), bytes);
  info[name] = {
    bytes: bytes.length,
    hash: createHash("sha256").update(bytes).digest("hex"),
  };
}
for (const name of [
  "runtime-manifest.v1.json",
  ...readdirSync(src + "bin").map((f) => "bin/" + f),
]) {
  asset(name, readFileSync(src + name));
}

if (preview) {
  const { createToolchain } = await import("@live-codes/clang-wasm/toolchain");
  // Build once with the packaged Clang. vfprintf uses this sysroot's private FILE ABI.
  if (
    info["bin/sysroot.tar.gz"].hash !==
    "195e8083bace1baf86014f134a210db354cd77825988eaac7d262161cf496c4f"
  )
    throw Error(
      "Check src/vendor/wasi-libc against the new WASI sysroot before updating its hash.",
    );
  const vendor = "src/vendor/wasi-libc/";
  const toolchain = await createToolchain();
  try {
    const { runtime } = toolchain;
    const { error, raw } = await toolchain.captureCompilerOutput(() =>
      runtime.compile({
        language: "C",
        input: "vfprintf.c",
        obj: "vfprintf.o",
        code: readFileSync(vendor + "vfprintf.c", "utf8"),
        workspaceFiles: ["stdio_impl.h", "printscan.h"].map((path) => ({
          path,
          content: readFileSync(vendor + path, "utf8"),
        })),
        compileArgs: ["-fgnuc-version=4.2.1", "-std=c23", "-Os"],
      }),
    );
    if (error) throw Error(raw, { cause: error });
    const bytes = runtime.memfs.getFileContents("vfprintf.o");
    if (!bytes.length) throw Error("Empty vfprintf object");
    asset("bin/vfprintf.o.bin", bytes);
  } finally {
    toolchain.dispose();
  }
} else {
  // Remove the generated object left by builds before the C23 preview split.
  rmSync(dest + "bin/vfprintf.o.bin", { force: true });
}
writeFileSync(dest + "assets.json", JSON.stringify(info));
writeFileSync(
  dest + "libraries.json",
  JSON.stringify(await prepareLibraries(dest)),
);
writeFileSync(dest + "cpp.json", JSON.stringify(await prepareCpp(dest)));
mkdirSync(root + "third-party", { recursive: true });
const records = [];
const packages = JSON.parse(readFileSync("package-lock.json")).packages;
for (const [path, pkg] of Object.entries(packages)) {
  // Optional packages serve other platforms or Node.js, never the website, and
  // npm installs only some of them.
  if (!path || pkg.dev || pkg.optional || !pkg.version) continue;
  const name = path.split("node_modules/").pop();
  records.push("## " + name + " " + pkg.version + " (" + pkg.license + ")");
  for (const file of readdirSync(path).filter((f) =>
    /^(LICENSE|LICENCE|THIRD[-_]PARTY[-_]NOTICES|NOTICE|OFL|COPYING)\b/i.test(
      f,
    ),
  )) {
    records.push(readFileSync(path + "/" + file, "utf8"));
  }
}
for (const [file, path] of [
  ["cJSON.h", "cjson/cJSON.h"],
  ["raymath.h", "raymath/raymath.h"],
])
  records.push(
    file,
    readFileSync(libraryFile(path), "utf8").split("*/")[0] + "*/",
  );
// Data copied into src/markdown/.
const mit = (owner) =>
  `The MIT License (MIT)

Copyright (c) ${owner}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;
records.push("gemoji names (MIT)", mit("2019 GitHub, Inc."));
records.push("Octicons (MIT)", mit("GitHub Inc."));
const stb = readFileSync(libraryFile("stb/stb_ds.h"), "utf8");
records.push("stb_ds.h 0.98", stb.slice(stb.lastIndexOf("ALTERNATIVE A")));
for (const { headers, notice } of nativeLibraries)
  records.push(Object.keys(headers()).join(", "), notice());
for (const file of readdirSync("src/vendor/palettes"))
  records.push(
    file.replace(".txt", "") + " color palette",
    readFileSync("src/vendor/palettes/" + file, "utf8"),
  );
records.push("C++ library", cppNotice());
if (preview)
  records.push(
    "WASI libc vfprintf (wasi-sdk-33), modified for C23 binary output",
    readFileSync("src/vendor/wasi-libc/COPYRIGHT", "utf8"),
  );
writeFileSync(root + "third-party/notices.txt", records.join("\n\n"));
