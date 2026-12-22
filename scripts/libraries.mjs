// Downloads the third-party C libraries into libraries/ before a build. They
// are kept in their own repository. To add or update one, follow the README
// there, then change the commit and the checksum here.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const commit =
  "4bf55f3d1d0d6de638d346057f960e5b275d336b3ba54c62f65b8ed98d6fdd27";
// SHA-256 of libraries.json, which lists the checksum of every other file.
const listHash =
  "da8131ff20c2064067afc0a8515d4c575dbf679f96aaadec85f8cfbd4647de2e";
const address = `https://raw.githubusercontent.com/clover-notebook/web-ide-libraries/${commit}/`;
export const libraryFile = (path) => "libraries/" + path;

const matches = (bytes, hash) =>
  createHash("sha256").update(bytes).digest("hex") === hash;

async function fetchFile(path, hash) {
  const response = await fetch(address + path, {
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw Error(`HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!matches(bytes, hash)) throw Error("Its checksum is wrong.");
  return bytes;
}

// Returns the file. Only a missing, old or changed one is downloaded.
async function prepareFile(path, hash) {
  const target = libraryFile(path);
  try {
    const existing = readFileSync(target);
    if (matches(existing, hash)) return existing;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  let bytes;
  try {
    // A second try covers a short network problem.
    bytes = await fetchFile(path, hash).catch(() => fetchFile(path, hash));
  } catch (cause) {
    throw Error(
      `Could not download ${address + path}. Check your connection and try again. ${cause.message}`,
      { cause },
    );
  }
  mkdirSync(dirname(target), { recursive: true });
  // Two builds can run at once, so never leave half a file.
  const temporary = `${target}.${process.pid}`;
  writeFileSync(temporary, bytes);
  renameSync(temporary, target);
  return bytes;
}

export async function prepareSources() {
  const list = JSON.parse(await prepareFile("libraries.json", listHash));
  await Promise.all(
    Object.entries(list).flatMap(([folder, { files }]) =>
      Object.entries(files).map(([file, hash]) =>
        prepareFile(`${folder}/${file}`, hash),
      ),
    ),
  );
}
