import { cppLanguage } from "@codemirror/lang-cpp";
import type { SyntaxNode } from "@lezer/common";
import { msg, t } from "../i18n/translate.ts";

export type Site = {
  kind: "Call" | "After" | "Loop" | "Return";
  fn: string;
  line?: number;
  cell: number;
  snippet: string;
};
// Stands for the whole notebook. Every other snippet is the user's code.
export const allCells = msg("Run all cells");
type Variable = { name: string; array: boolean; ready: boolean; id: number };
type Scope = Map<string, Variable>;

// Clang calls cleanup *after* evaluating a return expression, including any
// nested calls. Never evaluate an expression twice or use the user's stdout.
const prelude = `
#define __cv_import(name) __attribute__((import_module("clover"), import_name(name)))
__cv_import("step") void __cv_step(int);
__cv_import("integer") void __cv_integer(int, long long);
__cv_import("positive") void __cv_positive(int, unsigned long long);
__cv_import("real") void __cv_real(int, double);
static void __cv_leave(int *site) { if (*site >= 0) __cv_step(*site); }
#define __cv_watch(i,x) _Generic((x), float: __cv_real, double: __cv_real, unsigned long long: __cv_positive, default: __cv_integer)(i,x)
#define __cv_result(T,i,x) __extension__ ({ T __cv_y=(x); __cv_end=-1; __cv_step(i); __cv_watch(-1,__cv_y); __cv_y; })
#define __cv_array(i,x) do { unsigned __cv_j; for (__cv_j=0; __cv_j<sizeof(x)/sizeof((x)[0]) && __cv_j<12; ++__cv_j) __cv_watch(i,(x)[__cv_j]); } while(0)
`;

