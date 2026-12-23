import githubCss from "github-markdown-css/github-markdown-light.css?inline";
import type { Doc } from "../model.ts";
import { basename } from "../paths.ts";
import pageCss from "../ui/markdownPage.css?inline";
import { dataUrl } from "./dataUrl.ts";
import { drawDiagrams } from "./diagrams.ts";
import { anchor, markdownDocument } from "./document.ts";
import { escapeHtml } from "./highlight.ts";
import { workspaceImages } from "./images.ts";
import { fileLink } from "./links.ts";
import paperCss from "./paper.css?inline";
import { renderMarkdown } from "./render.ts";
import screenCss from "./screen.css?inline";

// A Markdown file as one HTML document that looks like its preview and needs no
// other file. It is what Clover prints and what it downloads as a web page.
// Always in light colors, because it is made for paper and for other people.

// The document needs nothing else, so a browser must not run or load anything.
const policy =
  "default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'";

export const pageTitle = (file: Doc) =>
  basename(file.name).replace(/\.[^.]+$/, "");

// Links inside the page keep working. The ones to other files of the workspace
// lead nowhere from here, so only their text stays.
function settleLinks(article: Element, name: string) {
  for (const link of article.querySelectorAll("a[href]")) {
    const target = fileLink(link.getAttribute("href")!, name);
    if (!target) continue;
    const place =
      target.path === name && target.hash
        ? anchor(article, target.hash)
        : undefined;
    const id = place?.id || place?.getAttribute("name");
    if (id) link.setAttribute("href", "#" + encodeURIComponent(id));
    else link.replaceWith(...link.childNodes);
  }
}

// What only makes sense in Clover: buttons, and the links beside headings.
function removeControls(article: Element) {
  for (const button of article.querySelectorAll(".zeroclipboard-container"))
    button.remove();
  for (const link of article.querySelectorAll(".markdown-heading > .anchor")) {
    link.parentElement!.querySelector(".heading-element")!.id = link.id;
    link.remove();
  }
  // The sources that drawings replace.
  for (const source of article.querySelectorAll(
    ".diagram:not(.failed) > pre, .katex-mathml annotation",
  ))
    source.remove();
}

/** With `forPaper`, the page has its printed look on a screen too. */
export async function standalonePage(
  file: Doc,
  files: Doc[],
  { forPaper }: { forPaper: boolean },
) {
  const article = document.createElement("article");
  article.className = "markdown-body";
  const images = workspaceImages(files);
  try {
    article.append(
      markdownDocument(renderMarkdown(file.source), file.name, {
        find: images.find,
        dark: false,
      }),
    );
    await Promise.all(
      [...article.querySelectorAll("img")].map(async (image) => {
        image.src = await dataUrl(image.src);
      }),
    );
  } finally {
    images.release();
  }
  const formulas = article.querySelectorAll(".math-inline, .math-display");
  let formulaCss = "";
  if (formulas.length) {
    const math = await import("./formulas.ts");
    math.drawFormulas(formulas);
    formulaCss = await math.standaloneFormulaStyles();
  }
  await drawDiagrams(
    article.querySelectorAll(".diagram"),
    false,
    new AbortController().signal,
  );
  settleLinks(article, file.name);
  removeControls(article);
  // On paper, nobody can open what is folded.
  if (forPaper)
    for (const details of article.querySelectorAll("details"))
      details.open = true;
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(pageTitle(file))}</title>
<style>${githubCss}${pageCss}${formulaCss}</style>
<style media="screen">${screenCss}</style>
<style media="${forPaper ? "all" : "print"}">${paperCss}</style>
</head>
<body>
${article.outerHTML}
</body>
</html>
`;
}
