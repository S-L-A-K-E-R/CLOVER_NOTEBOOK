// Ctrl+click and Shift+click selection, shared by the Explorer and the tabs.

export type Selection = {
  ids: Set<string>;
  // Where a Shift range starts, and what was selected before the range.
  anchor?: { id: string; base: Set<string> };
};

// Toggles one item or, with `range`, selects from the anchor to it. `visible`
// lists the items in the order on screen.
export function toggleItem(
  { ids, anchor }: Selection,
  visible: string[],
  id: string,
  range: boolean,
): Selection {
  const start = range && anchor ? visible.indexOf(anchor.id) : -1;
  if (anchor && start !== -1) {
    // Rebuild the range from its original selection so it can also shrink.
    const end = visible.indexOf(id);
    const between = visible.slice(
      Math.min(start, end),
      Math.max(start, end) + 1,
    );
    return { ids: new Set([...anchor.base, ...between]), anchor };
  }
  const next = new Set(ids);
  if (!next.delete(id)) next.add(id);
  return { ids: next, anchor: next.has(id) ? { id, base: next } : undefined };
}
