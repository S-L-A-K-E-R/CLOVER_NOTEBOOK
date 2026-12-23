import {
  isBody,
  type Block,
  type Field,
  type Group,
  type Part,
} from "./model.ts";

export function fieldText(part: Field) {
  // Replacing 1 in x-1 with a negative value must not form the -- token.
  if (part.control === "number" && /^[+-]/.test(part.text))
    return "(" + part.text + ")";
  return part.control === "text" ? JSON.stringify(part.text) : part.text;
}

// The same renderer supplies previews, node captions and the final patch.
// Only new or structurally changed groups need any layout decisions.
export function emit(node: Block, indent = 4): string {
  const pad = (depth: number) => " ".repeat(indent * depth);
  function list(part: Group, depth: number): string {
    const braced = part.braces === "braced";
    const inside = depth + Number(braced);
    const items = part.items.map((child) => render(child, inside));
    if (part.braces === "single" && items.length === 1) return items[0];
    let content: string;
    const gaps = part.gaps;
    if (gaps && gaps.length === items.length + 1) {
      content = gaps[0];
      for (let i = 0; i < items.length; i++) content += items[i] + gaps[i + 1];
    } else if (!isBody(part)) {
      content = items.length
        ? items.join(part.separator ?? ", ")
        : (part.empty ?? "");
    } else if (!items.length) content = "";
    else {
      const separator = "\n" + pad(inside);
      content = items.join(separator);
      content = braced
        ? separator + content + "\n" + pad(depth)
        : content + "\n";
    }
    return braced ? "{" + content + "}" : content;
  }
  function piece(part: Part, depth: number) {
    if (typeof part === "string") return part;
    if (part.tag === "field") return fieldText(part);
    if (part.tag === "input") return render(part.value, depth);
    return list(part, depth);
  }
  function render(block: Block, depth: number): string {
    return block.parts.map((part) => piece(part, depth)).join("");
  }
  return render(node, 0);
}

// A changed line is shown in context. Keep the two sources separate, so
// deletions and whitespace-only changes are inspectable too.
export function changedLines(before: string, after: string) {
  if (before === after) return { start: 0, oldEnd: 0, newEnd: 0 };
  const old = before.split("\n"),
    next = after.split("\n");
  let start = 0,
    tail = 0;
  while (
    start < old.length &&
    start < next.length &&
    old[start] === next[start]
  )
    start++;
  while (
    tail < Math.min(old.length, next.length) - start &&
    old[old.length - 1 - tail] === next[next.length - 1 - tail]
  )
    tail++;
  return { start, oldEnd: old.length - tail, newEnd: next.length - tail };
}
