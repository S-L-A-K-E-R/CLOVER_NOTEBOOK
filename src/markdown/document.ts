import createDOMPurify from "dompurify";
import emoji from "./emoji.json" with { type: "json" };
import { fileLink } from "./links.ts";
import { markMath } from "./math.ts";
import { octicon, type Octicon } from "./octicons.ts";
import { slug } from "./render.ts";
import { t } from "../i18n/translate.ts";

// Turns rendered Markdown into safe page content, then finishes what needs a
// DOM: heading links, emoji, icons, checkboxes, images and copy buttons.

// What GitHub lets through, so a file never shows more here than it does there.
const allowedTags =
  "h1 h2 h3 h4 h5 h6 br b i strong em a pre code img tt div ins del sup sub p picture source ol ul li table thead tbody tfoot tr td th caption blockquote dl dt dd kbd q samp var hr ruby rt rp s strike summary details figure figcaption abbr bdo cite dfn mark small span time wbr section".split(
    " ",
  );
const allowedAttributes =
  "abbr align alt border cellpadding cellspacing cite class clear color colspan compact datetime dir headers height hspace id href lang longdesc media name nowrap open rel reversed rowspan rules scope span src srcset start summary title type valign value vspace width aria-label aria-describedby data-footnote-ref".split(
    " ",
  );
// GitHub drops classes. These are the ones render.ts writes.
const ownClass =
  /^(?:pl-[a-z\d]+|highlight|snippet-clipboard-content|markdown-alert(?:-[a-z]+)?|task-(?:done|open)|footnotes|sr-only|math-display|diagram)$/;

// The files' own ids must not collide with each other's or the page's.
const idPrefix = "user-content-";

const purifier = createDOMPurify(window);
purifier.addHook("uponSanitizeAttribute", (_, data) => {
  if (data.attrName === "class")
    data.attrValue = data.attrValue
      .split(/\s+/)
      .filter((name) => ownClass.test(name))
      .join(" ");
});
purifier.addHook("afterSanitizeAttributes", (element) => {
  // Without an address, the browser can't fetch an image before showImages
  // has decided where it comes from.
  for (const name of ["src", "srcset"]) {
    const value = element.getAttribute(name);
    if (value === null) continue;
    element.removeAttribute(name);
    element.setAttribute(`data-${name}`, value);
  }
});

const sanitize = (html: string) =>
  purifier.sanitize(html, {
    ALLOWED_TAGS: allowedTags,
    ALLOWED_ATTR: allowedAttributes,
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP:
      /^(?:(?:https?|mailto|ftp|irc|xmpp):|(?![a-z\d+.-]+:))/i,
    SANITIZE_DOM: false,
    RETURN_DOM_FRAGMENT: true,
  }) ?? document.createDocumentFragment();

function linkHeadings(root: DocumentFragment) {
  const seen = new Map<string, number>();
  for (const heading of root.querySelectorAll("h1, h2, h3, h4, h5, h6")) {
    if (heading.classList.contains("sr-only")) continue;
    const text = heading.textContent;
    const base = slug(text);
    const repeats = seen.get(base) ?? 0;
    seen.set(base, repeats + 1);
    const id = repeats ? `${base}-${repeats}` : base;
    const wrapper = document.createElement("div");
    wrapper.className = "markdown-heading";
    heading.classList.add("heading-element");
    heading.replaceWith(wrapper);
    const link = document.createElement("a");
    link.className = "anchor";
    link.id = id;
    link.href = `#${id}`;
    link.setAttribute(
      "aria-label",
      t("Permalink: {heading}", { heading: text.trim() }),
    );
    link.append(octicon("link", "octicon-link"));
    wrapper.append(heading, link);
  }
}

const names = new Map(Object.entries(emoji));
function replaceEmoji(root: DocumentFragment) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    if (
      !text.data.includes(":") ||
      text.parentElement?.closest("pre, code, tt, .math-inline, .math-display")
    )
      continue;
    text.data = text.data.replace(
      /:([a-z\d_+-]+):/g,
      (whole, name) => names.get(name) ?? whole,
    );
  }
}

function addIcons(root: DocumentFragment) {
  for (const title of root.querySelectorAll(
    ".markdown-alert > .markdown-alert-title",
  )) {
    const kind = title.textContent.toLowerCase() as Octicon;
    title.prepend(octicon(kind, "mr-2"));
  }
}

