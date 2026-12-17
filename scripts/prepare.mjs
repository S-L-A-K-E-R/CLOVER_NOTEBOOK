import {
  readFileSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
  copyFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
const src = "node_modules/@live-codes/clang-wasm/assets/";
const dest = "public/toolchain/";
mkdirSync(dest + "bin", { recursive: true });
const info = {};
for (const name of [
  "runtime-manifest.v1.json",
  ...readdirSync(src + "bin").map((f) => "bin/" + f),
]) {
  copyFileSync(src + name, dest + name + (name.endsWith(".gz") ? ".bin" : ""));
  const bytes = readFileSync(src + name);
  info[name] = {
    bytes: bytes.length,
    hash: createHash("sha256").update(bytes).digest("hex"),
  };
}
writeFileSync(dest + "assets.json", JSON.stringify(info));
mkdirSync("public/third-party", { recursive: true });
const records = [];
const packages = JSON.parse(readFileSync("package-lock.json")).packages;
for (const [path, pkg] of Object.entries(packages)) {
  if (!path || pkg.dev || !pkg.version) continue;
  const name = path.split("node_modules/").pop();
  records.push("## " + name + " " + pkg.version + " (" + pkg.license + ")");
  for (const file of readdirSync(path).filter((f) =>
    /^(LICENSE|LICENCE|THIRD-PARTY-NOTICES|NOTICE|OFL|COPYING)\b/i.test(f),
  )) {
    records.push(readFileSync(path + "/" + file, "utf8"));
  }
}
for (const file of ["cJSON.h", "raymath.h"])
  records.push(
    file,
    readFileSync("src/vendor/" + file, "utf8").split("*/")[0] + "*/",
  );
writeFileSync("public/third-party/notices.txt", records.join("\n\n"));
