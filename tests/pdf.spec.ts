import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { makePdf } from "./makePdf.ts";

const region = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });
const pdfPage = (page: Page, number: number) =>
  page.getByRole("group", { name: `Page ${number}`, exact: true });
const pageField = (page: Page) =>
  page.getByRole("textbox", { name: "Page", exact: true });

async function open(page: Page, name: string, bytes: Uint8Array) {
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "application/pdf",
    buffer: Buffer.from(bytes),
  });
  await expect(page.locator(".tab.current")).toContainText(name);
}

const report = makePdf(
  Array.from({ length: 60 }, (_, i) => ({
    lines: [`Chapter ${i + 1}`, "The quick brown", "fox jumps"],
    link: i === 0 ? 41 : i === 1 ? "https://example.com/" : undefined,
  })),
);

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});

test("loads the viewer only for a PDF and draws only near pages", async ({
  page,
}) => {
  const loaded: string[] = [];
  page.on("request", (request) => loaded.push(request.url()));
  const viewer = () => loaded.filter((url) => url.includes("pdf.worker"));
  await page.goto("./");
  await expect(page.locator(".tab.current")).toBeVisible();
  expect(viewer()).toHaveLength(0);

  await open(page, "report.pdf", report);
  await expect(pdfPage(page, 1).locator("canvas")).toBeVisible();
  expect(viewer().length).toBeGreaterThan(0);
  await expect(page.locator(".pdf-page-number")).toContainText("of 60");
  expect(await page.locator(".pdf-page").count()).toBeLessThan(8);
  // Something dark was drawn on the white page.
  const darkest = await pdfPage(page, 1)
    .locator("canvas")
    .evaluate((canvas: HTMLCanvasElement) => {
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      const context = copy.getContext("2d")!;
      context.drawImage(canvas, 0, 0);
      const { data } = context.getImageData(0, 0, copy.width, copy.height);
      return data.reduce((least, value) => Math.min(least, value), 255);
    });
  expect(darkest).toBeLessThan(80);

  await pageField(page).fill("42");
  await pageField(page).press("Enter");
  await expect(pdfPage(page, 42).locator("canvas")).toBeInViewport();
  await expect(pdfPage(page, 1)).toHaveCount(0);
  await pageField(page).fill("999");
  await pageField(page).press("Enter");
  await expect(pageField(page)).toHaveValue("60");
});

test("finds text through the whole file", async ({ page }) => {
  await page.goto("./");
  await open(page, "report.pdf", report);
  await expect(pdfPage(page, 1).locator("canvas")).toBeVisible();
  await page.keyboard.press("Control+f");
  const field = page.getByLabel("Find in PDF");
  await expect(field).toBeFocused();
  const result = page.locator(".pdf-result");
  await field.fill("chapter 33");
  await expect(result).toHaveText("1 of 1");
  await expect(pdfPage(page, 33).locator("canvas")).toBeInViewport();
  const marked = () =>
    page.evaluate(() =>
      [...CSS.highlights.get("pdf-current-match")!].map((range) =>
        (range as Range).toString(),
      ),
    );
  await expect.poll(marked).toEqual(["Chapter 33"]);

  // Across the end of a line, from the page on screen and around the end.
  await field.fill("brown fox");
  await expect(result).toHaveText("33 of 60");
  await field.press("Enter");
  await expect(result).toHaveText("34 of 60");
  await field.press("Shift+Enter");
  await field.press("Shift+Enter");
  await expect(result).toHaveText("32 of 60");
  await field.fill("zebra");
  await expect(result).toHaveText("No match");
  await field.press("Escape");
  await expect(field).toHaveValue("");
});

