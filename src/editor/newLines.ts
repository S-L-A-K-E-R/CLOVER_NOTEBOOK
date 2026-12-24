// Tells the new lines in an edited block from those that were there before in
// another form. Lines belong together if they share most of their words.

// Above this many pairs of lines, a block counts as edited as a whole.
const maxPairs = 10_000;

const wordsOf = (line: string) => line.match(/\w+|[^\s\w]/g) ?? [];

// From 0 to 1: how many of their words two lines have in common.
function likeness(a: string[], b: string[]) {
  if (!a.length && !b.length) return 1;
  const left = new Map<string, number>();
  for (const word of a) left.set(word, (left.get(word) ?? 0) + 1);
  let shared = 0;
  for (const word of b) {
    const count = left.get(word) ?? 0;
    if (count) shared++;
    left.set(word, count - 1);
  }
  return (2 * shared) / (a.length + b.length);
}

// For each line after an edit, whether it is new. Pairs up as many similar lines
// as possible without changing their order.
export function newLines(before: string[], after: string[]): boolean[] {
  if (before.length * after.length > maxPairs) return after.map(() => false);
  const old = before.map(wordsOf);
  const next = after.map(wordsOf);
  // best[i][j] is the likeness that the lines from i and j on can reach.
  const best = Array.from({ length: old.length + 1 }, () =>
    new Array<number>(next.length + 1).fill(0),
  );
  const pair = old.map((a) =>
    next.map((b) => {
      const like = likeness(a, b);
      return like > 0.5 ? like : 0;
    }),
  );
  for (let i = old.length - 1; i >= 0; i--)
    for (let j = next.length - 1; j >= 0; j--)
      best[i][j] = Math.max(
        best[i + 1][j],
        best[i][j + 1],
        pair[i][j] && pair[i][j] + best[i + 1][j + 1],
      );
  const isNew = after.map(() => true);
  let [i, j] = [0, 0];
  while (i < old.length && j < next.length)
    if (pair[i][j] && best[i][j] === pair[i][j] + best[i + 1][j + 1]) {
      isNew[j] = false;
      i++;
      j++;
    } else if (best[i][j] === best[i + 1][j]) i++;
    else j++;
  // Lines without a match were replaced by others, not only removed.
  return isNew.every(Boolean) ? after.map(() => false) : isNew;
}
