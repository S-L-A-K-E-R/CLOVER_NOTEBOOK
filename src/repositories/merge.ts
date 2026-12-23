import { docFromBytes } from "../contents.ts";
import { MAX_FILE, type Cell, type Doc } from "../model.ts";
import { withCells } from "../workspace.ts";
import { writeConflict } from "./conflicts.ts";

// Three-way merge inside a file. Changes in different places are combined. Where
// both sides changed the same lines, both versions are kept for the user.

// More differing lines than this are compared as one block. It bounds the time
// and memory of a comparison.
const maxDistance = 2000;

// For each item of `a`, the index of the same item in `b`, or -1. Myers'
// algorithm, which finds the fewest differences.
function matchItems(a: string[], b: string[]) {
  const match = new Int32Array(a.length).fill(-1);
  let start = 0;
  let endA = a.length;
  let endB = b.length;
  while (start < endA && start < endB && a[start] === b[start])
    match[start] = start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1])
    match[--endA] = --endB;
  const width = endA - start;
  const height = endB - start;
  const limit = Math.min(width + height, maxDistance);
  // How far each diagonal got, for every number of differences so far.
  const history: Int32Array[] = [];
  let reach = new Int32Array(2 * limit + 3);
  const middle = limit + 1;
  for (let distance = 0; distance <= limit; distance++) {
    history.push(reach.slice(middle - distance - 1, middle + distance + 2));
    for (let k = -distance; k <= distance; k += 2) {
      let x =
        k === -distance ||
        (k !== distance && reach[middle + k - 1] < reach[middle + k + 1])
          ? reach[middle + k + 1]
          : reach[middle + k - 1] + 1;
      while (x < width && x - k < height && a[start + x] === b[start + x - k])
        x++;
      reach[middle + k] = x;
      if (x < width || x - k < height) continue;
      // Both ends are reached. Walk back and note the items they share.
      for (let y = x - k, d = distance; d >= 0; d--) {
        const before = history[d];
        const at = (diagonal: number) => before[diagonal + d + 1];
        const diagonal = x - y;
        const previous =
          diagonal === -d ||
          (diagonal !== d && at(diagonal - 1) < at(diagonal + 1))
            ? diagonal + 1
            : diagonal - 1;
        const fromX = d ? at(previous) : 0;
        const fromY = d ? fromX - previous : 0;
        while (x > fromX && y > fromY && a[start + x - 1] === b[start + y - 1])
          match[start + --x] = start + --y;
        x = fromX;
        y = fromY;
      }
      return match;
    }
  }
  return match;
}

type Range = [from: number, to: number];
type Chunk = {
  take: "mine" | "theirs" | "conflict";
  base: Range;
  mine: Range;
  theirs: Range;
};

export function mergeItems(base: string[], mine: string[], theirs: string[]) {
  const inMine = matchItems(base, mine);
  const inTheirs = matchItems(base, theirs);
  const chunks: Chunk[] = [];
  const same = (a: string[], [i, iEnd]: Range, b: string[], [j, jEnd]: Range) =>
    iEnd - i === jEnd - j &&
    a.slice(i, iEnd).every((item, n) => item === b[j + n]);
  let [i, m, t] = [0, 0, 0];
  while (i < base.length || m < mine.length || t < theirs.length) {
    // Items that nobody changed.
    let n = 0;
    while (
      i + n < base.length &&
      inMine[i + n] === m + n &&
      inTheirs[i + n] === t + n
    )
      n++;
    // Then everything up to the next item that all three share.
    let next = i;
    if (!n)
      while (next < base.length && (inMine[next] < 0 || inTheirs[next] < 0))
        next++;
    const end = next === base.length;
    const chunk = {
      base: [i, n ? i + n : next] as Range,
      mine: [m, n ? m + n : end ? mine.length : inMine[next]] as Range,
      theirs: [t, n ? t + n : end ? theirs.length : inTheirs[next]] as Range,
    };
    chunks.push({
      ...chunk,
      take:
        n ||
        same(theirs, chunk.theirs, base, chunk.base) ||
        same(theirs, chunk.theirs, mine, chunk.mine)
          ? "mine"
          : same(mine, chunk.mine, base, chunk.base)
            ? "theirs"
            : "conflict",
    });
    i = chunk.base[1];
    m = chunk.mine[1];
    t = chunk.theirs[1];
  }
  return chunks;
}

