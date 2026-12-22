type Change = { from: number; to: number; insert: string };

// The edits that turn one text into another, line by line, so that the caret,
// the scroll position and folded code stay where they are. Replaces everything
// when lines were added or removed.
export function lineChanges(before: string, after: string): Change[] {
  const old = before.split("\n");
  const next = after.split("\n");
  // The editor would read a lone carriage return as another line.
  if (old.length !== next.length || after.includes("\r"))
    return [{ from: 0, to: before.length, insert: after }];
  const changes: Change[] = [];
  let start = 0;
  old.forEach((line, i) => {
    const text = next[i];
    if (line !== text) {
      const shared = Math.min(line.length, text.length);
      let head = 0;
      while (head < shared && line[head] === text[head]) head++;
      let tail = 0;
      while (tail < shared - head && line.at(-1 - tail) === text.at(-1 - tail))
        tail++;
      changes.push({
        from: start + head,
        to: start + line.length - tail,
        insert: text.slice(head, text.length - tail),
      });
    }
    start += line.length + 1;
  });
  return changes;
}
