import { pageSize } from "./board.ts";
import { ensureIOHeader } from "./document.ts";
import {
  add,
  available,
  connect,
  discard,
  indexDraft,
  move,
  setInput,
  type Draft,
} from "./edit.ts";
import {
  bodies,
  contains,
  isBody,
  isValue,
  named,
  type Block,
  type Group,
  type Index,
} from "./model.ts";
import {
  callFor,
  createBlock,
  reference,
  toolsFor,
  type Tool,
} from "./palette.ts";

export type Selection = { scope: string; selected: string; page: number };
export type Frame = Selection & { draft: Draft };
export type Choice = { tool: Tool; binding?: string };

export function location(draft: Draft, index: Index, id: string): Selection {
  let current = index.nodes.get(id);
  while (current) {
    const list = index.listOf.get(current.id);
    if (list && isBody(list))
      return {
        scope: list.id,
        selected: id,
        page: Math.floor(list.items.indexOf(current) / pageSize),
      };
    const free = draft.loose.find((item) => item.node.id === current!.id);
    if (free) return { scope: free.scope, selected: id, page: 0 };
    current = index.owner.get(current.id);
  }
  return {
    scope: bodies(draft.program)[0].id,
    selected: draft.program.id,
    page: 0,
  };
}

export function start(program: Block, line?: number): Frame {
  const draft = { program, loose: [] };
  const index = indexDraft(draft);
  const root = bodies(program)[0];
  const main = root.items.find(
    (node) => node.kind === "Function" && named(node) === "main",
  );
  if (line !== undefined) {
    const candidates = [...index.nodes.values()].filter(
      (node) =>
        node.line &&
        node.line <= line &&
        !isValue(node) &&
        node.kind !== "Parameter",
    );
    const chosen = candidates.at(-1);
    if (chosen) {
      if (chosen.kind === "Function")
        return {
          draft,
          scope: bodies(chosen)[0].id,
          selected: chosen.id,
          page: 0,
        };
      return { draft, ...location(draft, index, chosen.id) };
    }
  }
  const owner = main ?? program;
  return { draft, scope: bodies(owner)[0].id, selected: owner.id, page: 0 };
}

// When a value is selected, insert just after its enclosing statement. Keep
// the common final return at the end even when that return is selected.
export function insertion(index: Index, scope: Group, selected: string) {
  let at = scope.items.length;
  for (
    let id: string | undefined = selected;
    id;
    id = index.owner.get(id)?.id
  ) {
    if (index.listOf.get(id) === scope) {
      at = scope.items.findIndex((n) => n.id === id) + 1;
      break;
    }
  }
  if (scope.items[at - 1]?.kind === "Return") at--;
  return at;
}

export function choices(
  index: Index,
  scope: Group,
  at: number,
  socket?: string,
) {
  // At the end of a group there isn't a following statement to look up.
  // Use the last one and include the declaration it just introduced.
  const owner = index.owner.get(scope.id)!;
  const last = scope.items[at - 1];
  const anchor = scope.items[at] ?? last;
  // Inside an initializer only earlier names are valid. A disconnected
  // block has no parent yet, so use the names at the insertion point.
  let parent = socket;
  while (parent && index.owner.has(parent))
    parent = index.owner.get(parent)!.id;
  const connected = parent && index.nodes.get(parent)?.kind === "Program";
  const names = available(index, connected ? socket! : (anchor ?? owner).id);
  if (!connected && !anchor && (owner.kind === "For" || owner.kind === "Range"))
    names.set(named(owner), owner);
  if (!connected && !anchor && owner.kind === "Function") {
    names.set(named(owner), owner);
    for (const part of owner.parts)
      if (
        typeof part !== "string" &&
        part.tag === "group" &&
        part.role === "parameters"
      )
        for (const p of part.items) names.set(named(p), p);
  }
  if (
    !connected &&
    last &&
    at === scope.items.length &&
    ["Variable", "Array", "Function", "Define"].includes(last.kind)
  )
    names.set(named(last), last);
  const variables: Block[] = [],
    functions: Block[] = [];
  for (const [name, node] of names) {
    if (!name) continue;
    if (node.kind === "Function") {
      if (name !== "main") functions.push(node);
    } else variables.push(node);
  }
  return { variables, functions };
}