function addCheckboxes(root: DocumentFragment) {
  for (const mark of root.querySelectorAll(".task-done, .task-open")) {
    const done = mark.classList.contains("task-done");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "task-list-item-checkbox";
    box.disabled = true;
    // The attribute, because copying the page into place reads that.
    box.toggleAttribute("checked", done);
    box.setAttribute(
      "aria-label",
      done ? t("Completed task") : t("Incomplete task"),
    );
    const item = mark.closest("li");
    item?.classList.add("task-list-item");
    item?.parentElement?.classList.add("contains-task-list");
    mark.replaceWith(box);
  }
}

export type Images = {
  // The address of an image in the workspace, or undefined if it isn't there.
  find: (path: string) => string | undefined;
  dark: boolean;
};

function showImages(root: DocumentFragment, from: string, images: Images) {
  // A picture can hold one image for each color scheme.
  for (const picture of root.querySelectorAll("picture")) {
    const image = picture.querySelector("img");
    for (const source of picture.querySelectorAll("source")) {
      const wanted = /prefers-color-scheme:\s*(dark|light)/i.exec(
        source.getAttribute("media") ?? "",
      )?.[1];
      const address = source.dataset.srcset?.trim().split(/\s+/)[0];
      if (address && wanted?.toLowerCase() === (images.dark ? "dark" : "light"))
        image?.setAttribute("data-src", address);
      source.remove();
    }
  }
  for (const image of root.querySelectorAll("img")) {
    const address = image.dataset.src ?? "";
    delete image.dataset.src;
    delete image.dataset.srcset;
    const link = fileLink(address, from);
    const url = link && images.find(link.path);
    if (url) {
      image.src = url;
      if (!image.closest("a")) {
        const wrapper = document.createElement("a");
        wrapper.href = address;
        image.replaceWith(wrapper);
        wrapper.append(image);
      }
      continue;
    }
    // Clover makes no request to other sites, so show the description instead.
    const label = document.createElement("span");
    label.className = "missing-image";
    label.textContent = image.alt || address || t("Image");
    label.title = link
      ? t("{path} is not in this workspace.", { path: link.path })
      : t("Clover does not load images from other sites: {address}", {
          address,
        });
    image.replaceWith(label);
  }
}

function addLinks(root: DocumentFragment, from: string) {
  // What is left of a link with an unsafe address.
  for (const link of root.querySelectorAll("a:not([href], [name], [id])"))
    link.replaceWith(...link.childNodes);
  for (const link of root.querySelectorAll("a[href]")) {
    if (fileLink(link.getAttribute("href")!, from)) continue;
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer nofollow");
  }
}

function addCopyButtons(root: DocumentFragment) {
  for (const block of root.querySelectorAll(
    ".highlight, .snippet-clipboard-content, .diagram",
  )) {
    const container = document.createElement("div");
    container.className = "zeroclipboard-container";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "copy-code";
    button.title = t("Copy");
    button.setAttribute("aria-label", t("Copy code to clipboard"));
    button.append(octicon("copy", "copy"), octicon("check", "copied"));
    container.append(button);
    block.append(container);
  }
}

export function markdownDocument(html: string, from: string, images: Images) {
  const root = sanitize(html);
  linkHeadings(root);
  markMath(root);
  replaceEmoji(root);
  addIcons(root);
  addCheckboxes(root);
  showImages(root, from, images);
  addLinks(root, from);
  addCopyButtons(root);
  for (const element of root.querySelectorAll("[id], [name]"))
    for (const name of ["id", "name"]) {
      const value = element.getAttribute(name);
      if (value && value !== "footnote-label")
        element.setAttribute(name, idPrefix + value);
    }
  // Let each block follow the direction of its own language.
  for (const block of root.querySelectorAll(
    "p, h1, h2, h3, h4, h5, h6, ul, ol, div",
  ))
    if (!block.hasAttribute("dir")) block.setAttribute("dir", "auto");
  return root;
}

/** Finds the place that a link such as #usage leads to. */
export function anchor(root: ParentNode, hash: string) {
  const id = CSS.escape(idPrefix + hash);
  const lower = CSS.escape(idPrefix + hash.toLowerCase());
  return root.querySelector(`#${id}, #${lower}, a[name="${id}"]`);
}
