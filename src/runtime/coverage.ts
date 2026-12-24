import type { SyntaxNode } from "@lezer/common";
import type { Doc } from "../model.ts";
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

export function coverSource(source: string, file: string, notebook: boolean) {
  const { functions, insert, build, locate, text } = probeSource(
    source,
    file,
    notebook,
  );
  const sites: Site[] = [];
  function site(pos: number, branch = false) {
    return sites.push({ ...locate(pos), branch }) - 1;
  }
  function visit(n: SyntaxNode, generated: boolean) {
    const type = n.name;
    if (
      generated &&
      ((n.parent?.parent?.name === "FunctionDefinition" &&
        type !== "CompoundStatement") ||
        (type === "ExpressionStatement" &&
          /^(fflush\(NULL\)|clover_cell\(\d+\));$/.test(text(n))))
    )
      return;
    if (
      type === "CompoundStatement" ||
      type === "CaseStatement" ||
      type === "LabeledStatement"
    ) {
      for (let child = n.firstChild; child; child = child.nextSibling)
        if (child.name.endsWith("Statement") || child.name === "Declaration")
          visit(child, generated);
      return;
    }
    if (
      [
        "IfStatement",
        "WhileStatement",
        "DoStatement",
        "ForStatement",
        "SwitchStatement",
      ].includes(type)
    ) {
      const close = n.getChild(")")?.to ?? 0;
      const condition =
        type === "ForStatement"
          ? forCondition(n, source)
          : type === "DoStatement"
            ? n.getChild("ParenthesizedExpression")
            : n.getChild("ConditionClause");
      if (condition && type !== "SwitchStatement") {
        const trim = Number(type !== "ForStatement");
        // Preserve short-circuit evaluation and evaluate side effects once.
        insert(
          condition.from + trim,
          "__clover_cover(" + site(n.from, true) + ",!!(",
        );
        insert(condition.to - trim, "))");
      }
      for (let child = n.firstChild; child; child = child.nextSibling)
        if (child.name.endsWith("Statement") && child.from >= close)
          visit(child, generated);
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
      ].includes(type)
    )
      return;
    const wrap = [
      "IfStatement",
      "WhileStatement",
      "DoStatement",
      "ForStatement",
      "SwitchStatement",
    ].includes(n.parent?.name ?? "");
    insert(
      n.from,
      (wrap ? "{" : "") + "__clover_cover(" + site(n.from) + ",1);",
    );
    if (wrap) insert(n.to, "}");
  }
  for (const { body, id, fn } of functions) {
    const generated = notebook && fn === "main";
    if (!generated)
      insert(body.from + 1, "__clover_cover(" + site(id.from) + ",1);");
    visit(body, generated);
  }
  if (!sites.length) throw Error(t("No executable lines to cover."));
  return { code: build(prelude), sites };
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
