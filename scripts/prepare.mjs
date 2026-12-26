import "./parameters.mjs";
import {
  readFileSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { modernNotice, prepareModern } from "./modern-sysroot.mjs";
import { prepareChecks } from "./checks-object.mjs";
import { libraryFile } from "./libraries.mjs";
import { nativeLibraries, prepareLibraries } from "./native-libraries.mjs";

const src = "node_modules/@live-codes/clang-wasm/assets/";
const root = "public/";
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

writeFileSync(dest + "assets.json", JSON.stringify(info));
writeFileSync(
  dest + "libraries.json",
  JSON.stringify(await prepareLibraries(dest)),
);
writeFileSync(dest + "modern.json", JSON.stringify(await prepareModern(dest)));
writeFileSync(dest + "checks.json", JSON.stringify(await prepareChecks(dest)));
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
records.push("C and C++ library for C++ and C23", modernNotice());
writeFileSync(root + "third-party/notices.txt", records.join("\n\n"));
