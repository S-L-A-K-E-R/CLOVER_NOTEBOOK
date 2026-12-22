import { escapeHtml } from "./highlight.ts";

// The settings between two --- lines at the top of a file. GitHub shows them as
// a table. This reads the simple YAML that people write there.

type Value = string | string[];

function scalar(text: string) {
  const quoted = /^(["'])(.*)\1$/.exec(text);
  return quoted ? quoted[2] : text.replace(/\s+#.*$/, "");
}

function parse(yaml: string) {
  const entries: [string, Value][] = [];
  for (const line of yaml.split("\n")) {
    if (!line.trim() || line.startsWith("#")) continue;
    const item = /^\s*-\s+(.*)$/.exec(line);
    const last = entries.at(-1);
    if (item && last && !/^[^"'].*:\s/.test(item[1])) {
      if (last[1] === "") last[1] = [];
      if (!Array.isArray(last[1])) return;
      last[1].push(scalar(item[1].trim()));
      continue;
    }
    const pair = /^([\w][\w .-]*):(?:\s+(.*))?$/.exec(line);
    if (!pair) return;
    const value = (pair[2] ?? "").trim();
    // Nested or multi-line values are beyond what this reads.
    if (/^[|>{&*!]/.test(value)) return;
    const list = /^\[(.*)\]$/.exec(value);
    entries.push([
      pair[1],
      list
        ? list[1]
            .split(",")
            .map((part) => scalar(part.trim()))
            .filter(Boolean)
        : scalar(value),
    ]);
  }
  return entries;
}

const cell = (value: Value): string =>
  Array.isArray(value)
    ? `<table><tbody><tr>${value.map((v) => `<td><div>${escapeHtml(v)}</div></td>`).join("")}</tr></tbody></table>`
    : escapeHtml(value);

/** Separates the front matter, as HTML, from the Markdown below it. */
export function splitFrontMatter(source: string): {
  table: string;
  body: string;
} {
  const match = /^---[ \t]*\n([^]*?)\n---[ \t]*(?:\n|$)/.exec(source);
  const entries = match && parse(match[1]);
  if (!match || (entries && !entries.length))
    return { table: "", body: source };
  const body = source.slice(match[0].length);
  // Show what this can't read as YAML instead of hiding it.
  if (!entries)
    return { table: "", body: `\`\`\`yaml\n${match[1]}\n\`\`\`\n${body}` };
  const rows = entries.map(
    ([key, value]) =>
      `<tr><th>${escapeHtml(key)}</th><td>${cell(value)}</td></tr>`,
  );
  return { table: `<table><tbody>${rows.join("")}</tbody></table>`, body };
}
