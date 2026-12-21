export type Paste = { lines: string[]; draft: string; finalNewline: boolean };

// Model the native selection replacement before splitting. A complete line
// always includes its terminator. The remaining text is never submitted.
export function previewPaste(
  text: string,
  line: string,
  start: number,
  end: number,
): Paste | undefined {
  if (!/[\r\n]/.test(text)) return;
  const normalized = text.replace(/\r\n?/g, "\n");
  const lines = (line.slice(0, start) + normalized + line.slice(end)).split(
    "\n",
  );
  const draft = lines.pop()!;
  return { lines, draft, finalNewline: normalized.endsWith("\n") };
}
