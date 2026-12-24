import { cppLanguage } from "@codemirror/lang-cpp";
import type { SyntaxNode } from "@lezer/common";
import type { Doc } from "../model.ts";
import type { Problem } from "../notebook.ts";
import { parameterCount, plainName, readableName } from "../cppNames.ts";
import { isCppSource, isSource } from "../language.ts";
import { parseC } from "./cSyntax.ts";
import { functionsIn } from "./functions.ts";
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
function definitions(doc: Doc): Definition[] {
  if (doc.source.length > 512 * 1024) return [];
  return isCppSource(doc.name)
    ? cppDefinitions(doc)
    : [...cDefinitions(doc)].map((name) => ({ name, c: true }));
}

type Definition = {
  // As it is written there, so the namespace can be missing.
  name: string;
  parameters?: number;
  // Whether C can call it.
  c: boolean;
};

function cppDefinitions({ source }: Doc) {
  const found: Definition[] = [];
  const tree = cppLanguage.parser.parse(source);
  const inC = (node: SyntaxNode) => {
    for (let outer = node.parent; outer; outer = outer.parent)
      if (outer.name === "LinkageSpecification") return true;
    return node.parent?.name === "LinkageSpecification";
  };
  for (const { name, definition, declarator, body, hidden } of functionsIn(
    tree,
    source,
  ))
    if (body && !hidden)
      found.push({
        name,
        parameters: declarator
          .getChild("ParameterList")
          ?.getChildren("ParameterDeclaration")
          .filter((p) => source.slice(p.from, p.to) !== "void").length,
        c: inC(definition) || name === "main",
      });
  // Variables, also those of a class and in a namespace. A constant is only
  // visible in its own file.
  const visit = (parent: SyntaxNode, path: string[], c: boolean) => {
    for (let node = parent.firstChild; node; node = node.nextSibling) {
      if (node.name === "NamespaceDefinition") {
        const names = node.getChildren("Identifier");
        const inner = node.getChild("CompoundStatement");
        if (inner && names.length)
          visit(
            inner,
            [...path, ...names.map((id) => source.slice(id.from, id.to))],
            c,
          );
      } else if (node.name === "LinkageSpecification")
        visit(node.getChild("CompoundStatement") ?? node, path, true);
      else if (node.name === "Declaration") {
        const { from } = node;
        const shared = !["static", "extern", "typedef"].some((word) =>
          node!.getChild(word),
        );
        for (let child = node.firstChild; child; child = child.nextSibling) {
          if (!shared || child.name === "FunctionDeclarator") continue;
          const target =
            child.name === "InitDeclarator" ? child.firstChild : child;
          const id =
            target?.name === "ScopedIdentifier"
              ? target
              : target &&
                  /^(Identifier|\w+Declarator)$/.test(target.name) &&
                  target.name !== "FunctionDeclarator"
                ? declaredName(target)
                : null;
          if (!id) continue;
          const name = source.slice(id.from, id.to);
          if (
            /\bconst(expr)?\b/.test(source.slice(from, id.from)) &&
            !name.includes("::")
          )
            continue;
          found.push({ name: [...path, name].join("::"), c });
        }
      }
    }
  };
  visit(tree.topNode, [], false);
  return found;
}

