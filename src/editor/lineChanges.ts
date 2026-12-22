type Change = { from: number; to: number; insert: string };

// The edits that turn one text into another, so that the caret, the scroll
// position and folded code stay where they are. When lines were added or removed,
// one edit covers everything between the first and the last difference.
export function lineChanges(before: string, after: string): Change[] {
  const old = before.split("\n");
  const next = after.split("\n");
  // The editor would read a lone carriage return as another line.
  if (after.includes("\r"))
    return [{ from: 0, to: before.length, insert: after }];
  if (old.length !== next.length) return [difference(before, after)];
  const changes: Change[] = [];
  let start = 0;
  old.forEach((line, i) => {
    const text = next[i];
    if (line !== text) changes.push(difference(line, text, start));
    start += line.length + 1;
  });
  return changes;
}

// One edit without the start and end that both texts share.
function difference(before: string, after: string, offset = 0): Change {
  const shared = Math.min(before.length, after.length);
  let head = 0;
  while (head < shared && before[head] === after[head]) head++;
  let tail = 0;
  while (
    tail < shared - head &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  )
    tail++;
  return {
    from: offset + head,
    to: offset + before.length - tail,
    insert: after.slice(head, after.length - tail),
  };
}
