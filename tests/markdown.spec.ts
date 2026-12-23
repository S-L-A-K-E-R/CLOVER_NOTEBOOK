import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

// tests/markdown holds samples with the HTML that GitHub made from them. To
// refresh one after a change, push the sample and save the answer to:
//   gh api -H "Accept: application/vnd.github.html" \
//     "repos/clover-notebook/website-ide/contents/tests/markdown/<name>.md?ref=<branch>"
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
    // Drawn formulas and diagrams are compared by their source.
    const formula = /\b(?:js-|math-)(inline|display)/.exec(node.className);
    if (formula) {
      flush();
      let tex =
        node.querySelector("annotation")?.textContent ??
        node.textContent.replace(/^(\$\$?)([^]*)\1$/, "$2");
      // GitHub escapes these twice in a line of text.
      if (tag === "math-renderer")
        tex = tex
          .replaceAll("&lt;", "<")
          .replaceAll("&gt;", ">")
          .replaceAll("&amp;", "&");
      return lines.push(
        `${formula[1]} math ${tex.replace(/\s+/g, " ").trim()}`,
      );
    }
    if (tag === "section" && node.dataset.type === "mermaid") {
      flush();
      const { data } = JSON.parse(
        node.querySelector<HTMLElement>("[data-json]")!.dataset.json!,
      );
      return lines.push(`diagram ${data.trim()}`);
    }
    if (node.matches(".diagram")) {
      flush();
      const source = node.querySelector(":scope > pre")!.textContent;
      return lines.push(`diagram ${source.trim()}`);
    }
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
  { name: "math", colors: false },
  { name: "diagrams", colors: false },
])
  test(`show ${name}.md like GitHub does`, async ({ page }) => {
    await openProject(page, { [`${name}.md`]: strToU8(sample(`${name}.md`)) });
    const article = preview(page, `${name}.md`).locator("article");
    await expect(article).toBeVisible();
    // Formulas and diagrams appear a moment later.
    await expect(
      article.locator(
        "[aria-busy], :is(.math-inline, .math-display):not(.failed, :has(.katex))",
      ),
    ).toHaveCount(0);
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
  await page.getByRole("button", { name: "Expand all folders" }).click();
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

const flowchart = "```mermaid\nflowchart LR\n  A[Read] --> B[Write]\n```";

test("draw formulas and diagrams, also offline", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await openProject(page, {
    "a.md": strToU8(`$x^2$\n\n${flowchart}\n`),
    "z.md": strToU8("Plain text for $5\n"),
  });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect(preview(page, "z.md")).toBeVisible();
  // Most files need neither, so their code is only downloaded on first use.
  expect(requests.filter((url) => url.includes("on-demand"))).toEqual([]);

  const drawn = async () => {
    await page.getByTitle("a.md", { exact: true }).first().click();
    const view = preview(page, "a.md");
    await expect(view.locator(".katex")).toBeVisible();
    await expect
      .poll(() =>
        view
          .getByRole("img", { name: "Diagram" })
          .evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(100);
    // The fonts must load too, or the formulas look wrong.
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.fonts].some(
            ({ family, status }) =>
              family.includes("KaTeX_Math") && status === "loaded",
          ),
        ),
      )
      .toBe(true);
    return view;
  };
  const view = await drawn();
  await view.locator(".diagram").hover();
  await view.getByRole("button", { name: "Copy code to clipboard" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("flowchart LR\n  A[Read] --> B[Write]");

  await expect(page.getByText("Saved locally")).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await drawn();
});

test("explain mistakes in formulas and diagrams", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openProject(page, {
    "a.md": strToU8(
      [
        "$\\frac{1}{2$ and $x$",
        "```mermaid\nflowchart LR\n  A[ --> B\n```",
        "```mermaid\nnothing known\n```",
        flowchart,
      ].join("\n\n"),
    ),
  });
  const view = preview(page, "a.md");
  const formula = view.locator(".math-inline.failed");
  await expect(formula).toHaveText("$\\frac{1}{2$");
  await expect(formula).toHaveAttribute("title", /expected/);
  await expect(view.locator(".katex")).toHaveCount(1);
  await expect(view.locator(".diagram-error")).toHaveCount(2);
  await expect(view.getByText("Error at line 2")).toBeVisible();
  await expect(view.getByText("does not name a type of diagram")).toBeVisible();
  // Copying takes the diagram, not the explanation above it.
  await view.locator(".diagram").first().hover();
  await view
    .getByRole("button", { name: "Copy code to clipboard" })
    .first()
    .click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("flowchart LR\n  A[ --> B");
  // The others are still drawn.
  await expect(view.getByRole("img", { name: "Diagram" })).toBeVisible();
});

