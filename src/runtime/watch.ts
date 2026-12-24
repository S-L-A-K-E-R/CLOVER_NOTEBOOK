import type { SyntaxNode } from "@lezer/common";
import { probeSource } from "./probes.ts";
import { declaratorId } from "../editor/signatures.ts";
import { t } from "../i18n/translate.ts";

export type Scalar = number | bigint;
export type Values = Map<string, Scalar | Scalar[]>;
export type Captures = Map<number, Scalar[]>;
type Variable = { name: string; array: boolean; ready: boolean };
const maxVariables = 64;
export const arrayLimit = 32;

// Only names from declarations can enter the instrumented build. Watch
// expressions are evaluated separately on the resulting copies in the UI.
const prelude = `
__attribute__((import_module("clover"),import_name("watch_int"))) void __cw_int(int,long long);
__attribute__((import_module("clover"),import_name("watch_uint"))) void __cw_uint(int,unsigned long long);
__attribute__((import_module("clover"),import_name("watch_real"))) void __cw_real(int,double);
#define __cw_value(i,x) _Generic((x),float:__cw_real,double:__cw_real,unsigned long long:__cw_uint,default:__cw_int)(i,x)
#define __cw_array(i,x) do {unsigned __cw_j;for(__cw_j=0; __cw_j<sizeof(x)/sizeof((x)[0]) && __cw_j<${arrayLimit + 1}; ++__cw_j)__cw_value(i,(x)[__cw_j]);}while(0)
`;

export function watchSource(source: string, file: string, notebook: boolean) {
  const { functions, insert, text, build, tree } = probeSource(
    source,
    file,
    notebook,
  );
  const main = functions.find((f) => f.fn === "main");
  if (!main)
    throw Error(t("Open the file defining main to capture variables."));
  tree.iterate({
    enter(n) {
      if (
        n.name === "GotoStatement" ||
        (n.name === "PreprocDirective" &&
          /^#\s*(define|undef)\b/.test(text(n.node)))
      )
        throw Error(
          t("Variable capture skips goto and local macro definitions."),
        );
    },
  });
  const variables: Variable[] = [];
  type Scope = Map<string, Variable>;
  function declare(n: SyntaxNode, scope: Scope) {
    const type =
      n.getChild("PrimitiveType") ?? n.getChild("SizedTypeSpecifier");
    const numeric =
      type &&
      /^(int|float|double|char|short|long|unsigned|signed|_Bool|bool)(\s+(int|long|char|short))*$/.test(
        text(type),
      ) &&
      !/\b(volatile|_Atomic|_Complex|typedef|extern)\b/.test(text(n));
    for (let child = n.firstChild; child; child = child.nextSibling) {
      const init = child.name === "InitDeclarator";
      const decl = init ? child.firstChild : child;
      const nameNode = declaratorId(decl);
      if (!nameNode) continue;
      const name = text(nameNode);
      scope.delete(name); // Unsupported declarations can shadow a captured scalar.
      if (!numeric || !/^[a-zA-Z_]\w*$/.test(name) || name.startsWith("__"))
        continue;
      const array =
        decl?.name === "ArrayDeclarator" &&
        decl.firstChild?.name === "Identifier";
      if (decl?.name !== "Identifier" && !(array && init)) continue;
      scope.set(name, { name, array, ready: init });
    }
  }
  function capture(scope: Scope, at: number, end?: number) {
    let code = "";
    for (const v of [...scope.values()]
      .filter((v) => v.ready)
      .slice(-maxVariables)) {
      const id = variables.push(v) - 1;
      code +=
        "__cw_" +
        (v.array ? "array" : "value") +
        "(" +
        id +
        "," +
        v.name +
        ");";
    }
    if (!code) return;
    if (end !== undefined) {
      insert(at, "{" + code);
      insert(end, "}");
    } else insert(at, code);
  }
  const globals: Scope = new Map();
  for (
    let n = tree.topNode.firstChild;
    n && n.from < main.id.from;
    n = n.nextSibling
  )
    if (n.name === "Declaration") declare(n, globals);
  const params = main.id.parent?.getChild("ParameterList");
  for (const param of params?.getChildren("ParameterDeclaration") ?? [])
    for (let n = param.firstChild; n; n = n.nextSibling) {
      const id = declaratorId(n);
      if (id) globals.delete(text(id));
    }

  function walk(n: SyntaxNode, scope: Scope) {
    if (n.name === "CompoundStatement") {
      const inner = new Map(scope);
      let nestedCell = false;
      for (let child = n.firstChild; child; child = child.nextSibling) {
        // planNotebook nests all executable steps. Probe just before leaving
        // the innermost step so earlier replayed scopes stay invisible.
        if (notebook && child.name === "CompoundStatement") {
          if (
            !child.prevSibling ||
            !/^clover_cell\(\d+\);$/.test(text(child.prevSibling))
          )
            continue;
          nestedCell = true;
        }
        walk(child, inner);
      }
      if (!nestedCell && (notebook || n.from === main!.body.from))
        capture(inner, n.to - 1);
      return;
    }
    if (n.name === "Declaration") declare(n, scope);
    if (n.name === "ExpressionStatement") {
      const assign = n.getChild("AssignmentExpression"),
        left = assign?.firstChild;
      if (left?.name === "Identifier" && !assign?.getChild("UpdateOp")) {
        const v = scope.get(text(left));
        if (v && !v.ready) scope.set(v.name, { ...v, ready: true });
      }
    }
    if (notebook) return;
    if (n.name === "ReturnStatement") capture(scope, n.from, n.to);
    if (
      [
        "ForStatement",
        "IfStatement",
        "WhileStatement",
        "DoStatement",
        "SwitchStatement",
        "CaseStatement",
      ].includes(n.name)
    ) {
      const nested = new Map(scope);
      for (let child = n.firstChild; child; child = child.nextSibling) {
        if (child.name === "Declaration") declare(child, nested);
        if (child.name.endsWith("Statement")) walk(child, new Map(nested));
      }
    }
  }
  walk(main.body, globals);
  return { code: variables.length ? build(prelude) : source, variables };
}

export function watchCollector(count: number) {
  const values: Captures = new Map();
  function add(id: number, value: Scalar) {
    if (
      id < 0 ||
      id >= count ||
      (!values.has(id) && values.size >= maxVariables)
    )
      return;
    const entries = values.get(id) ?? [];
    if (entries.length <= arrayLimit) entries.push(value);
    values.set(id, entries);
  }
  return {
    values,
    imports: {
      watch_int: add,
      watch_real: add,
      watch_uint: (id: number, x: bigint) => add(id, BigInt.asUintN(64, x)),
    },
  };
}
export function unpack(variables: Variable[], readings: Captures) {
  const values: Values = new Map();
  for (const [id, items] of readings) {
    const v = variables[id];
    if (v && items.length) values.set(v.name, v.array ? items : items[0]);
  }
  return values;
}