export function mergeText(base: string, mine: string, theirs: string) {
  const [a, b, c] = [base, mine, theirs].map((text) => text.split("\n"));
  const lines: string[] = [];
  for (const chunk of mergeItems(a, b, c)) {
    let ours = b.slice(...chunk.mine);
    let other = c.slice(...chunk.theirs);
    if (chunk.take !== "conflict") {
      lines.push(...(chunk.take === "mine" ? ours : other));
      continue;
    }
    // Lines at the edges that both sides have need no choice.
    const shared = Math.min(ours.length, other.length);
    let head = 0;
    while (head < shared && ours[head] === other[head]) head++;
    let tail = 0;
    while (tail < shared - head && ours.at(-1 - tail) === other.at(-1 - tail))
      tail++;
    const after = ours.slice(ours.length - tail);
    lines.push(...ours.slice(0, head));
    ours = ours.slice(head, ours.length - tail);
    other = other.slice(head, other.length - tail);
    lines.push(...writeConflict(ours, other), ...after);
  }
  return lines.join("\n");
}

// Cells that nobody touched keep their ids and outputs.
function mergeCells(base: Cell[], mine: Cell[], theirs: Cell[]) {
  const code = (cells: Cell[]) =>
    cells.map(({ kind, source }) => kind + "\n" + source);
  const cells: Cell[] = [];
  for (const chunk of mergeItems(code(base), code(mine), code(theirs))) {
    const ours = mine.slice(...chunk.mine);
    const other = theirs.slice(...chunk.theirs);
    if (chunk.take === "mine") cells.push(...ours);
    else if (chunk.take === "theirs")
      cells.push(...other.map((cell) => ({ ...cell, output: undefined })));
    else {
      const before = base.slice(...chunk.base);
      // It is only clear which cells belong together if none was added or removed.
      if (
        ours.length !== other.length ||
        ours.length !== before.length ||
        ours.some(
          ({ kind }, i) => kind !== other[i].kind || kind !== before[i].kind,
        )
      )
        return;
      cells.push(
        ...ours.map((cell, i) => {
          const source = mergeText(
            before[i].source,
            cell.source,
            other[i].source,
          );
          return source === cell.source
            ? cell
            : { ...cell, source, output: undefined };
        }),
      );
    }
  }
  return cells;
}

// Nothing if the two versions can't be combined in one file, such as pictures.
export function mergeDoc(
  mine: Doc,
  baseBytes: Uint8Array | undefined,
  theirBytes: Uint8Array,
): Doc | undefined {
  const theirs = docFromBytes(mine.name, theirBytes);
  const base = baseBytes && docFromBytes(mine.name, baseBytes);
  const all = base ? [mine, theirs, base] : [mine, theirs];
  if (all.some((doc) => doc.bytes)) return;
  if (all.every((doc) => doc.cells)) {
    const cells = mergeCells(base?.cells ?? [], mine.cells!, theirs.cells!);
    if (!cells) return;
    return {
      ...withCells(mine, cells),
      executionMode:
        mine.executionMode === base?.executionMode
          ? theirs.executionMode
          : mine.executionMode,
    };
  }
  if (all.some((doc) => doc.cells)) return;
  const source = mergeText(base?.source ?? "", mine.source, theirs.source);
  if (new TextEncoder().encode(source).length > MAX_FILE) return;
  const sameFormat =
    JSON.stringify(mine.format) === JSON.stringify(base?.format);
  return { ...mine, source, format: sameFormat ? theirs.format : mine.format };
}