test("keep formulas and diagrams from running scripts or reaching other sites", async ({
  page,
}) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("example.com")) outside.push(request.url());
  });
  const attack = "<img src=https://example.com/x onerror=parent.hacked=1>";
  await openProject(page, {
    "a.md": strToU8(
      [
        "$\\href{javascript:hacked=1}{x}$",
        "```math\n\\includegraphics{https://example.com/y}\n```",
        "```math\n\\htmlStyle{background:url(https://example.com/s)}{x}\n```",
        "```math\n\\text{" + attack + "}\n```",
        [
          "```mermaid",
          '%%{init: {"securityLevel": "loose", "themeCSS": "* { background: url(https://example.com/z) }"}}%%',
          "flowchart LR",
          `  A["${attack}<script>parent.hacked=1</script>"] --> B`,
          '  click A href "javascript:parent.hacked=1"',
          "  style B fill:url(https://example.com/f)",
          "```",
        ].join("\n"),
        flowchart,
      ].join("\n\n"),
    ),
  });
  const view = preview(page, "a.md");
  await expect(view.getByRole("img", { name: "Diagram" }).last()).toBeVisible();
  await expect(view.locator("[aria-busy]")).toHaveCount(0);
  // A drawing is only ever an image, so nothing in it can act.
  await expect(view.locator(".drawing > :not(img)")).toHaveCount(0);
  await expect(view.locator("script, a[href], [onerror]")).toHaveCount(0);
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
  expect(outside).toEqual([]);
});

const exporting = [
  "# Guide",
  "[Usage](#usage) [Read me](README.md) [Site](https://example.com)",
  "![Dot](dot.png)",
  '<img src=x onerror="top.hacked = true"><script>top.hacked = true</script>',
  "```c\nreturn 0;\n```",
  "<details><summary>More</summary>\n\nFolded text\n\n</details>",
  "$$" + "a + ".repeat(80) + "b$$",
  flowchart,
  "## Usage",
].join("\n\n");

test("print a Markdown file as the preview shows it", async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => {
      document.documentElement.dataset.printed = top!.document.title;
    };
  });
  await openProject(page, {
    "dot.png": pixel,
    "guide.md": strToU8(exporting),
  });
  await page.getByRole("button", { name: "Print or export" }).click();
  await page.getByRole("menuitem", { name: "Print or save as PDF…" }).click();

  // The title is the name that browsers suggest for the PDF.
  const paper = page.frameLocator("iframe");
  await expect(paper.locator("html")).toHaveAttribute("data-printed", "guide");
  await expect(page).toHaveTitle("guide.md · CLOVER NOTEBOOK");

  const found = await paper.locator("article").evaluate((article) => {
    const code = article.querySelector(".highlight pre")!;
    const formula = article.querySelector(".math-display")!;
    const view = article.ownerDocument.defaultView!;
    return {
      title: article.ownerDocument.title,
      links: [...article.querySelectorAll("a")].map((a) => [
        a.textContent,
        a.getAttribute("href"),
      ]),
      target: article.querySelector("#user-content-usage")?.textContent,
      images: [...article.querySelectorAll("img")].map(
        (image) => image.src.startsWith("data:") && image.naturalWidth > 0,
      ),
      colored: !!code.querySelector("[class^=pl-]"),
      wrap: view.getComputedStyle(code).whiteSpace,
      background: view.getComputedStyle(article.ownerDocument.body)
        .backgroundColor,
      formulaFits: formula.scrollWidth <= formula.clientWidth,
      unfolded: article.querySelector("details")!.open,
      buttons: article.querySelectorAll("button").length,
      fonts: [...article.ownerDocument.fonts].some(
        ({ family, status }) =>
          family.includes("KaTeX_Math") && status === "loaded",
      ),
    };
  });
  expect(found).toEqual({
    title: "guide",
    // The other file is not on the paper, so its link is only text.
    links: [
      ["Usage", "#user-content-usage"],
      ["Site", "https://example.com"],
    ],
    target: "Usage",
    images: [true, true],
    colored: true,
    wrap: "pre-wrap",
    background: "rgb(255, 255, 255)",
    formulaFits: true,
    unfolded: true,
    buttons: 0,
    fonts: true,
  });
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
});

