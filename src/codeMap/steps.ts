import type { SyntaxNode } from "@lezer/common";
import type { Site, Step } from "./model.ts";

const statement = (n: SyntaxNode) =>
  n.name.endsWith("Statement") ||
  n.name === "Declaration" ||
  n.name === "ForRangeLoop";

// Preserve source order and indentation instead of pretending to have run a
// branch. Read control headers from the tree so a complete for (...) is one
// step, even with embedded calls, strings or a declaration in its initializer.
export function readSteps(
  body: SyntaxNode,
  site: (n: SyntaxNode) => Site,
  snippet: (start: number, end: number) => string,
  remaining: number,
) {
  const steps: Step[] = [];
  function visit(n: SyntaxNode, depth: number) {
    const add = (kind: Step["kind"], end = n.to, start = n) => {
      const text = snippet(start.from, end);
      if (!text) return;
      if (steps.length >= remaining)
        throw Error("Too many statements to map. Try a smaller document.");
      steps.push({
        kind,
        depth,
        site: { ...site(start), len: Math.min(end - start.from, 240), text },
      });
    };
    if (n.name === "CompoundStatement" || n.name === "Program") {
      for (let child = n.firstChild; child; child = child.nextSibling)
        if (statement(child)) visit(child, depth);
      return;
    }
    const test = n.getChild("ConditionClause") ?? n.getChild(")");
    if (test) {
      add(
        ["IfStatement", "SwitchStatement"].includes(n.name) ? "Test" : "Loop",
        test.to,
      );
      for (let child = test.nextSibling; child; child = child.nextSibling) {
        if (child.name === "else") add("Else", child.to, child);
        if (statement(child)) visit(child, depth + 1);
      }
    } else if (n.name === "DoStatement") {
      add("Loop", n.firstChild!.to);
      for (let child = n.firstChild; child; child = child.nextSibling) {
        if (statement(child)) visit(child, depth + 1);
        if (child.name === "while") add("Test", n.to, child);
      }
    } else if (n.name === "CaseStatement" || n.name === "LabeledStatement") {
      let child = n.firstChild;
      while (child && !statement(child)) child = child.nextSibling;
      add("Case", child?.from);
      for (; child; child = child.nextSibling)
        if (statement(child)) visit(child, depth + 1);
    } else if (n.name === "Declaration") add("Declare");
    else if (n.name === "ReturnStatement") add("Return");
    else if (
      ["ContinueStatement", "BreakStatement", "GotoStatement"].includes(n.name)
    )
      add("Jump");
    else add(n.firstChild?.name === "CallExpression" ? "Call" : "Statement");
  }
  visit(body, 0);
  return steps;
}
