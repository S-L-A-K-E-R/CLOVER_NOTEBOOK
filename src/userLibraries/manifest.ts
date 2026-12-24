import { manifestName } from "./library.ts";
import { t } from "../i18n/translate.ts";

// What clover-library.json can say. Every field is optional: Clover works out
// the rest from the files.
export type Manifest = {
  name?: string;
  version?: string;
  description?: string;
  license?: string;
  documentation?: string;
  keywords?: string[];
  include?: string[];
  headers?: string[];
  sources?: string[];
  examples?: string[];
  defines?: string[];
  cStandard?: string;
  cppStandard?: string;
};

const cStandard = /^(c|gnu)(89|90|99|11|17)$/;
const cppStandard = /^(c|gnu)\+\+(98|03|11|14|17|20|23|26)$/;

const texts = ["name", "version", "description", "license"] as const;
const lists = [
  "keywords",
  "include",
  "headers",
  "sources",
  "examples",
] as const;

const wrong = (field: string, expected: string) =>
  Error(
    t('{manifestName}: "{field}" must be {expected}.', {
      manifestName,
      field,
      expected,
    }),
  );

// "NAME" or "NAME=value", from a list or an object with a value for each name.
function readDefines(value: unknown): string[] {
  const list = Array.isArray(value)
    ? value
    : value && typeof value === "object"
      ? Object.entries(value).map(([name, setting]) =>
          setting === true || setting === "" ? name : `${name}=${setting}`,
        )
      : undefined;
  if (
    !list?.every(
      (item) =>
        typeof item === "string" &&
        item.length <= 200 &&
        /^[A-Za-z_]\w*(=[^\n\r\0]*)?$/.test(item),
    )
  )
    throw wrong(
      "defines",
      t("an object such as {example}", { example: '{ "MAX_ITEMS": 64 }' }),
    );
  return list;
}

export function readManifest(text: string): Manifest {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error(t("{manifestName} is not valid JSON.", { manifestName }));
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw Error(
      t("{manifestName} must hold an object in {braces}.", {
        manifestName,
        braces: "{ }",
      }),
    );
  const manifest: Manifest = {};
  for (const field of texts) {
    const value = data[field];
    if (value === undefined) continue;
    if (typeof value !== "string" || value.length > 300)
      throw wrong(field, t("a short text"));
    manifest[field] = value.trim() || undefined;
  }
  for (const field of lists) {
    const value = data[field];
    if (value === undefined) continue;
    if (
      !Array.isArray(value) ||
      value.length > 500 ||
      !value.every((item) => typeof item === "string" && item.length <= 300)
    )
      throw wrong(field, t("a list of texts"));
    manifest[field] = value;
  }
  if (data.documentation !== undefined) {
    if (
      typeof data.documentation !== "string" ||
      !URL.canParse(data.documentation) ||
      new URL(data.documentation).protocol !== "https:"
    )
      throw wrong("documentation", t("a link that starts with https://"));
    manifest.documentation = data.documentation;
  }
  if (data.standard !== undefined) {
    const { standard } = data;
    if (typeof standard === "string" && cStandard.test(standard))
      manifest.cStandard = standard;
    else if (typeof standard === "string" && cppStandard.test(standard))
      manifest.cppStandard = standard;
    else throw wrong("standard", t("a standard such as c11 or c++20"));
  }
  if (data.defines !== undefined) manifest.defines = readDefines(data.defines);
  return manifest;
}

// "src/*.c" for the files of one folder, "src/**/*.c" for all below it.
export function matches(pattern: string, path: string) {
  const expression = pattern
    .replace(/^\.\//, "")
    .replace(/[.+^${}()|[\]\\?]/g, "\\$&")
    .replace(/\*\*\/|\*\*|\*/g, (stars) =>
      stars === "**/" ? "(?:.*/)?" : stars === "**" ? ".*" : "[^/]*",
    );
  return new RegExp(`^${expression}$`).test(path);
}
