import { useContext, useLayoutEffect, useRef } from "react";
import darkCss from "github-markdown-css/github-markdown-dark.css?inline";
import lightCss from "github-markdown-css/github-markdown-light.css?inline";
import type { OutlineHeading } from "../editor/outline";
import { drawDiagrams } from "../markdown/diagrams";
import { anchor, markdownDocument } from "../markdown/document";
import { workspaceImages } from "../markdown/images";
import { fileLink, linkedFile } from "../markdown/links";
import { renderMarkdown } from "../markdown/render";
import { contrast } from "../theme";
import type { FileViewProps } from "./fileViews";
import type { Location } from "./Sidebar";
import pageCss from "./markdownPage.css?inline";
import "./markdownPreview.css";
import { ThemePalette } from "./useTheme";
import { t } from "../i18n/translate";

// Loaded with the first formula, and then ready for the next page at once.
let formulas: typeof import("../markdown/formulas") | undefined;

async function drawMath(root: ShadowRoot, signal: AbortSignal) {
  const found = root.querySelectorAll(".math-inline, .math-display");
  if (!found.length) return;
  try {
    // Without waiting when possible, so that the page keeps its height.
    formulas ??= await import("../markdown/formulas");
  } catch {
    // They stay readable as text.
    for (const formula of found)
      formula.setAttribute(
        "title",
        t(
          "Clover could not load what draws formulas. Check your connection and reload the page.",
        ),
      );
    return;
  }
  if (signal.aborted) return;
  root.adoptedStyleSheets = [formulas.formulaStyles()];
  formulas.drawFormulas(found);
}

// Where each file was scrolled to, for coming back to its tab.
const scrolled = new Map<string, number>();
// The heading to show once the file that a link leads to has opened.
let arriving: { id: string; hash: string } | undefined;
// The last heading asked for, so that coming back to a tab doesn't go there again.
let reached: Location | undefined;

function findHeading(root: ShadowRoot, { text, repeat }: OutlineHeading) {
  // The outline leaves out headings in quotes and lists.
  const same = [...root.querySelectorAll(".heading-element")].filter(
    (heading) =>
      !heading.closest("blockquote, li, .markdown-alert") &&
      heading.textContent.replace(/\s+/g, " ").trim() === text,
  );
  return same[repeat] ?? same[0];
}

export default function MarkdownPreview({
  file,
  files,
  open,
  showText,
  target,
}: FileViewProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const palette = useContext(ThemePalette);
  const dark =
    contrast(palette.bg, "#ffffff") > contrast(palette.bg, "#000000");

  const show = (hash: string) => {
    const target = anchor(host.current!.shadowRoot!, hash);
    // A heading's address is on the link beside it.
    (target?.closest(".markdown-heading") ?? target)?.scrollIntoView();
  };

  // A shadow root keeps Clover's own styles out of the page and GitHub's in.
  useLayoutEffect(() => {
    const root =
      host.current!.shadowRoot ?? host.current!.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = (dark ? darkCss : lightCss) + pageCss;
    const article = document.createElement("article");
    article.className = "markdown-body";
    const images = workspaceImages(files);
    article.append(
      markdownDocument(renderMarkdown(file.source), file.name, {
        find: images.find,
        dark,
      }),
    );
    for (const element of article.querySelectorAll("a[href]")) {
      const link = fileLink(element.getAttribute("href")!, file.name);
      if (link && !linkedFile(link, files))
        element.setAttribute(
          "title",
          t("{path} is not in this workspace.", { path: link.path }),
        );
    }
    article.dir = "auto";
    root.replaceChildren(style, article);
    const leaving = new AbortController();
    void drawMath(root, leaving.signal);
    void drawDiagrams(root.querySelectorAll(".diagram"), dark, leaving.signal);
    return () => {
      leaving.abort();
      images.release();
    };
  }, [file.source, file.name, files, dark]);

  useLayoutEffect(() => {
    const element = scroller.current!;
    if (arriving?.id === file.id) show(arriving.hash);
    else element.scrollTop = scrolled.get(file.id) ?? 0;
    arriving = undefined;
  }, [file.id]);

  useLayoutEffect(() => {
    if (!target?.heading || target === reached) return;
    reached = target;
    const heading = findHeading(host.current!.shadowRoot!, target.heading);
    if (heading) heading.scrollIntoView();
    // One that is drawn differently, such as a formula, is found in the text.
    else showText(target.line);
  }, [target]);

  function follow(event: React.MouseEvent) {
    // React only sees the host. The path also holds what was clicked inside.
    const inside = event.nativeEvent
      .composedPath()
      .filter((target) => target instanceof Element);
    const button = inside.find((element) => element.matches(".copy-code"));
    if (button) {
      const code = button
        .closest("div[class]:has(> pre)")!
        .querySelector(":scope > pre")!;
      void navigator.clipboard
        .writeText(code.textContent.replace(/\n$/, ""))
        .then(() => {
          button.classList.add("done");
          setTimeout(() => button.classList.remove("done"), 2000);
        })
        .catch(() => {
          button.setAttribute(
            "title",
            t("The browser blocked copying. Select the code and press Ctrl+C."),
          );
        });
      return;
    }
    const href = inside
      .find((element) => element.matches("a[href]"))
      ?.getAttribute("href");
    const link = href != null && fileLink(href, file.name);
    // The browser opens other sites. It would look for a workspace file on
    // Clover's own site, so those always open here.
    if (!link) return;
    event.preventDefault();
    if (link.path === file.name) return show(link.hash);
    const doc = linkedFile(link, files);
    if (!doc) return;
    if (link.hash && !link.line) arriving = { id: doc.id, hash: link.hash };
    open({ doc, line: link.line });
  }

  return (
    <div
      ref={scroller}
      className="markdown-preview"
      role="region"
      aria-label={t("Preview of {name}", { name: file.name })}
      tabIndex={0}
      style={{ colorScheme: dark ? "dark" : "light" }}
      data-scheme={dark ? "dark" : "light"}
      onScroll={(event) => scrolled.set(file.id, event.currentTarget.scrollTop)}
      onClick={follow}
      onAuxClick={follow}
    >
      <div ref={host} />
    </div>
  );
}
