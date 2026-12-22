import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

// tests/markdown holds samples with the HTML that GitHub made from them. To
// refresh one after a change, push the sample and save the answer to:
//   gh api -H "Accept: application/vnd.github.html" \
//     "repos/clover-notebook/IDE_website/contents/tests/markdown/<name>.md?ref=<branch>"
const sample = (name: string) =>
  readFileSync(new URL(`./markdown/${name}`, import.meta.url), "utf8");

const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function openProject(page: Page, files: Record<string, Uint8Array>) {
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "project.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(zipSync(files)),
  });
  await page.getByRole("button", { name: "Open new workspace" }).click();
}
const preview = (page: Page, name: string) =>
  page.getByRole("region", { name: `Preview of ${name}` });
const textMode = (page: Page) =>
  page.getByRole("button", { name: "Text", exact: true });

test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});

// Describes what a reader sees, one element or piece of text on each line, and
// leaves out what differs without being visible.
function outline(article: Element, colors: boolean) {
  const lines: string[] = [];
  const skipped = "svg, .zeroclipboard-container";
  const transparent = /-|^(article|picture|source)$/;
  let text = "";
  const flush = () => {
    if (text.trim()) lines.push(JSON.stringify(text.trim()));
    text = "";
  };
  function visit(node: Node, pre: boolean, color: string) {
    if (node instanceof Text) {
      const value = pre ? node.data : node.data.replace(/\s+/g, " ");
      if (color && value.trim()) {
        flush();
        // GitHub starts a new span on each line of a comment.
        for (const line of value.split("\n")) lines.push(`${color} ${line}`);
      } else text += value;
      return;
    }
    if (!(node instanceof HTMLElement) || node.matches(skipped)) return;
    const tag = node.localName;
    if (tag === "img" || node.matches(".missing-image")) {
      flush();
      return lines.push("image");
    }
    // The link that GitHub puts around an image leads to the image itself.
    const imageLink =
      tag === "a" && !!node.querySelector("img, .missing-image");
    const inner = () =>
      node.childNodes.forEach((child) =>
        visit(child, pre || tag === "pre", color),
      );
    if (tag === "span" && node.className.startsWith("pl-")) {
      const plain = /^pl-(s1|smi|kos)$/.test(node.className);
      if (colors) color = plain ? "" : node.className;
      return inner();
    }
    if (transparent.test(tag) || imageLink) return inner();
    flush();
    const shown = [tag];
    // The samples stand alone here, so Clover explains links to other files.
    if (node.title.endsWith("is not in this workspace."))
      node.removeAttribute("title");
    for (const name of ["align", "start", "checked", "title"])
      if (node.hasAttribute(name))
        shown.push(`${name}=${node.getAttribute(name)}`);
    const isNote = node.closest("sup, .footnotes") && tag !== "li";
    if (node.id && !isNote && !node.id.includes("-fn-") && tag !== "li")
      shown.push("#" + node.id);
    if (tag === "a" && !isNote) shown.push(node.getAttribute("href") ?? "");
    for (const name of node.classList)
      if (/^(markdown|task|contains|highlight$|footnotes|sr-only)/.test(name))
        shown.push("." + name);
    lines.push(`<${shown.join(" ")}>`);
    inner();
    flush();
    lines.push(`</${tag}>`);
  }
  visit(article, false, "");
  flush();
  return lines;
}

for (const { name, colors } of [
  { name: "writing", colors: false },
  { name: "c", colors: true },
  { name: "code", colors: false },
])
  test(`show ${name}.md like GitHub does`, async ({ page }) => {
    await openProject(page, { [`${name}.md`]: strToU8(sample(`${name}.md`)) });
    const article = preview(page, `${name}.md`).locator("article");
    await expect(article).toBeVisible();
    const shown = await article.evaluate(outline, colors);
    const expected = await page.evaluate(
      ([html, source, colors]) => {
        const page = new DOMParser().parseFromString(html, "text/html");
        const describe = new Function(`return ${source}`)();
        return describe(
          document.adoptNode(page.querySelector("article")!),
          colors,
        );
      },
      [sample(`${name}.github.html`), outline.toString(), colors] as const,
    );
    expect(shown).toEqual(expected);
  });

test("follow links, show images of the workspace and copy code", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await openProject(page, {
    "docs/guide.md": strToU8(
      [
        "[Usage](#usage) [Read me](../README.md#license) [Code](/src/a.c#L3) [Lost](lost.md)",
        "![Dot](../img/dot.png) ![Gone](gone.png)",
        "[![Build](https://example.com/badge.svg)](https://example.com)",
        "<img src=x onerror=\"document.title='hacked'\">",
        "```c\nint x;\n```",
        ...Array<string>(60).fill("Text"),
        "## Usage",
      ].join("\n\n"),
    ),
    "README.md": strToU8("Text\n\n".repeat(80) + "# License\n"),
    "src/a.c": strToU8("int a;\nint b;\nint c;\n"),
    "img/dot.png": pixel,
  });
  await page.getByTitle("docs/guide.md", { exact: true }).click();
  const guide = preview(page, "docs/guide.md");

  await expect(guide.getByRole("img", { name: "Dot" })).toHaveJSProperty(
    "naturalWidth",
    1,
  );
  await expect(guide.getByText("Gone")).toHaveAttribute(
    "title",
    "docs/gone.png is not in this workspace.",
  );
  await expect(guide.getByRole("link", { name: "Lost" })).toHaveAttribute(
    "title",
    "docs/lost.md is not in this workspace.",
  );
  // Clover never contacts other sites by itself.
  await expect(guide.getByRole("link", { name: "Build" })).toHaveAttribute(
    "href",
    "https://example.com",
  );
  expect(requests.filter((url) => url.includes("example.com"))).toEqual([]);

  await guide.locator(".highlight").hover();
  await guide.getByRole("button", { name: "Copy code to clipboard" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("int x;");

  const usage = guide.getByRole("heading", { name: "Usage" });
  await expect(usage).not.toBeInViewport();
  await guide.getByRole("link", { name: "Usage", exact: true }).click();
  await expect(usage).toBeInViewport();

  await guide.getByRole("link", { name: "Read me" }).click();
  await expect(
    preview(page, "README.md").getByRole("heading", { name: "License" }),
  ).toBeInViewport();
  // The guide is still where it was left.
  await page.getByTitle("docs/guide.md", { exact: true }).first().click();
  await expect(usage).toBeInViewport();

  await guide.getByRole("link", { name: "Code", exact: true }).click();
  await expect(page.locator(".tab.current")).toContainText("a.c");
  await expect(page.locator("footer")).toContainText("Ln 3");
});

test("switch between the preview and the text", async ({ page }) => {
  await openProject(page, { "notes.md": strToU8("# Old title\n") });
  const view = preview(page, "notes.md");
  await expect(view.getByRole("heading", { name: "Old title" })).toBeVisible();
  await textMode(page).click();
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("# New title\n\n- [x] done");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(view.getByRole("heading", { name: "New title" })).toBeVisible();
  await expect(view.getByRole("checkbox")).toBeChecked();
});
