// More differing lines than this are compared as one block. It bounds the time
// and memory of a comparison.
const maxDistance = 2000;

// For each item of `a`, the index of the same item in `b`, or -1. Myers'
// algorithm, which finds the fewest differences.
export function matchItems(a: string[], b: string[]) {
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
