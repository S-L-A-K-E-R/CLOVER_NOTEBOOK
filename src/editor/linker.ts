import { cppLanguage } from "@codemirror/lang-cpp";
import type { Doc } from "../model.ts";
import type { Problem } from "../notebook.ts";
import { declaratorId, declaredName } from "./signatures.ts";
import { t } from "../i18n/translate.ts";

type Source = Pick<Doc, "name" | "id">;
export type LinkReport = {
  raw: string;
  built: Source[];
  entries: string[];
  suggested: string[];
  // Run found these files by itself and the build succeeded.
  automatic?: boolean;
};
// A file that defines a symbol the program needs.
export type NeededFile = { id: string; symbol: string };

// Only consider external definitions. A prototype, call, comment or another
// translation unit's private static function cannot satisfy the linker.
function definitions(doc: Doc) {
  const names = new Set<string>();
  if (doc.source.length > 512 * 1024) return names;
  const tree = cppLanguage.parser.parse(doc.source);
  for (const node of tree.topNode.getChildren("FunctionDefinition")) {
    if (node.getChild("static") || !node.getChild("CompoundStatement"))
      continue;
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (!child.name.endsWith("Declarator")) continue;
      const id = declaratorId(child);
      if (id) names.add(doc.source.slice(id.from, id.to));
      break;
    }
  }
  // Global variables. "extern int count;" only says that one exists elsewhere.
  for (const node of tree.topNode.getChildren("Declaration")) {
    if (["static", "extern", "typedef"].some((word) => node.getChild(word)))
      continue;
    for (let child = node.firstChild; child; child = child.nextSibling) {
      const { name } = child;
      if (name === "FunctionDeclarator") continue;
      if (name !== "Identifier" && !name.endsWith("Declarator")) continue;
      const id = declaredName(child);
      if (id) names.add(doc.source.slice(id.from, id.to));
    }
  }
  return names;
}

function cause(message: string) {
  const match =
    /^wasm-ld: error: (?:.*?: )?(undefined|duplicate) symbol: ([a-zA-Z_]\w*)\s*$/.exec(
      message,
    );
  if (!match) return;
  const symbol = [
    "__original_main",
    "__main_void",
    "__main_argc_argv",
  ].includes(match[2])
    ? "main"
    : match[2];
  return { symbol, duplicate: match[1] === "duplicate" };
}

export function explainLinks(
  problems: Problem[],
  raw: string,
  built: Doc[],
  files: Doc[],
) {
  const causes = problems.map((p) => cause(p.message));
  if (!causes.some(Boolean)) return { problems, report: undefined, needed: [] };
  const sources = files.filter((f) => f.name.endsWith(".c"));
  const names = new Set(causes.flatMap((c) => (c ? [c.symbol] : [])));
  names.add("main");
  const matches = new Map<string, Doc[]>();
  for (const doc of sources) {
    if (![...names].some((name) => doc.source.includes(name))) continue;
    for (const name of definitions(doc)) {
      if (names.has(name))
        matches.set(name, [...(matches.get(name) ?? []), doc]);
    }
  }
  const ids = new Set(built.map((f) => f.id));
  const suggested = new Set<string>();
  const entries = (matches.get("main") ?? []).map((f) => f.id);
  const needed: NeededFile[] = [];
  const seen = new Set<string>();
  const result: Problem[] = [];
  problems.forEach((problem, i) => {
    const info = causes[i];
    if (!info) {
      result.push(problem);
      return;
    }
    const { symbol, duplicate } = info;
    const key = info.duplicate + ":" + symbol;
    if (seen.has(key)) return;
    seen.add(key);
    const relevant = (matches.get(symbol) ?? []).filter(
      (f) => ids.has(f.id) === duplicate,
    );
    const list = relevant.map((f) => f.name).join(", ");
    const entry = duplicate && symbol === "main";
    const message = entry
      ? t("Multiple main functions in this build.")
      : duplicate
        ? t("Multiple definitions of {symbol}.", { symbol })
        : t("No definition of {symbol} was linked.", { symbol });
    const hint = entry
      ? list
        ? t("Choose one entry point from {files}.", { files: list })
        : t("Choose one entry point.")
      : duplicate
        ? list
          ? t("Keep a single external definition in {files}.", { files: list })
          : t("Keep a single external definition.")
        : list
          ? t(
              "Possible definition in {files}. Include the matching source file.",
              { files: list },
            )
          : t(
              "Check spelling and include the .c file that defines this symbol. A declaration alone is insufficient.",
            );
    if (!duplicate && relevant.length === 1) suggested.add(relevant[0].id);
    // Another program's file cannot help: it has a main of its own.
    const helpers = relevant.filter((f) => !entries.includes(f.id));
    if (!duplicate && symbol !== "main" && helpers.length === 1)
      needed.push({ id: helpers[0].id, symbol });
    result.push({ ...problem, message, hint });
  });
  const report: LinkReport = {
    raw,
    built: built.map(({ id, name }) => ({ id, name })),
    entries,
    suggested: [...suggested],
  };
  // More files only help when missing definitions are all that is wrong.
  const incomplete = problems.every(
    ({ severity, message }, i) =>
      severity !== "error" ||
      causes[i]?.duplicate === false ||
      message.includes("too many errors"),
  );
  return { problems: result, report, needed: incomplete ? needed : [] };
}

// Shows which files a successful build linked, to choose them by hand.
export function automaticLinks(built: Doc[], files: Doc[]): LinkReport {
  return {
    raw: "",
    built: built.map(({ id, name }) => ({ id, name })),
    entries: files
      .filter((f) => f.source.includes("main") && definitions(f).has("main"))
      .map((f) => f.id),
    suggested: [],
    automatic: true,
  };
}