test("zooms around the same place and comes back to it", async ({ page }) => {
  await page.goto("./");
  await open(page, "report.pdf", report);
  await expect(pdfPage(page, 1).locator("canvas")).toBeVisible();
  await pageField(page).fill("20");
  await pageField(page).press("Enter");
  await page.getByRole("button", { name: "show actual size" }).click();
  await expect(page.locator(".pdf-scale")).toHaveText("100%");
  const width = async () => (await pdfPage(page, 20).boundingBox())!.width;
  expect(await width()).toBeCloseTo((400 * 96) / 72, 0);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.locator(".pdf-scale")).toHaveText("110%");
  await expect(pageField(page)).toHaveValue("20");

  await page.mouse.move(700, 500);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect(page.locator(".pdf-scale")).toHaveText("141%");
  await expect(pdfPage(page, 20)).toBeInViewport();
  await page.getByRole("button", { name: "Fit to width" }).click();
  await expect
    .poll(width)
    .toBeGreaterThan(
      (await region(page, "report.pdf").boundingBox())!.width - 60,
    );
  await expect(pageField(page)).toHaveValue("20");

  await page.locator(".sidebar").getByTitle("main.c", { exact: true }).click();
  await expect(page.locator(".cm-content")).toBeVisible();
  await page
    .locator(".sidebar")
    .getByTitle("report.pdf", { exact: true })
    .click();
  await expect(pdfPage(page, 20).locator("canvas")).toBeVisible();
  await expect(pageField(page)).toHaveValue("20");
});

test("follows links and copies text", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("./");
  await open(page, "report.pdf", report);
  await expect(
    pdfPage(page, 2).getByRole("link", { name: "https://example.com/" }),
  ).toHaveAttribute("rel", "noopener noreferrer");
  await pdfPage(page, 1)
    .getByRole("button", { name: "Go to the linked page" })
    .click();
  await expect(pageField(page)).toHaveValue("42");
  await pdfPage(page, 42).getByText("fox jumps").dblclick();
  await page.keyboard.press("Control+c");
  expect(
    (await page.evaluate(() => navigator.clipboard.readText())).trim(),
  ).toMatch(/^(fox|jumps)$/);
});

test("places text over rotated pages of different sizes", async ({ page }) => {
  await page.goto("./");
  await open(
    page,
    "mixed.pdf",
    makePdf([
      { lines: ["Upright"] },
      { lines: ["Turned"], rotate: 90 },
      { lines: ["Wide"], width: 700, height: 300 },
    ]),
  );
  const turned = pdfPage(page, 2);
  await expect(turned.locator("canvas")).toBeVisible();
  const paper = (await turned.boundingBox())!;
  expect(paper.width / paper.height).toBeCloseTo(500 / 400, 1);
  // Turned clockwise, the top left corner of the text is at the top right.
  const word = (await turned.getByText("Turned").boundingBox())!;
  expect(word.height).toBeGreaterThan(word.width);
  expect(word.x).toBeGreaterThan(paper.x + paper.width * 0.8);
  expect(word.y).toBeLessThan(paper.y + paper.height * 0.2);
  await pageField(page).fill("3");
  await pageField(page).press("Enter");
  const wide = (await pdfPage(page, 3).boundingBox())!;
  expect(wide.width / wide.height).toBeCloseTo(7 / 3, 1);
});

test("asks for a password", async ({ page }) => {
  await page.goto("./");
  await open(
    page,
    "locked.pdf",
    readFileSync(new URL("./fixtures/locked.pdf", import.meta.url)),
  );
  const password = page.getByLabel("Password");
  await password.fill("wrong");
  await password.press("Enter");
  await expect(page.getByText("That password is not right")).toBeVisible();
  await password.fill("clover");
  await password.press("Enter");
  await expect(pdfPage(page, 1).getByText("Secret page")).toBeAttached();
});

test("explains a damaged file and leaves other files alone", async ({
  page,
}) => {
  await page.goto("./");
  await open(page, "damaged.pdf", Uint8Array.from([0, 255, 1, 254, 0, 3]));
  await expect(page.getByRole("alert")).toContainText("damaged");
  await page.getByRole("button", { name: "Hex", exact: true }).click();
  await expect(page.getByRole("grid", { name: "Bytes" })).toBeVisible();
  await open(page, "pointer.pdf", Buffer.from("version https://git-lfs\n"));
  await expect(page.locator(".cm-content")).toContainText("git-lfs");
});

test("opens again without a connection", async ({ page, context }) => {
  await page.goto("./");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await open(page, "report.pdf", report);
  await expect(pdfPage(page, 1).locator("canvas")).toBeVisible();
  await expect(page.locator(".saved")).toContainText("Saved locally");
  await context.setOffline(true);
  await page.reload();
  await expect(pdfPage(page, 1).locator("canvas")).toBeVisible();
});
