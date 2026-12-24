import { formatNumber, plural, t } from "../i18n/translate.ts";
import { escapeHtml, highlightParts } from "../markdown/highlight.ts";
import { asciiClover, shade } from "./asciiClover.ts";
import type { Plan, Row, Segment } from "./pages.ts";
import type { Block, Section } from "./sections.ts";

// Turns the pages of a plan into HTML for sheet.css. Each page is made on its
// own, so that a preview only needs the ones on screen.

export type Titles = {
  title: string;
  subtitle: string;
  date: string;
  // The brand's logos as SVG.
  mark: string;
  logo: string;
};

type Part = [text: string, name: string];
const colored = new WeakMap<Block, Part[][]>();

// The colored parts of each line.
function partsOf(block: Block) {
  let lines = colored.get(block);
  if (lines) return lines;
  const found: Part[][] = [[]];
  const known =
    block.kind === "code" &&
    highlightParts(block.lines.join("\n"), block.language, (text, name) =>
      text.split("\n").forEach((piece, i) => {
        if (i) found.push([]);
        if (piece) found.at(-1)!.push([piece, name]);
      }),
    );
  lines = known ? found : block.lines.map((line): Part[] => [[line, ""]]);
  colored.set(block, lines);
  return lines;
}

function lineHtml(parts: Part[], from: number, to: number) {
  let html = "";
  let at = 0;
  for (const [text, name] of parts) {
    const piece = escapeHtml(
      text.slice(Math.max(0, from - at), Math.max(0, to - at)),
    );
    at += text.length;
    if (piece) html += name ? `<span class="${name}">${piece}</span>` : piece;
    if (at >= to) break;
  }
  return html;
}

function rowHtml(section: Section, row: Row, numbered: boolean) {
  const block = section.blocks[row.block];
  if (row.kind === "gap") return `<div class="row"></div>`;
  if (row.kind === "label")
    return `<div class="row label">${escapeHtml(block.label!)}</div>`;
  // Not part of the text, so that copied code has no numbers in it.
  const number =
    numbered && block.kind === "code"
      ? `<i data-number="${row.from ? "" : row.line + 1}"></i>`
      : "";
  const indent = row.indent ? ` style="margin-left:${row.indent}ch"` : "";
  const code = lineHtml(partsOf(block)[row.line] ?? [], row.from, row.to);
  return `<div class="row ${block.kind}">${number}<code${indent}>${code}</code></div>`;
}

const dots =
  '<svg class="dots" viewBox="0 0 56 14"><circle cx="7" cy="7" r="6.6"/><circle cx="28" cy="7" r="6.6"/><circle cx="49" cy="7" r="6.6"/></svg>';

const lineCount = (count: number) =>
  plural(count, "{count} line", "{count} lines", {
    count: formatNumber(count),
  });

function segmentHtml(plan: Plan, segment: Segment) {
  const { layout, options } = plan;
  const section = plan.sections[segment.section];
  const slash = section.name.lastIndexOf("/") + 1;
  const name = options.fileNames
    ? `<span class="path">${escapeHtml(section.name.slice(0, slash))}<b>${escapeHtml(
        section.name.slice(slash),
      )}</b></span><span class="detail">${
        segment.first ? lineCount(section.lineCount) : t("continued")
      }</span>`
    : "";
  const title = layout.titleHeight
    ? `<div class="name">${
        options.design === "window" ? dots : ""
      }${name}</div>`
    : "";
  return `<div class="file"${
    segment.first ? ` id="file-${segment.section}"` : ""
  } style="height:${segment.height}pt;--numbers:${
    layout.numberWidths[segment.section]
  }pt">${title}<div class="code-lines">${segment.rows
    .map((row) => rowHtml(section, row, options.lineNumbers))
    .join("")}</div></div>`;
}

function cloverHtml() {
  return `<pre class="ascii" aria-hidden="true">${asciiClover()
    .map((line) => {
      let html = "";
      let open = -1;
      for (const brightness of line) {
        const tone = Math.ceil(brightness / 3);
        if (tone !== open) {
          html += `${open < 0 ? "" : "</span>"}<span class="tone-${tone}">`;
          open = tone;
        }
        html += shade(brightness);
      }
      return html + "</span>";
    })
    .join("\n")}</pre>`;
}

function titleHtml(plan: Plan, titles: Titles) {
  const { design, author, colors } = plan.options;
  const lines = plan.sections.reduce((sum, s) => sum + s.lineCount, 0);
  const { length } = plan.sections;
  const files = plural(length, "{count} file", "{count} files", {
    count: formatNumber(length),
  });
  const facts = `${files} · ${lineCount(lines)}`;
  const text = `<h1>${escapeHtml(titles.title)}</h1>${
    titles.subtitle
      ? `<p class="subtitle">${escapeHtml(titles.subtitle)}</p>`
      : ""
  }<p class="facts">${author ? `<b>${escapeHtml(author)}</b>` : ""}<span>${escapeHtml(
    titles.date,
  )}</span><span>${facts}</span></p>`;
  if (design === "clover")
    return `${cloverHtml()}<div class="words">${text}</div>${
      colors === "mono" ? "" : `<div class="logo">${titles.logo}</div>`
    }`;
  if (design === "window")
    return `<div class="file"><div class="name">${dots}</div><div class="words">${text}</div></div>`;
  return `<div class="words">${text}</div>`;
}

export function pageHtml(plan: Plan, index: number, titles: Titles) {
  const { options, layout } = plan;
  const page = plan.pages[index];
  let body: string;
  if (page.kind === "title") body = titleHtml(plan, titles);
  else if (page.kind === "contents")
    body = `${
      plan.pages[index - 1]?.kind === "contents"
        ? ""
        : `<h2>${escapeHtml(t("Contents"))}</h2>`
    }${page.sections
      .map(
        (i) =>
          `<a href="#file-${i}"><span>${escapeHtml(
            plan.sections[i].name,
          )}</span><i></i><b>${plan.starts[i] + 1}</b></a>`,
      )
      .join("")}`;
  else body = page.segments.map((s) => segmentHtml(plan, s)).join("");
  const header =
    options.header && page.kind !== "title"
      ? `<header>${
          options.design === "clover" && options.colors !== "mono"
            ? titles.mark
            : ""
        }<span>${escapeHtml(titles.title)}</span><span>${escapeHtml(
          titles.date,
        )}</span></header>`
      : "";
  const footer =
    options.pageNumbers && page.kind !== "title"
      ? `<footer><b>${index + 1}</b> / ${plan.pages.length}</footer>`
      : "";
  const classes = [
    "sheet",
    page.kind + "-page",
    ...(options.landscape ? ["landscape"] : []),
    "design-" + options.design,
    "colors-" + options.colors,
    ...(options.border ? ["bordered"] : []),
  ];
  return `<section class="${classes.join(" ")}" style="width:${layout.width}pt;height:${page.height}pt;--size:${options.textSize}pt;--line:${layout.lineHeight}pt;--name:${layout.titleHeight}pt;--pad:${layout.padding.y}pt ${layout.padding.x}pt">${header}<main>${body}</main>${footer}</section>`;
}
