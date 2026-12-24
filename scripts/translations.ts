// Finds every text of the interface and compares them with the translations.
//
//   npm run translations        what is missing, unused or wrong
//   npm run translations -- --fix   also sorts the catalogs, adds missing texts
//                                   as "" to fill in and removes unused ones
//
// tests/translations.test.ts makes the same checks.
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseSync } from "vite";
import { translatedLanguages, type Language } from "../src/i18n/languages.ts";
import type { Catalog } from "../src/i18n/translate.ts";

type Node = { type: string; start: number; end: number; [key: string]: any };
/** A text in the code. `one` is its singular, if it depends on a number. */
export type Text = { english: string; one?: string; at: string };

const finders = new Set(["t", "msg", "rich"]);

export function* nodes(node: Node): Generator<Node> {
  yield node;
  for (const key in node) {
    const value = node[key];
    for (const child of Array.isArray(value) ? value : [value])
      if (child && typeof child.type === "string") yield* nodes(child);
  }
}

export function parse(file: string, code = readFileSync(file, "utf8")) {
  const result = parseSync(file, code);
  if (result.errors.length) throw Error(`${file}: ${result.errors[0].message}`);
  const lines = code.split("\n");
  const at = ({ start }: Node) => {
    let line = 0,
      left = start;
    while (left > lines[line].length) left -= lines[line++].length + 1;
    return `${file}:${line + 1}`;
  };
  return { program: result.program as unknown as Node, at, code };
}

/** A text written in the code, also when it is joined with + over lines. */
function literal(node?: Node): string | undefined {
  if (!node) return;
  if (node.type === "Literal" && typeof node.value === "string")
    return node.value;
  if (node.type === "TemplateLiteral" && !node.expressions.length)
    return node.quasis[0].value.cooked;
  if (node.type === "BinaryExpression" && node.operator === "+") {
    const left = literal(node.left),
      right = literal(node.right);
    if (left !== undefined && right !== undefined) return left + right;
  }
}

/** Every text that goes through t(), msg(), rich() or plural(). */
export function textsIn(file: string, code?: string): Text[] {
  const { program, at } = parse(file, code);
  const found: Text[] = [];
  for (const node of nodes(program)) {
    if (node.type !== "CallExpression" || node.callee.type !== "Identifier")
      continue;
    const { name } = node.callee;
    const add = (argument: Node, one?: string) => {
      const english = literal(argument);
      if (english !== undefined) found.push({ english, one, at: at(node) });
      else if (argument.type === "ConditionalExpression") {
        add(argument.consequent);
        add(argument.alternate);
      }
    };
    if (finders.has(name) && node.arguments[0]) add(node.arguments[0]);
    else if (name === "plural" && node.arguments.length >= 3)
      add(node.arguments[2], literal(node.arguments[1]));
  }
  return found;
}

export const sources = () =>
  globSync("src/**/*.{ts,tsx}")
    .filter((file) => !file.endsWith(".generated.json"))
    .map((file) => file.replaceAll("\\", "/"))
    .sort();

const catalogFile = (language: Language) =>
  `src/i18n/catalogs/${language}.json`;
export const readCatalog = (language: Language): Catalog =>
  JSON.parse(readFileSync(catalogFile(language), "utf8"));

// French, Italian, Portuguese and Spanish have a form of their own for millions.
// Clover never counts that far, and "other" stands in for it.
const forMillions = new Set<Language>(["fr", "it", "pt", "es"]);
export const pluralKinds = (language: Language) =>
  new Intl.PluralRules(language)
    .resolvedOptions()
    .pluralCategories.filter(
      (kind) => kind !== "many" || !forMillions.has(language),
    );

// The {names} and <tags> of a text, which every translation must keep.
const marks = (text: string) =>
  [...new Set(text.match(/\{\w+\}|<\/?\w+>/g) ?? [])].sort().join(" ");

/** What is wrong with one language, in words. */
export function problems(
  language: Language,
  texts: Text[],
  catalog = readCatalog(language),
) {
  const found: string[] = [];
  const known = new Set(texts.map(({ english }) => english));
  for (const english of Object.keys(catalog))
    if (!known.has(english)) found.push(`unused: ${english}`);
  const checked = new Set<string>();
  for (const { english, one, at } of texts) {
    if (checked.has(english)) continue;
    checked.add(english);
    const translation = catalog[english];
    if (one === undefined) {
      if (typeof translation !== "string" || !translation)
        found.push(`missing: ${english} (${at})`);
      else if (marks(translation) !== marks(english))
        found.push(`different {names} or <tags>: ${english} (${at})`);
      continue;
    }
    for (const kind of pluralKinds(language)) {
      const form = typeof translation === "object" && translation[kind];
      if (!form) found.push(`missing for "${kind}": ${english} (${at})`);
      // "One file" and "two files" can be words without a number.
      else if (
        marks(form.replace("{count}", "")) !==
        marks(english.replace("{count}", ""))
      )
        found.push(`different {names} or <tags>: ${english} (${at})`);
    }
  }
  return found;
}

function fix(language: Language, texts: Text[]) {
  const catalog = readCatalog(language);
  const next: Catalog = {};
  const order = new Intl.Collator("en").compare;
  for (const { english, one } of texts.toSorted((a, b) =>
    order(a.english, b.english),
  ))
    next[english] =
      catalog[english] ||
      (one === undefined
        ? ""
        : Object.fromEntries(pluralKinds(language).map((kind) => [kind, ""])));
  writeFileSync(catalogFile(language), JSON.stringify(next, null, 2) + "\n");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const texts = sources().flatMap((file) => textsIn(file));
  for (const language of translatedLanguages) {
    if (process.argv.includes("--fix")) fix(language, texts);
    const found = problems(language, texts);
    console.log(`${language}: ${found.length} to do`);
    for (const problem of found) console.log("  " + problem);
    if (found.length) process.exitCode = 1;
  }
}
