import { Marked, type Token, type Tokens } from "marked";
import markedFootnote from "marked-footnote";
import { splitFrontMatter } from "./frontMatter.ts";
import { escapeHtml, highlight } from "./highlight.ts";

// Markdown to HTML with GitHub's extensions. The result is not safe to show
// yet: document.ts sanitizes it and adds what needs a DOM.

type Alert = Tokens.Blockquote & { alert?: string };
const alertMarker = /^\[!(note|tip|important|warning|caution)\][ \t]*(?:\n|$)/i;

// A quote becomes an alert when its first line is only the marker and
// something follows. GitHub ignores the marker inside lists and other quotes.
function markAlerts(tokens: Token[]) {
  for (const token of tokens) {
    if (token.type !== "blockquote") continue;
    const quote = token as Alert;
    const first = quote.tokens[0];
    if (first?.type !== "paragraph" || !first.tokens) continue;
    const match = alertMarker.exec(first.raw);
    const inline = first.tokens[0];
    if (!match || inline?.type !== "text") continue;
    const rest = inline.raw.slice(match[0].length);
    const inlines = first.tokens.slice(rest ? 0 : 1);
    if (inlines[0]?.type === "br") inlines.shift();
    if (!inlines.length && quote.tokens.length < 2) continue;
    if (rest) inlines[0] = { ...inline, raw: rest, text: rest };
    quote.alert = match[1].toLowerCase();
    quote.tokens = [
      ...(inlines.length ? [{ ...first, tokens: inlines }] : []),
      ...quote.tokens.slice(1),
    ];
  }
}

// GitHub shows these tags as text instead of removing them.
const shownTags =
  /<(?=\/?(?:title|textarea|style|xmp|iframe|noembed|noframes|script|plaintext)\b)/gi;

const marked = new Marked({ gfm: true }, markedFootnote(), {
  hooks: {
    processAllTokens(tokens) {
      markAlerts(tokens);
      return tokens;
    },
  },
  renderer: {
    code({ text, lang }) {
      const language = lang?.match(/^[^\s{]+/)?.[0] ?? "";
      const code = text.replace(/\n$/, "");
      if (language === "math" && code.trim())
        return `<div class="math-display">$$${escapeHtml(code)}$$</div>\n`;
      if (language === "mermaid" && code.trim())
        return `<div class="diagram"><pre>${escapeHtml(code)}</pre></div>\n`;
      const colored = language && highlight(code, language);
      return colored
        ? `<div class="highlight"><pre>${colored}</pre></div>\n`
        : `<div class="snippet-clipboard-content"><pre><code>${escapeHtml(code)}\n</code></pre></div>\n`;
    },
    blockquote(token) {
      const { alert } = token as Alert;
      if (!alert) return false;
      const title = alert[0].toUpperCase() + alert.slice(1);
      return `<div class="markdown-alert markdown-alert-${alert}"><p class="markdown-alert-title">${title}</p>${this.parser.parse(token.tokens)}</div>\n`;
    },
    // Sanitizing removes every <input>, so document.ts puts the boxes in later.
    checkbox: ({ checked }) =>
      `<span class="${checked ? "task-done" : "task-open"}"></span> `,
    html: ({ text }) => text.replace(shownTags, "&lt;"),
  },
});

export function renderMarkdown(source: string) {
  const { table, body } = splitFrontMatter(source);
  return table + marked.parse(body, { async: false });
}

/** The end of a heading's address: "Hello, World" gives "hello-world". */
export const slug = (heading: string) =>
  heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
    .replaceAll(" ", "-");
