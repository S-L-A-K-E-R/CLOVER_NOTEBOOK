import type { SyntaxNode } from "@lezer/common";
import type { Doc } from "../model.ts";
import { generatedStatement } from "../notebook.ts";
import { isStatement, lambdasIn } from "./cppProbes.ts";
import { probeSource } from "./probes.ts";
import { t } from "../i18n/translate.ts";

type Site = { cell: number; line: number; branch: boolean };
export type CoverageLine = {
  cell: number;
  line: number;
  hits: number;
  status: "missed" | "partial" | "covered";
  outcomes: { yes: number; no: number }[];
};
export type Coverage = { file: Doc; lines: CoverageLine[] };

const prelude =
  '__attribute__((import_module("clover"),import_name("cover"))) int __clover_cover(int,int);';

// Lezer leaves the two for-loop semicolons in the gaps between children.
// Never split on semicolons embedded in an expression, literal or comment.
function forCondition(n: SyntaxNode, source: string) {
  const paren = n.getChild("(");
  if (!paren) return;
  let prev = paren.to,
    separators = 0;
  for (
    let child = paren.nextSibling;
    child && child.name !== ")";
    child = child.nextSibling
  ) {
    separators += source.slice(prev, child.from).split(";").length - 1;
    if (child.name === "Declaration") separators++;
    else if (separators === 1 && !child.name.endsWith("Comment")) return child;
    prev = child.to;
  }
}

const branching = [
  "IfStatement",
  "WhileStatement",
  "DoStatement",
  "ForStatement",
  "SwitchStatement",
];
// The only statement of a branch or loop needs braces to become two.
const wrapped = (n: SyntaxNode) =>
  [...branching, "ForRangeLoop"].includes(n.parent?.name ?? "") ? "{" : "";

// In C++, a condition can declare a variable: "if (int n = read(); n > 0)".
function conditionOf(clause: SyntaxNode | null) {
  const first = clause?.getChild("(")?.nextSibling;
  if (!first || !/Declaration|Statement/.test(first.name)) return clause;
  const last = clause!.getChild(")")?.prevSibling;
  return last && last.from !== first.from && !/Declaration/.test(last.name)
    ? last
    : null;
}

export function coverSource(source: string, file: string, notebook: boolean) {
  const { cpp, functions, insert, build, locate, text } = probeSource(
    source,
    file,
    notebook,
  );
  const sites: Site[] = [];
  function site(pos: number, branch = false) {
    return sites.push({ ...locate(pos), branch }) - 1;
  }
  function insideLambdas(n: SyntaxNode) {
    if (cpp) for (const body of lambdasIn(n, source)) visit(body, false);
  }
  function visit(n: SyntaxNode, generated: boolean) {
    const type = n.name;
    if (
      generated &&
      ((n.parent?.parent?.name === "FunctionDefinition" &&
        type !== "CompoundStatement") ||
        (type === "ExpressionStatement" && generatedStatement.test(text(n))))
    )
      return;
    if (
      type === "CompoundStatement" ||
      type === "CaseStatement" ||
      type === "LabeledStatement"
    ) {
      for (let child = n.firstChild; child; child = child.nextSibling)
        if (isStatement(child.name) || child.name === "Declaration")
          visit(child, generated);
      return;
    }
    if (type === "TryStatement") {
      const body = n.getChild("CompoundStatement");
      if (body) visit(body, generated);
      for (const handler of n.getChildren("CatchClause")) {
        const caught = handler.getChild("CompoundStatement");
        if (!caught) continue;
        insert(
          caught.from + 1,
          "__clover_cover(" + site(handler.from) + ",1);",
        );
        visit(caught, generated);
      }
      return;
    }
    if (type === "ForRangeLoop") {
      insert(n.from, wrapped(n) + "__clover_cover(" + site(n.from) + ",1);");
      const body = n.lastChild;
      for (let child = n.firstChild; child; child = child.nextSibling)
        if (child.from !== body?.from) insideLambdas(child);
      if (body && isStatement(body.name)) visit(body, generated);
      if (wrapped(n)) insert(n.to, "}");
      return;
    }
    if (branching.includes(type)) {
      const close = n.getChild(")")?.to ?? 0;
      const condition =
        type === "ForStatement"
          ? forCondition(n, source)
          : type === "DoStatement"
            ? n.getChild("ParenthesizedExpression")
            : conditionOf(n.getChild("ConditionClause"));
      if (
        condition &&
        type !== "SwitchStatement" &&
        // The compiler decides this one.
        !n.getChild("constexpr")
      ) {
        const trim = Number(/Clause|Parenthesized/.test(condition.name));
        // Preserve short-circuit evaluation and evaluate side effects once.
        insert(
          condition.from + trim,
          "__clover_cover(" + site(n.from, true) + ",!!(",
        );
        insert(condition.to - trim, "))");
      }
      for (let child = n.firstChild; child; child = child.nextSibling)
        if (isStatement(child.name) && child.from >= close)
          visit(child, generated);
        else insideLambdas(child);
      return;
    }
    if (
      ![
        "Declaration",
        "ExpressionStatement",
        "ReturnStatement",
        "BreakStatement",
        "ContinueStatement",
        "GotoStatement",
        "ThrowStatement",
        "CoReturnStatement",
        "CoYieldStatement",
      ].includes(type)
    )
      return;
    insert(n.from, wrapped(n) + "__clover_cover(" + site(n.from) + ",1);");
    if (!/^\s*(static\s+)?constexpr\b/.test(text(n))) insideLambdas(n);
    if (wrapped(n)) insert(n.to, "}");
  }
  for (const { body, id, fn } of functions) {
    const generated = notebook && fn === "main";
    if (!generated)
      insert(body.from + 1, "__clover_cover(" + site(id.from) + ",1);");
    visit(body, generated);
  }
  if (!sites.length) throw Error(t("No executable lines to cover."));
  return { code: build((cpp ? 'extern "C" ' : "") + prelude), sites };
}

export function coverageCounters(count: number) {
  const hits = new Float64Array(count * 2);
  return {
    hits,
    cover: (site: number, value: number) => {
      if (site >= 0 && site < count) hits[site * 2 + Number(!!value)]++;
      return value;
    },
  };
}

export function coverageLines(sites: Site[], hits: Float64Array) {
  const rows = new Map<string, CoverageLine>();
  sites.forEach(({ line, cell, branch }, i) => {
    const no = hits[2 * i],
      yes = hits[2 * i + 1],
      count = no + yes;
    const key = cell + ":" + line;
    const row =
      rows.get(key) ??
      ({ cell, line, hits: 0, outcomes: [], status: "missed" } as CoverageLine);
    if (branch) row.outcomes.push({ yes, no });
    if (
      (branch && (!yes || !no) && count) ||
      (rows.has(key) && !!row.hits !== !!count)
    )
      row.status = "partial";
    else if (count && row.status !== "partial") row.status = "covered";
    row.hits = Math.max(row.hits, count);
    rows.set(key, row);
  });
  return [...rows.values()].sort((a, b) => a.cell - b.cell || a.line - b.line);
}