export function instrument(source: string, file: string, notebook: boolean) {
  if (source.length > 128 * 1024)
    throw Error(t("Visualize supports up to 128 KiB of C source."));
  const sites: Site[] = [],
    variables: Variable[] = [];
  const edits = new Map<number, string>();
  let size = 0;
  function insert(at: number, code: string) {
    size += code.length;
    if (size > 512 * 1024)
      throw Error(
        t("Too many statements to visualize. Try a smaller program."),
      );
    edits.set(at, (edits.get(at) ?? "") + code);
  }
  const text = (node: SyntaxNode) => source.slice(node.from, node.to);
  const offsets: number[] = [],
    locations: { cell: number; line: number }[] = [];
  let offset = 0,
    line = 1,
    cell = -1;
  for (const row of source.split("\n")) {
    offsets.push(offset);
    locations.push({ cell, line: line++ });
    offset += row.length + 1;
    const mark = notebook && row.match(/^#line (\d+) "cell-(\d+)\.c"$/);
    if (mark) {
      line = +mark[1];
      cell = +mark[2] - 1;
    }
  }
  function site(
    node: SyntaxNode,
    kind: Site["kind"],
    fn: string,
    snippet = text(node),
  ) {
    let lo = 0,
      hi = offsets.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (offsets[mid] <= node.from) lo = mid;
      else hi = mid;
    }
    const location =
      notebook &&
      fn === "main" &&
      (kind === "Call" || (kind === "Return" && snippet === "}"))
        ? { cell: -1 }
        : locations[lo];
    sites.push({
      kind,
      fn,
      ...location,
      snippet: snippet.trim().replace(/\s+/g, " ").slice(0, 240),
    });
    return sites.length - 1;
  }
  function snapshot(id: number, scope: Scope) {
    let code = `__cv_step(${id});`;
    for (const v of [...scope.values()].filter((v) => v.ready).slice(-16))
      code += `__cv_${v.array ? "array" : "watch"}(${v.id},${v.name});`;
    return code;
  }
  function declare(node: SyntaxNode, scope: Scope, parameter = false) {
    const numeric =
      !!(
        node.getChild("PrimitiveType") || node.getChild("SizedTypeSpecifier")
      ) &&
      !/\b(volatile|_Atomic|long\s+double|_Complex|typedef)\b/.test(text(node));
    for (let child = node.firstChild; child; child = child.nextSibling) {
      const init = child.name === "InitDeclarator";
      let target = init ? child.firstChild : child;
      const array = target?.name === "ArrayDeclarator";
      const indirect =
        target?.name === "PointerDeclarator" ||
        target?.name === "FunctionDeclarator";
      while (target?.name.endsWith("Declarator")) target = target.firstChild;
      if (target?.name !== "Identifier") continue;
      const name = text(target);
      scope.delete(name); // Even an unsupported local hides the outer binding.
      if (
        !numeric ||
        indirect ||
        (array &&
          (parameter ||
            !init ||
            child.firstChild?.firstChild?.name !== "Identifier"))
      )
        continue;
      const variable = {
        name,
        array,
        id: variables.length,
        ready: parameter || init,
      };
      scope.set(name, variable);
      variables.push(variable);
    }
  }

  function assigned(assignment: SyntaxNode | null, scope: Scope) {
    if (assignment?.firstChild?.name !== "Identifier") return;
    const name = text(assignment.firstChild);
    const v = scope.get(name);
    if (v && !v.ready) scope.set(name, { ...v, ready: true });
  }
  function walk(
    node: SyntaxNode,
    scope: Scope,
    fn: string,
    resultType: string,
  ) {
    const kind = node.name;
    if (kind === "CompoundStatement") {
      const inner = new Map(scope);
      for (let child = node.firstChild; child; child = child.nextSibling)
        walk(child, inner, fn, resultType);
      return;
    }
    if (
      kind === "IfStatement" ||
      ["ForStatement", "WhileStatement", "DoStatement"].includes(kind)
    ) {
      const loop = kind !== "IfStatement";
      const locals = new Map(scope);
      if (kind === "ForStatement") {
        const first = node.getChild("(")?.nextSibling;
        if (
          first?.name === "AssignmentExpression" &&
          !source.slice(node.from, first.from).includes(";")
        )
          assigned(first, locals);
      }
      for (let child = node.firstChild; child; child = child.nextSibling) {
        if (child.name === "Declaration") declare(child, locals);
        if (
          !child.name.endsWith("Statement") ||
          child.from < (node.getChild(")")?.to ?? 0)
        )
          continue;
        // A single unbraced body must stay one statement, even with else.
        const block = child.name === "CompoundStatement";
        const at = child.from + Number(block);
        if (!block) insert(at, "{");
        if (loop)
          insert(
            at,
            snapshot(
              site(node, "Loop", fn, source.slice(node.from, child.from)),
              locals,
            ),
          );
        walk(child, new Map(locals), fn, resultType);
        if (!block) insert(child.to, "}");
      }
      return;
    }
    if (kind === "ReturnStatement") {
      if (
        notebook &&
        fn === "main" &&
        node.parent?.parent?.name === "FunctionDefinition"
      )
        return;
      const id = site(node, "Return", fn);
      // Materialize a scalar once, after any recursive calls, using the
      // declared return type so implicit conversions are visible too.
      if (resultType && text(node).endsWith(";")) {
        insert(
          node.from + "return".length,
          ` __cv_result(${resultType},${id},(`,
        );
        insert(node.to - 1, "))");
      } else insert(node.from, `__cv_end=${id};`);
      return;
    }
    if (kind !== "Declaration" && kind !== "ExpressionStatement") return;
    if (
      notebook &&
      fn === "main" &&
      /^(?:\(void\)arg[cv]|fflush\(NULL\)|clover_cell\(\d+\));$/.test(
        text(node),
      )
    )
      return;
    if (kind === "Declaration") declare(node, scope);
    assigned(node.getChild("AssignmentExpression"), scope);
    insert(node.to, snapshot(site(node, "After", fn), scope));
  }

  const tree = cppLanguage.parser.parse(source);
  tree.iterate({
    enter(node) {
      // Skipping an initializer could make a later probe read an
      // indeterminate value. Leave these programs to ordinary Run.
      if (
        node.name === "GotoStatement" ||
        (node.name === "PreprocDirective" &&
          /^#\s*(?:if|else|elif|endif)/.test(text(node.node)))
      )
        throw Error(
          t(
            "Visualize does not support goto or conditional compilation. Use Run instead.",
          ),
        );
      if (node.type.isError)
        throw Error(
          t(
            "Visualize could not parse this C code. Use Run for compiler diagnostics.",
          ),
        );
    },
  });
  for (const def of tree.topNode.getChildren("FunctionDefinition")) {
    const decl = def.getChild("FunctionDeclarator"),
      body = def.getChild("CompoundStatement");
    const name = decl?.getChild("Identifier");
    if (!decl || !body || !name || !body.getChild("}")) continue;
    const fn = text(name);
    const locals: Scope = new Map();
    if (!(notebook && fn === "main"))
      for (const param of decl
        .getChild("ParameterList")
        ?.getChildren("ParameterDeclaration") ?? [])
        declare(param, locals, true);
    const enter = site(
      decl,
      "Call",
      fn,
      notebook && fn === "main" ? allCells : text(decl),
    );
    const leave = site(body.getChild("}")!, "Return", fn);
    insert(
      body.from + 1,
      `int __cv_end __attribute__((cleanup(__cv_leave)))=${leave};` +
        snapshot(enter, locals),
    );
    const type =
      def.getChild("PrimitiveType") ?? def.getChild("SizedTypeSpecifier");
    const resultType = type ? text(type) : "";
    walk(
      body,
      locals,
      fn,
      /^(?:int|float|double|char|short|long|unsigned|signed)(?:\s+(?:int|long|char|short))*$/.test(
        resultType,
      )
        ? resultType
        : "",
    );
  }
  if (!sites.length)
    throw Error(
      t(
        "No supported function definitions to visualize. Try Run for compiler diagnostics.",
      ),
    );
  let code = prelude + `#line 1 "${file}"\n`,
    prev = 0;
  for (const [pos, edit] of [...edits].sort(([a], [b]) => a - b)) {
    code += source.slice(prev, pos) + edit;
    prev = pos;
  }
  return { code: code + source.slice(prev), sites, variables };
}