test("download a Markdown file as Markdown or as a web page", async ({
  page,
}) => {
  await openProject(page, {
    "dot.png": pixel,
    "guide.md": strToU8(exporting),
  });
  // The button is there for the text as well.
  await textMode(page).click();
  const save = async (name: string) => {
    await page.getByRole("button", { name: "Print or export" }).click();
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("menuitem", { name }).click(),
    ]);
    return {
      name: file.suggestedFilename(),
      text: readFileSync(await file.path(), "utf8"),
    };
  };
  const markdown = await save("Download Markdown");
  expect(markdown).toEqual({ name: "guide.md", text: exporting });

  const web = await save("Download as web page");
  expect(web.name).toBe("guide.html");
  // It must work alone, without Clover or a connection.
  const requests: string[] = [];
  const reader = await page.context().newPage();
  reader.on("request", (request) => requests.push(request.url()));
  await reader.setContent(web.text);
  await expect(reader.getByRole("heading", { name: "Guide" })).toBeVisible();
  await expect(reader.locator(".katex")).toBeVisible();
  await expect
    .poll(() =>
      reader
        .getByRole("img", { name: "Diagram" })
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(100);
  expect(requests.filter((url) => !url.startsWith("data:"))).toEqual([]);
});

test("offer the Markdown exports in the File menu only for Markdown", async ({
  page,
}) => {
  await openProject(page, {
    "main.c": strToU8("int main(void) { return 0; }\n"),
    "notes.md": strToU8("# Notes\n"),
  });
  const pdf = page.getByRole("menuitem", { name: "Print or save as PDF…" });
  const fileMenu = page.getByRole("button", { name: "File", exact: true });
  await page.getByTitle("notes.md", { exact: true }).first().click();
  await fileMenu.click();
  await expect(pdf).toBeEnabled();
  await page.keyboard.press("Escape");
  await page.getByTitle("main.c", { exact: true }).first().click();
  await fileMenu.click();
  await expect(page.getByRole("menuitem", { name: "New file" })).toBeVisible();
  await expect(pdf).toHaveCount(0);
});

test("the outline lists headings and goes to them in the page and the text", async ({
  page,
}) => {
  const filler = "Some (words) here.\n\n".repeat(60);
  await openProject(page, {
    "guide.md": strToU8(
      `# Guide\n\n${filler}## Usage\n\n${filler}## Usage\n\n${filler}`,
    ),
  });
  const outline = page.locator(".outline button");
  await expect(outline).toHaveText(["Guide", "Usage", "Usage"]);
  const usage = preview(page, "guide.md").getByRole("heading", {
    name: "Usage",
  });
  await outline.nth(2).click();
  await expect(usage.nth(1)).toBeInViewport();
  await expect(usage.nth(0)).not.toBeInViewport();
  // The same heading again, after scrolling away.
  await outline.nth(0).click();
  await expect(usage.nth(1)).not.toBeInViewport();
  await outline.nth(2).click();
  await expect(usage.nth(1)).toBeInViewport();

  await textMode(page).click();
  await outline.nth(1).click();
  await expect(page.locator("footer")).toContainText("Ln 123");
});
