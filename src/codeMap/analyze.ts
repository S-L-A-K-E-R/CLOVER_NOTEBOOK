import type { Doc } from "../model.ts";
import { resolveInclude } from "../paths.ts";
import {
  isVariable,
  type CodeGraph,
  type MapSymbol,
  type Reference,
} from "./model.ts";
import { readDocument, type Declaration, type Use } from "./read.ts";

const isDeclaration = (d: Declaration) => d.kind === "Prototype" || d.external;

// The first file is the active document. Only follow headers reached by an
// include, even when the map also contains other translation units.
export function analyze(sources: Doc[]): CodeGraph {
  const warnings = new Set<string>();
  const files = new Map(sources.map((doc) => [doc.name, doc]));
  const pending = new Set(
    sources.filter((doc, i) => !i || doc.name.endsWith(".c")),
  );
  const visible = new Map<string, Set<string>>();
  const declarations: Declaration[] = [];
  const uses: Use[] = [];
  const budget = { symbols: 20000, references: 50000, steps: 50000 };
  const encoder = new TextEncoder();
  let remaining = 2 * 1024 * 1024;
  for (const doc of pending) {
    for (const unit of doc.cells ?? [doc]) {
      if ("kind" in unit && unit.kind === "markdown") continue;
      if (
        unit.source.length > remaining ||
        (remaining -= encoder.encode(unit.source).length) < 0
      )
        throw Error(
          "The map supports up to 2 MiB of source. Select fewer files or a smaller document.",
        );
    }
    const parsed = readDocument(doc, warnings, budget);
    const headers = new Set<string>();
    for (const path of parsed.includes) {
      const header = resolveInclude(files, doc.name, path);
      if (header && !header.cells) {
        headers.add(header.id);
        pending.add(header);
      }
    }
    visible.set(doc.id, headers);
    declarations.push(...parsed.declarations);
    uses.push(...parsed.uses);
  }
  for (const headers of visible.values())
    for (const id of headers)
      for (const included of visible.get(id) ?? []) headers.add(included);

  const globals = new Map<string, Declaration[]>();
  const parameters = new Map<Declaration, Declaration[]>();
  for (const d of declarations) {
    if (d.owner && d.parameterIndex !== undefined) {
      const inputs = parameters.get(d.owner) ?? [];
      inputs.push(d);
      parameters.set(d.owner, inputs);
    }
    if (d.owner || d.kind === "Cell" || d.kind === "Lambda") continue;
    const matches = globals.get(d.name) ?? [];
    matches.push(d);
    globals.set(d.name, matches);
  }
  const sourcesById = new Set(
    [...pending].filter((f) => f.name.endsWith(".c")).map((f) => f.id),
  );
  // Local bindings have already been resolved in source order. Prefer a
  // definition in this unit over a unique, externally linked definition.
  // Never pick one of several overloads or another .c file's static name.
  function lookup(name: string, file: string) {
    const matches = globals.get(name);
    if (!matches) return;
    const here = matches.filter(
      (d) => d.site.file === file || visible.get(file)?.has(d.site.file),
    );
    const definitions = here.filter((d) => !isDeclaration(d));
    const choices =
      definitions.length || here.some((d) => d.internal)
        ? definitions
        : matches.filter(
            (d) =>
              !isDeclaration(d) &&
              !d.internal &&
              d.kind !== "Macro" &&
              sourcesById.has(d.site.file),
          );
    if (
      choices.length > 1 ||
      (!choices.length && new Set(here.map((d) => d.declaration)).size > 1)
    )
      return null;
    return choices[0] ?? here.find((d) => d.internal) ?? here[0];
  }
  const resolved = new Map<string, Map<string, ReturnType<typeof lookup>>>();
  function resolve(name: string, file: string) {
    let names = resolved.get(file);
    if (!names) resolved.set(file, (names = new Map()));
    if (!names.has(name)) names.set(name, lookup(name, file));
    return names.get(name);
  }

  function inScope(name: string, use: Use) {
    let prefix = use.scope;
    while (prefix && !name.startsWith("::")) {
      const match = resolve(prefix + name, use.site.file);
      if (match !== undefined) return match;
      const outer = prefix.slice(0, -2).lastIndexOf("::");
      if (outer < 0) break;
      prefix = prefix.slice(0, outer + 2);
    }
    return resolve(name.replace(/^::/, ""), use.site.file);
  }

  // Public APIs are often documented on a header prototype. Carry that
  // comment to its definition regardless of which file was parsed first.
  const merged = new Set<Declaration>();
  for (const declaration of declarations) {
    if (!isDeclaration(declaration)) continue;
    const target = resolve(declaration.name, declaration.site.file);
    if (!target || target === declaration) continue;
    target.documentation ??= declaration.documentation;
    merged.add(declaration);
  }
  const symbols: MapSymbol[] = [],
    references: Reference[] = [];
  const ids = new Map<Declaration, number>();
  for (const d of declarations) {
    if (merged.has(d)) continue;
    const { name, kind, site, declaration, documentation, steps } = d;
    const id = symbols.length;
    ids.set(d, id);
    symbols.push({
      id,
      name,
      kind,
      site,
      declaration,
      documentation,
      steps,
      owner: d.owner && ids.get(d.owner),
    });
  }

  const outside = new Map<string, number>();
  for (const use of uses) {
    const from = ids.get(use.from);
    if (from === undefined) continue;
    let kind = use.kind;
    let target = use.local ?? inScope(use.name, use);
    if (use.member) {
      const object = inScope(use.member.object, use);
      if (object?.type) {
        target = inScope(object.type + "::" + use.member.field, use);
        if (target && kind === "Indirect call") kind = "Call";
      }
    }
    if (kind === "Call" && target?.lambda) target = target.lambda;
    let to = target && ids.get(target);
    if (to == null) {
      if (kind !== "Call" && kind !== "Indirect call") continue;
      const indirect = kind === "Indirect call";
      const key = kind + ":" + use.name + ":" + (target === null);
      to = outside.get(key);
      if (to === undefined) {
        to = symbols.length;
        outside.set(key, to);
        symbols.push({
          id: to,
          name: use.name,
          kind:
            target === null ? "Ambiguous" : indirect ? "Indirect" : "External",
          declaration:
            target === null
              ? "Multiple possible targets"
              : indirect
                ? "Target depends on the expression"
                : "No definition in this map",
        });
      }
    } else if (kind === "Call") {
      if (isVariable(symbols[to])) kind = "Indirect call";
      if (symbols[to].kind === "Macro") kind = "Use";
    }
    const ref: Reference = {
      from,
      to,
      kind,
      site: use.site,
      context: use.context,
    };
    if (kind === "Call" && target && use.args?.length) {
      for (const input of parameters.get(target) ?? []) {
        if (input.parameterIndex! >= use.args.length) break;
        const expression = use.args[input.parameterIndex!];
        if (expression)
          (ref.inputs ??= []).push({ parameter: ids.get(input)!, expression });
      }
    }
    references.push(ref);
  }
  return { symbols, references, warnings: [...warnings] };
}
