import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const source =
  '#include "list.h"\n\nint main(void)\n{\n\treturn add(1, 2);\n}\n';
async function openProject(page: Page) {
  await page.addInitScript(() => {
    window.print = () => {
      document.documentElement.dataset.printed = top!.document.title;
    };
  });
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "project.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync({
        "main.c": strToU8(source),
        "list.h": strToU8("int add(int a, int b);\n"),
        "notes.txt": strToU8("remember\n"),
        "data.bin": new Uint8Array([0, 1, 2, 255]),
      }),
    ),
  });
  await page.getByRole("button", { name: "Open new workspace" }).click();
  await expect(page.locator(".cm-content")).toContainText("return add");
}
const dialog = (page: Page) =>
  page.getByRole("dialog", { name: "Print or export" });
const pick = (page: Page, name: string) =>
  dialog(page).getByRole("button", { name, exact: true }).click();
async function save(page: Page, name: string) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    dialog(page).getByRole("button", { name }).click(),
  ]);
  return { name: file.suggestedFilename(), path: await file.path() };
}

test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});

test("print a C file with the chosen look", async ({ page }) => {
  await openProject(page);
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+p");
  const preview = dialog(page).getByRole("region", { name: "Preview" });
  const sheet = preview.locator(".sheet");
  await expect(sheet).toHaveCount(1);
  await expect(sheet).toContainText("return add(1, 2);");
  await expect(sheet.locator("[data-number]")).toHaveCount(6);
  // As in the editor, pairs such as -> only join when Settings says so.
  await expect(sheet.locator("code").first()).toHaveCSS(
    "font-variant-ligatures",
    "none",
  );
  await expect(
    dialog(page).getByRole("button", { name: "Print or save as PDF…" }),
  ).toBeFocused();

  await dialog(page).getByRole("checkbox", { name: "Line numbers" }).uncheck();
  await expect(sheet.locator("[data-number]")).toHaveCount(0);
  await dialog(page).getByRole("checkbox", { name: "Border" }).uncheck();
  await expect(sheet).not.toHaveClass(/bordered/);
  await pick(page, "Listing");
  await pick(page, "Dark");
  await expect(sheet).toHaveClass(/design-listing colors-dark/);
  await dialog(page).getByRole("checkbox", { name: "Title page" }).check();
  await dialog(page)
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("My list");
  await dialog(page).getByRole("textbox", { name: "Author" }).fill("Ada");
  await expect(sheet.first()).toContainText("My list");
  await expect(sheet.first()).toContainText("Ada");

  // The button stays in view, whatever the options need.
  const button = dialog(page).getByRole("button", {
    name: "Print or save as PDF…",
  });
  await expect(button).toBeInViewport({ ratio: 1 });
  await button.click();
  const paper = page.frameLocator("iframe");
  await expect(paper.locator("html")).toHaveAttribute(
    "data-printed",
    "My list",
  );
  await expect(paper.locator(".sheet")).toHaveCount(2);

  // The look stays for the next time, the title does not.
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const open = indexedDB.open((await indexedDB.databases())[0].name!);
        const db = await new Promise<IDBDatabase>((done) => {
          open.onsuccess = () => done(open.result);
        });
        const store = db
          .transaction(db.objectStoreNames[0])
          .objectStore(db.objectStoreNames[0]);
        const all = store.getAll();
        return new Promise((done) => {
          all.onsuccess = () =>
            done(JSON.stringify(all.result).includes("Ada"));
        });
      }),
    )
    .toBe(true);
  await page.reload();
  await expect(page.locator(".cm-content")).toContainText("return add");
  await page.keyboard.press("Control+p");
  await expect(sheet.first()).toHaveClass(/design-listing colors-dark/);
  await expect(sheet.first()).toContainText("main.c");
});

test("export several files as a web page and as pictures", async ({ page }) => {
  await openProject(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Print or export…/ }).click();
  const files = dialog(page).getByRole("combobox", { name: "Files" });
  // The file that is not text can't be printed.
  await files.selectOption({ label: "All files (3)" });
  await pick(page, "Web page");
  const web = await save(page, "Download web page");
  expect(web.name).toBe("project.html");
  const html = readFileSync(web.path, "utf8");
  expect(html).toContain('src: url("data:font/woff2');
  await page.route("**/*", (route) => route.abort());
  const reader = await page.context().newPage();
  await reader.setContent(html);
  await expect(reader.locator(".sheet")).toHaveCount(4);
  await expect(reader.locator(".sheet").first()).toContainText("notes.txt");
  // Every line stays inside its page, and the pages fit the paper.
  const pdf = await reader.pdf({ preferCSSPageSize: true });
  expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)).toHaveLength(4);
  await reader.close();
  await page.unroute("**/*");

  await pick(page, "Picture");
  const zip = await save(page, "Download pictures");
  const pictures = unzipSync(readFileSync(zip.path));
  expect(Object.keys(pictures)).toEqual([
    "project-1.png",
    "project-2.png",
    "project-3.png",
    "project-4.png",
  ]);
  expect(strFromU8(pictures["project-1.png"].slice(1, 4))).toBe("PNG");

  await files.selectOption({ label: "main.c" });
  const one = await save(page, "Download picture");
  expect(one.name).toBe("main.c.png");
  // Something is drawn on it: the picture has more than its background.
  const colors = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = "data:image/png;base64," + data;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const pixels = new Uint32Array(
      context.getImageData(0, 0, image.width, image.height).data.buffer,
    );
    return new Set(pixels).size;
  }, readFileSync(one.path).toString("base64"));
  expect(colors).toBeGreaterThan(50);
});

test("the print window fits a narrow screen", async ({ page }) => {
  await openProject(page);
  await page.setViewportSize({ width: 420, height: 760 });
  await page.keyboard.press("Control+p");
  await expect(dialog(page).locator(".sheet")).toHaveCount(1);
  const wide = await dialog(page).evaluate(
    (node) => node.scrollWidth - node.clientWidth,
  );
  expect(wide).toBeLessThanOrEqual(0);
  await dialog(page)
    .getByRole("button", { name: "Print or save as PDF…" })
    .scrollIntoViewIfNeeded();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
});
