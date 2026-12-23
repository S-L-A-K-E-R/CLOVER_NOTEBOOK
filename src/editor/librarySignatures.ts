import entries from "../../libraries/signatures/headers.json";
import type { Signature } from "./signatures.ts";

// Parameters of libraries that Clover cannot compile itself, such as MPFR or
// OpenSSL. web-ide-libraries has a list for each. It is downloaded when a file
// includes one of its headers.
type Functions = ReadonlyMap<string, Signature>;
type Entry = { headers: string[]; uses: string[] };
const entryOf = new Map(Object.entries<Entry>(entries));
const lists = import.meta.glob<Record<string, Signature>>(
  ["../../libraries/signatures/*.json", "!**/headers.json"],
  { import: "default" },
);
const loaded = new Map<string, Functions | "loading">();

const matches = (header: string, listed: string) =>
  listed.endsWith("/") ? header.startsWith(listed) : header === listed;

// The functions that a header offers and that are here already. The rest is
// downloaded, and arrived() is called for each list.
export function libraryFunctions(
  header: string,
  arrived: () => void,
): Functions[] {
  const found: Functions[] = [];
  for (const [id, entry] of entryOf) {
    if (!entry.headers.some((listed) => matches(header, listed))) continue;
    for (const name of [...entry.uses, id]) {
      const list = loaded.get(name);
      if (!list) void load(name).then(arrived, () => {});
      else if (list !== "loading") found.push(list);
    }
  }
  return found;
}

async function load(id: string) {
  loaded.set(id, "loading");
  try {
    const list = await lists[`../../libraries/signatures/${id}.json`]();
    loaded.set(id, new Map(Object.entries(list)));
  } catch (error) {
    // Offline, for example. The editor only misses help, and the next change
    // of a file tries again.
    loaded.delete(id);
    throw error;
  }
}
