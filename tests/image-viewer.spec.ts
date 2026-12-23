import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

// A 40 × 20 picture in a format that the browser can write.
const encoded = (page: Page, type: string) =>
  page.evaluate(async (type) => {
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 20;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#1b8";
    context.fillRect(0, 0, 20, 20);
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, type),
    );
    if (blob?.type !== type) throw Error("Cannot write " + type);
    return [...new Uint8Array(await blob.arrayBuffer())];
  }, type);

// An uncompressed 24-bit bitmap.
function bitmap(width: number, height: number) {
  const size = height * Math.ceil((width * 3) / 4) * 4;
  const view = new DataView(new ArrayBuffer(54 + size));
  view.setUint16(0, 0x424d);
  view.setUint32(2, 54 + size, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  return new Uint8Array(view.buffer);
}

const row = (page: Page, path: string) =>
  page.locator(".sidebar").getByTitle(path, { exact: true });

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
  const files = {
    "main.c": strToU8("int main(void) { return 0; }\n"),
    "a.png": Uint8Array.from(await encoded(page, "image/png")),
    "b.jpg": Uint8Array.from(await encoded(page, "image/jpeg")),
    "c.webp": Uint8Array.from(await encoded(page, "image/webp")),
    "d.bmp": bitmap(40, 20),
    "e.ppm": strToU8("P6\n40 20\n255\n" + "\0".repeat(40 * 20 * 3)),
    "large.bmp": bitmap(1200, 900),
    "text.ppm": strToU8("P3\n2 1\n255\n255 0 0  0 0 255\n"),
    "broken.png": Uint8Array.from([137, 80, 78, 71, 0, 0, 0, 1]),
    "empty.ppm": new Uint8Array(),
    "pointer.png": strToU8("version https://git-lfs.github.com/spec/v1\n"),
  };
  await page.locator('input[type="file"]').setInputFiles({
    name: "images.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(zipSync(files)),
  });
  await page.getByRole("button", { name: "Open new workspace" }).click();
  await expect(page.locator(".tab.current")).toContainText("main.c");
});

test("shows every image format with its size", async ({ page }) => {
  for (const name of ["a.png", "b.jpg", "c.webp", "d.bmp", "e.ppm"]) {
    await row(page, name).click();
    await expect(page.getByRole("img", { name, exact: true })).toBeVisible();
    await expect(page.locator(".file-bar")).toContainText("40 × 20");
    await expect(page.locator(".cm-content")).toHaveCount(0);
    await expect(page.locator("footer .location")).toHaveCount(0);
  }
  await expect(page.locator(".saved")).toContainText("Saved locally");
  await page.reload();
  await expect(page.getByRole("img", { name: "e.ppm" })).toBeVisible();
});

test("fits a large image, zooms around its middle and returns", async ({
  page,
}) => {
  await row(page, "large.bmp").click();
  const picture = page.getByRole("img", { name: "large.bmp" });
  const view = page.getByRole("region", { name: "large.bmp" });
  const inside = () =>
    view.evaluate(
      (box) =>
        box.scrollWidth <= box.clientWidth &&
        box.scrollHeight <= box.clientHeight,
    );
  await expect(picture).toBeVisible();
  expect(await inside()).toBe(true);
  const { width, height } = (await picture.boundingBox())!;
  expect(width / height).toBeCloseTo(4 / 3, 1);

  await page.getByRole("button", { name: "show actual size" }).click();
  await expect(page.locator(".image-scale")).toHaveText("100%");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.locator(".image-scale")).toHaveText("150%");
  expect((await picture.boundingBox())!.width).toBeCloseTo(1800, 0);
  const middle = await view.evaluate(
    (box) => (box.scrollLeft + box.clientWidth / 2) / box.scrollWidth,
  );
  expect(middle).toBeCloseTo(0.5, 1);
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect(page.locator(".image-scale")).toHaveText("100%");
  await page.getByRole("button", { name: "Fit to window" }).click();
  await expect.poll(inside).toBe(true);
});

test("a text PPM switches to the editor and shows the edited image", async ({
  page,
}) => {
  await row(page, "text.ppm").click();
  const picture = page.getByRole("img", { name: "text.ppm" });
  const pixels = () =>
    picture.evaluate((canvas) => [
      ...(canvas as HTMLCanvasElement)
        .getContext("2d")!
        .getImageData(0, 0, 2, 1).data,
    ]);
  await expect(picture).toBeVisible();
  expect(await pixels()).toEqual([255, 0, 0, 255, 0, 0, 255, 255]);

  await page.getByRole("button", { name: "Text", exact: true }).click();
  await expect(page.locator("footer .location")).toBeVisible();
  await page.locator(".cm-content").fill("P3\n1 1\n255\n0 255 0\n");
  // The choice stays with the file while others are open.
  await row(page, "main.c").click();
  await expect(page.locator(".file-bar")).toHaveCount(0);
  await row(page, "text.ppm").click();
  await expect(page.locator(".cm-content")).toContainText("0 255 0");
  await page.getByRole("button", { name: "Image", exact: true }).click();
  await expect(page.locator(".file-bar")).toContainText("1 × 1");
  expect((await pixels()).slice(0, 4)).toEqual([0, 255, 0, 255]);

  await page.getByRole("button", { name: "Text", exact: true }).click();
  await page.locator(".cm-content").fill("P3\n2 1\n255\n0 255\n");
  await page.getByRole("button", { name: "Image", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("The file ends early");
});

test("a search result opens the text of an image", async ({ page }) => {
  await row(page, "text.ppm").click();
  await expect(page.getByRole("img", { name: "text.ppm" })).toBeVisible();
  await page.keyboard.press("Control+Shift+f");
  await page.keyboard.type("255 0 0");
  await page.locator(".sidebar").getByText("255 0 0").first().click();
  await expect(page.locator(".cm-content")).toBeFocused();
  await expect(page.locator("footer .location")).toContainText("Ln 4");
});

test("damaged, empty and text files with an image name stay usable", async ({
  page,
}) => {
  await row(page, "broken.png").click();
  await expect(page.getByRole("alert")).toContainText("could not read it");
  await expect(
    page.getByRole("region", { name: "broken.png" }).getByRole("button", {
      name: "Download",
    }),
  ).toBeVisible();
  // An empty file starts in the editor and stays there while typing.
  await row(page, "empty.ppm").click();
  await page.locator(".cm-content").click();
  await page.keyboard.insertText("P1 1 1 0");
  await expect(page.locator(".cm-content")).toContainText("P1 1 1 0");
  await row(page, "pointer.png").click();
  await expect(page.locator(".cm-content")).toContainText("git-lfs");
});
