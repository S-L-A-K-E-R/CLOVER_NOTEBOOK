import { Change, diff } from "@codemirror/merge";
import { matchItems } from "../matchItems.ts";

// Finds the differences between two texts for @codemirror/merge. By itself it
// compares character by character and gives up on a long file with many small
// edits, which then looks changed as a whole. Compare the lines first, as Git
// does, and the characters only inside lines that changed.
export function compareText(before: string, after: string): Change[] {
  const old = before.split("\n");
  const next = after.split("\n");
  const match = matchItems(old, next);
  const changes: Change[] = [];
  let [i, j] = [0, 0];
  let [from, to] = [0, 0];
  const skip = (lines: string[], start: number, end: number) => {
    let length = 0;
    for (let at = start; at < end; at++) length += lines[at].length + 1;
    return length;
  };
  while (i < old.length || j < next.length) {
    if (i < old.length && match[i] === j) {
      from += old[i++].length + 1;
      to += next[j++].length + 1;
      continue;
    }
    let endOld = i;
    while (endOld < old.length && match[endOld] < 0) endOld++;
    const endNext = endOld < old.length ? match[endOld] : next.length;
    const fromEnd = from + skip(old, i, endOld);
    const toEnd = to + skip(next, j, endNext);
    changes.push(
      ...compareBlock(
        before,
        after,
        [from, fromEnd, to, toEnd],
        i < endOld && j < endNext,
      ),
    );
    [i, j, from, to] = [endOld, endNext, fromEnd, toEnd];
  }
  return changes;
}

// Positions include the line break after each line, also after the last line of
// a text, where there is none.
function compareBlock(
  before: string,
  after: string,
  [fromA, toA, fromB, toB]: [number, number, number, number],
  edited: boolean,
) {
  if (edited)
    return diff(before.slice(fromA, toA - 1), after.slice(fromB, toB - 1), {
      scanLimit: 500,
    }).map(
      (change) =>
        new Change(
          change.fromA + fromA,
          change.toA + fromA,
          change.fromB + fromB,
          change.toB + fromB,
        ),
    );
  // Lines at the very end come with the line break before them instead.
  const last = toA > before.length || toB > after.length ? 1 : 0;
  return [new Change(fromA - last, toA - last, fromB - last, toB - last)];
}
