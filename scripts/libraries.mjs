// Downloads the C libraries into libraries/ before a build. The third-party
// ones and those written for Clover Notebook each have a repository. To add or
// update one, follow the README there, then change the commit and the checksum
// here.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

// listHash is the SHA-256 of libraries.json, which lists the checksum of every
// other file.
const repositories = [
  {
    name: "web-ide-libraries",
    commit: "3eda801b459f836e73247b061f3fff239b67f4633cd6bf55f33826d0ece5868b",
    listHash:
      "a2eb23f0775c2728586672893513e6a5c17535c2e9d72627b21b82246ca6ece5",
    folder: "",
  },
  // plot.h and the others that people can also use outside Clover Notebook.
  // Never change them here: programs must find the same files everywhere.
  {
    name: "clover-libraries",
    commit: "0e9c6e4f6f36930243b96af550fd26c343642691017317113ba347da7c7872fe",
    listHash:
      "e6c9531a62aafbfa9cd3b4bcaf71026efab23e2c6a0b68eafe6f5135f4f2bc80",
    folder: "clover/",
  },
];
export const libraryFile = (path) => "libraries/" + path;

const matches = (bytes, hash) =>
  createHash("sha256").update(bytes).digest("hex") === hash;

async function fetchFile(address, hash) {
  const response = await fetch(address, {
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw Error(`HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!matches(bytes, hash)) throw Error("Its checksum is wrong.");
  return bytes;
}

// Returns the file. Only a missing, old or changed one is downloaded.
async function prepareFile({ name, commit, folder }, path, hash) {
  const target = libraryFile(folder + path);
  const address = `https://raw.githubusercontent.com/clover-notebook/${name}/${commit}/${path}`;
  try {
    const existing = readFileSync(target);
    if (matches(existing, hash)) return existing;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  let bytes;
  try {
    // A second try covers a short network problem.
    bytes = await fetchFile(address, hash).catch(() =>
      fetchFile(address, hash),
    );
  } catch (cause) {
    throw Error(
      `Could not download ${address}. Check your connection and try again. ${cause.message}`,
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
  await Promise.all(
    repositories.map(async (repository) => {
      const list = JSON.parse(
        await prepareFile(repository, "libraries.json", repository.listHash),
      );
      await Promise.all(
        Object.entries(list).flatMap(([folder, { files }]) =>
          Object.entries(files).map(([file, hash]) =>
            prepareFile(repository, `${folder}/${file}`, hash),
          ),
        ),
      );
    }),
  );
}