// Only accept choices from the current palette. A drop from another app or
// a previous document cannot smuggle text or serialized nodes into a draft.
export function placeBlock(
  frame: Frame,
  index: Index,
  choice: Choice,
  cpp: boolean,
  socket?: string,
  at?: number,
): Frame {
  const scope = index.lists.get(frame.scope)!;
  const { tool, binding } = choice;
  if (
    !toolsFor(
      scope.role === "file",
      cpp,
      index.owner.get(scope.id)?.kind === "Record",
    ).some((s) => s.tools.includes(tool))
  )
    throw Error("Choose a block from this palette.");
  const pos = at ?? insertion(index, scope, frame.selected);
  const { variables, functions } = choices(index, scope, pos, socket);
  const bound =
    binding && [...variables, ...functions].find((node) => node.id === binding);
  if (binding && !bound) throw Error("Choose a name from this board.");
  const variable = variables.find((node) =>
    ["Variable", "Parameter", "For", "Range"].includes(node.kind),
  );
  const target =
    tool === "Lookup" || tool === "For each"
      ? variables.find((node) => node.kind === "Array")
      : variable;
  const fn = bound || functions[0];
  let draft = frame.draft;
  let name = target ? named(target) : tool === "Print number" ? "0" : "value";
  let before = pos;
  if (!target && tool === "For each") {
    const array = createBlock("Array", index);
    draft = add(draft, scope.id, array, before++);
    name = named(array);
  }
  if (!target && ["Assign", "Change", "Read number"].includes(tool)) {
    const declaration = createBlock("Variable", index);
    draft = add(draft, scope.id, declaration, before++);
    name = named(declaration);
  }
  const node =
    bound && tool === "Reference"
      ? reference(named(bound))
      : fn && (tool === "Call" || tool === "Function result")
        ? callFor(fn, tool === "Function result")
        : createBlock(
            tool,
            index,
            name,
            cpp,
            index.owner.get(scope.id)?.kind === "Record",
          );
  if (isValue(node)) {
    if (socket) {
      if (bound) draft = connect(draft, bound.id, socket);
      else draft = setInput(draft, socket, node);
    } else {
      draft = { ...draft, loose: [...draft.loose, { node, scope: scope.id }] };
    }
    const selected =
      socket && (bound || index.lists.has(socket))
        ? index.owner.get(socket)!.id
        : node.id;
    return { ...frame, draft, selected };
  }
  if (socket) throw Error("Choose a value block for this input.");
  // A helper made from the file board should be callable from main in C.
  if (tool === "Function" && at === undefined) {
    const main = scope.items.findIndex(
      (n) => n.kind === "Function" && named(n) === "main",
    );
    if (main >= 0) before = Math.min(main, before);
  }
  draft = add(draft, scope.id, node, before);
  if (node.kind === "Print" || node.kind === "Read" || node.kind === "Stream")
    draft = ensureIOHeader(draft, cpp);
  const body = bodies(node)[0];
  if (["Function", "Namespace", "Record"].includes(node.kind))
    return { draft, scope: body.id, selected: node.id, page: 0 };
  return {
    ...frame,
    draft,
    selected: node.id,
    page: Math.floor(before / pageSize),
  };
}

export function wire(frame: Frame, index: Index, a: string, b: string): Frame {
  const [first, from] = a.split(":"),
    [second, to] = b.split(":");
  if (first === "input" || first === "before") {
    if (second === "value" || second === "next")
      return wire(frame, index, b, a);
  }
  if (first === "value" && second === "input") {
    const draft = connect(frame.draft, from, to);
    return { ...frame, draft, selected: index.owner.get(to)!.id };
  }
  if (first === "next" && second === "before") {
    if (from === to) throw Error("Connect two different steps.");
    const scope = index.lists.get(frame.scope)!;
    const source = scope.items.findIndex((n) => n.id === from);
    const target = scope.items.findIndex((n) => n.id === to);
    if ((source < 0 && index.owner.get(scope.id)?.id !== from) || target < 0)
      throw Error("Connect steps on this board.");
    const after =
      source < 0 ? frame.page * pageSize : source + (target < source ? 0 : 1);
    return {
      ...frame,
      draft: move(frame.draft, to, scope.id, after),
      selected: to,
      page: Math.floor(after / pageSize),
    };
  }
  throw Error("Connect an output to an input of the same kind.");
}

export function removeBlock(frame: Frame, index: Index, id: string): Frame {
  // Removing a board also removes its free expressions in the same undo
  // step. Otherwise a disconnected value could point to a missing board.
  const draft = discard(frame.draft, id);
  draft.loose = draft.loose.filter((item) => !contains(index, id, item.scope));
  const next = indexDraft(draft);
  const selected = index.owner.get(id)?.id ?? index.owner.get(frame.scope)!.id;
  const scope = next.lists.get(frame.scope);
  if (!scope) return { draft, ...location(draft, next, selected) };
  return {
    ...frame,
    draft,
    selected,
    page: Math.min(
      frame.page,
      Math.max(0, Math.ceil(scope.items.length / pageSize) - 1),
    ),
  };
}