function cDefinitions(doc: Doc) {
  const names = new Set<string>();
  const tree = parseC(doc.source);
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

type Cause = {
  symbol: string;
  // Without parameters, which is how a file spells it.
  name: string;
  parameters?: number;
  duplicate: boolean;
  // What the compiler makes for a class with virtual functions.
  ofClass: boolean;
};

function cause(message: string): Cause | undefined {
  const match =
    /^wasm-ld: error: (?:[^:]*: )?(undefined|duplicate) symbol: (.+?)\s*$/.exec(
      message,
    );
  if (!match) return;
  const [, kind, found] = match;
  const duplicate = kind === "duplicate";
  if (/^(main|__original_main|__main_void|__main_argc_argv)$/.test(found))
    return { symbol: "main", name: "main", duplicate, ofClass: false };
  const ofClass = /^(vtable|typeinfo|typeinfo name|VTT) for /.test(found);
  return {
    symbol: ofClass
      ? readableName(found.replace(/^.* for /, ""))
      : readableName(found),
    name: plainName(found),
    parameters: parameterCount(found),
    duplicate,
    ofClass,
  };
}

// The linker always knows the namespace. A file can leave it out, with "using".
function fits({ name, parameters, ofClass }: Cause, definition: Definition) {
  if (ofClass) {
    const at = definition.name.lastIndexOf("::");
    return at > 0 && endsWithName(name, definition.name.slice(0, at));
  }
  return (
    endsWithName(name, definition.name) &&
    (parameters === undefined ||
      definition.parameters === undefined ||
      parameters === definition.parameters)
  );
}
const lastPart = (name: string) => name.slice(name.lastIndexOf(":") + 1);
const endsWithName = (full: string, name: string) =>
  full === name || full.endsWith("::" + name);

export function explainLinks(
  problems: Problem[],
  raw: string,
  built: Doc[],
  files: Doc[],
) {
  const causes = problems.map((p) => cause(p.message));
  if (!causes.some(Boolean)) return { problems, report: undefined, needed: [] };
  const sources = files.filter((f) => isSource(f.name));
  const words = new Set([
    "main",
    ...causes.flatMap((c) => (c ? [lastPart(c.name)] : [])),
  ]);
  const known = sources
    // Reading a file takes longer than looking for a word in it.
    .filter((doc) =>
      [...words].some((word) =>
        doc.source.includes(word.replace(/^operator\b\s*/, "")),
      ),
    )
    .map((doc) => ({ doc, defined: definitions(doc) }));
  const definedIn = (wanted: Cause) => {
    const found = known.flatMap(({ doc, defined }) => {
      const matches = defined.filter((definition) => fits(wanted, definition));
      return matches.length ? [{ doc, matches }] : [];
    });
    // "area" also ends "Circle::area", so take the most complete name.
    const length = Math.max(
      0,
      ...found.flatMap(({ matches }) => matches.map((m) => m.name.length)),
    );
    return found.filter(
      ({ matches }) =>
        wanted.ofClass || matches.some((m) => m.name.length === length),
    );
  };
  const ids = new Set(built.map((f) => f.id));
  const suggested = new Set<string>();
  const entries = known
    .filter(({ defined }) => defined.some(({ name }) => name === "main"))
    .map(({ doc }) => doc.id);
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
    const candidates = definedIn(info).filter(
      ({ doc }) => ids.has(doc.id) === duplicate,
    );
    // C++ adds the parameters to the name of a function, and C does not.
    const fromCpp = info.parameters !== undefined;
    const mixed =
      !duplicate &&
      symbol !== "main" &&
      !info.ofClass &&
      candidates.length > 0 &&
      candidates.every(({ matches }) =>
        matches.every((m) =>
          fromCpp ? m.c : !m.c && m.parameters !== undefined,
        ),
      );
    const relevant = candidates.map(({ doc }) => doc);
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
        : mixed
          ? fromCpp
            ? t(
                '{files} defines it in C. Write extern "C" before its declaration, so that C++ finds it.',
                { files: list },
              )
            : t(
                '{files} defines it in C++. Write extern "C" before the function, so that C can call it.',
                { files: list },
              )
          : list
            ? t(
                "Possible definition in {files}. Include the matching source file.",
                { files: list },
              )
            : t(
                "Check spelling and include the file that defines this symbol. A declaration alone is insufficient.",
              );
    if (!duplicate && !mixed && relevant.length === 1)
      suggested.add(relevant[0].id);
    // Another program's file cannot help: it has a main of its own.
    const helpers = relevant.filter((f) => !entries.includes(f.id));
    // The parts of a class can be spread over files that all belong to it.
    const clear = helpers.length === 1 || info.ofClass;
    if (!duplicate && !mixed && symbol !== "main" && clear)
      needed.push(
        ...helpers.map(({ id }) => ({ id, symbol: lastPart(info.name) })),
      );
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
      .filter(
        (f) =>
          f.source.includes("main") &&
          definitions(f).some(({ name }) => name === "main"),
      )
      .map((f) => f.id),
    suggested: [],
    automatic: true,
  };
}
