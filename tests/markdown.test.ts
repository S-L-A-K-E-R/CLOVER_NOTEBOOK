import assert from "node:assert/strict";
import test from "node:test";
import { splitFrontMatter } from "../src/markdown/frontMatter.ts";
import { highlight } from "../src/markdown/highlight.ts";
import { fileLink } from "../src/markdown/links.ts";
import {
  displayMath,
  formulaSource,
  inlineMath,
} from "../src/markdown/math.ts";
import { renderMarkdown, slug } from "../src/markdown/render.ts";

test("name headings like GitHub", () => {
  assert.equal(slug("Hello World & code!"), "hello-world--code");
  assert.equal(slug("Setext é Ünï :tada: title"), "setext-é-ünï-tada-title");
  assert.equal(slug("a_b() & c -- d"), "a_b--c----d");
});

test("find where a relative link leads", () => {
  const from = "docs/guide.md";
  assert.equal(fileLink("a%20b.md", from)?.path, "docs/a b.md");
  assert.equal(fileLink("../src/a.c#L12", from)?.path, "src/a.c");
  assert.equal(fileLink("../src/a.c#L12-L20", from)?.line, 12);
  assert.equal(fileLink("/img/a.png?raw=true", from)?.path, "img/a.png");
  assert.deepEqual(fileLink("#usage", from), {
    path: from,
    hash: "usage",
    line: undefined,
  });
  assert.equal(fileLink("bad%zz.md", from)?.path, "docs/bad%zz.md");
  for (const outside of ["https://a.b/c", "mailto:a@b.c", "//a.b/c"])
    assert.equal(fileLink(outside, from), undefined);
});

test("show front matter as a table and never lose it", () => {
  const simple = splitFrontMatter(
    '---\ntitle: "A <b>"\ntags:\n  - x\n  - y\n---\n# Hi\n',
  );
  assert.match(simple.table, /<th>title<\/th><td>A &lt;b&gt;<\/td>/);
  assert.match(simple.table, /<div>x<\/div><\/td><td><div>y<\/div>/);
  assert.equal(simple.body, "# Hi\n");
  const nested = splitFrontMatter("---\na:\n  b: 1\n---\ntext");
  assert.equal(nested.table, "");
  assert.match(nested.body, /```yaml\na:\n {2}b: 1\n```/);
  assert.equal(splitFrontMatter("---\n\ntext\n").body, "---\n\ntext\n");
});

test("color code without changing it", () => {
  const plain = (html: string) =>
    html
      .replace(/<[^>]+>/g, "")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&quot;", '"')
      .replaceAll("&amp;", "&");
  const code =
    'int x = ~y, z;\n\tif (a < b && c) puts("é\\n"); // $(X) # é\n@@ -1 +1 @@\n$ echo "$HOME" | sort\n\n';
  for (const language of "c cpp js ts json html xml css sh powershell python ruby rust go java kotlin csharp lua sql asm cmake make dockerfile yaml toml ini diff console".split(
    " ",
  ))
    assert.equal(plain(highlight(code, language)!), code, language);
  assert.equal(highlight(code, "unknown"), undefined);
  // The parser alone takes ~y for a C++ destructor and loses what follows.
  assert.match(
    highlight("void f(void) { int a = 1, b = ~a; puts(s); }", "c")!,
    /<span class="pl-en">puts<\/span>/,
  );
});

test("keep code in Markdown away from HTML", () => {
  const html = renderMarkdown("```x\n<img onerror=1>\n```\n<script>1</script>");
  assert.doesNotMatch(html, /<(img|script)/);
});

test("find formulas like GitHub", () => {
  const found = (text: string) =>
    inlineMath(text)
      .filter(({ math }) => math)
      .map((piece) => piece.text);
  assert.deepEqual(found("Let $x$, ($y$) and $$z$$."), ["$x$", "$y$", "$$z$$"]);
  assert.deepEqual(found("It costs $5 or $6, US$7 or 8$"), []);
  assert.deepEqual(found("$x$1 a$x$ $ x$ $\\$"), []);
  assert.deepEqual(found("$$$$"), []);
  assert.deepEqual(found("$a \\$ b$"), ["$a \\$ b$"]);
  assert.equal(displayMath("$$a$$ b"), undefined);
  assert.equal(displayMath("$$$$"), undefined);
  assert.deepEqual(
    displayMath("$$\na\n$$\n$$b$$")?.map((piece) => piece.text),
    ["$$\na\n$$", "\n", "$$b$$"],
  );
  // Nothing is lost around the formulas.
  const text = "a $x$ b $$y$$ $z";
  const pieces = inlineMath(text).map((piece) => piece.text);
  assert.equal(pieces.join(""), text);
  assert.equal(formulaSource("$$a$b$$"), "a$b");
});

test("mark formulas and diagrams in code blocks", () => {
  assert.match(
    renderMarkdown("```math\na < b\n```"),
    /<div class="math-display">\$\$a &lt; b\$\$<\/div>/,
  );
  assert.match(
    renderMarkdown("```mermaid\nA --> B\n```"),
    /<div class="diagram"><pre>A --&gt; B<\/pre><\/div>/,
  );
  assert.match(renderMarkdown("```mermaid\n```"), /<pre><code>/);
});
