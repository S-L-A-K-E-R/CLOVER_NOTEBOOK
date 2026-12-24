import { dataUrl } from "../markdown/dataUrl.ts";
import { escapeHtml } from "../markdown/highlight.ts";
import { pageHtml, type Titles } from "./draw.ts";
import { paperSizes, type Plan } from "./pages.ts";
import sheetCss from "./sheet.css?inline";
import { t } from "../i18n/translate.ts";

// Makes the finished files: one HTML document for the printer or to keep, or
// a picture of each page. They have their styles and font inside.

export type Print = {
  plan: Plan;
  titles: Titles;
  // A font family of the page, and whether pairs such as != become one symbol.
  font: string;
  ligatures: boolean;
};
export const maxPictures = 50;

const policy =
  "default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'";

export const sheetStyles = ({ font, ligatures }: Print) =>
  `:root, :host { --print-font: ${font}; }
${sheetCss}
.sheet * { font-variant-ligatures: ${ligatures ? "normal" : "none"}; }`;

// The font may be any that Clover offers, so its files are looked up in the
// styles of the page.
async function fontFaces(font: string) {
  const family = (name: string) => name.trim().replace(/["']/g, "");
  const wanted = family(font.split(",")[0]);
  const faces = [...document.styleSheets]
    // Reading a sheet from another site, as a browser extension can add, fails.
    .filter(({ href }) => !href || href.startsWith(location.origin))
    .flatMap((sheet) =>
      [...sheet.cssRules]
        .filter((rule) => rule instanceof CSSFontFaceRule)
        .filter(
          ({ style }) =>
            family(style.getPropertyValue("font-family")) === wanted,
        )
        .map(async ({ style }) => {
          const [, address] =
            /url\(["']?([^"')]+)["']?\)/.exec(style.getPropertyValue("src")) ??
            [];
          if (!address) return "";
          const file = await dataUrl(
            new URL(address, sheet.href ?? document.baseURI).href,
          );
          const range = style.getPropertyValue("unicode-range");
          return `@font-face { font-family: "${wanted}"; font-style: ${
            style.getPropertyValue("font-style") || "normal"
          }; font-weight: ${
            style.getPropertyValue("font-weight") || "400"
          }; ${range ? `unicode-range: ${range}; ` : ""}src: url("${file}"); }`;
        }),
    );
  // A missing file, for example offline, leaves the next font of the family.
  return (await Promise.allSettled(faces))
    .map((face) => (face.status === "fulfilled" ? face.value : ""))
    .join("\n");
}

// Lets the page react between many pages.
const pause = () => new Promise((resolve) => setTimeout(resolve));

async function allPages({ plan, titles }: Print) {
  const pages: string[] = [];
  for (let i = 0; i < plan.pages.length; i++) {
    pages.push(pageHtml(plan, i, titles));
    if (i % 20 === 19) await pause();
  }
  return pages;
}

/** Everything as one HTML document, for printing or for a browser. */
export async function printDocument(print: Print) {
  const { options } = print.plan;
  const [faces, pages] = await Promise.all([
    fontFaces(print.font),
    allPages(print),
  ]);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(print.titles.title)}</title>
<style>${faces}
${sheetStyles(print)}
body { margin: 0; }
@page {
  size: ${paperSizes[options.paper].name} ${
    options.landscape ? "landscape" : "portrait"
  };
  margin: 0;
}
@media print {
  .sheet:not(:last-child) { break-after: page; }
  html:has(.colors-dark) { background: #0e111a; }
}
@media screen {
  html { background: ${options.colors === "dark" ? "#05070c" : "#dfe5ec"}; }
  body { display: grid; justify-content: safe center; gap: 18px; padding: 18px; }
  .sheet { box-shadow: 0 2px 14px #0e111a30; }
}
</style>
</head>
<body>
${pages.join("\n")}
</body>
</html>
`;
}

/** A PNG picture of each page, sharp enough for a large screen. */
export async function pagePictures(
  print: Print,
  progress: (done: number) => void,
) {
  const styles = `${await fontFaces(print.font)}\n${sheetStyles(print)}`;
  const { plan } = print;
  const pictures: Blob[] = [];
  for (let i = 0; i < plan.pages.length; i++) {
    // Points as CSS pixels.
    const width = Math.round((plan.layout.width * 4) / 3);
    const height = Math.round((plan.pages[i].height * 4) / 3);
    const scale = 2;
    const parsed = new DOMParser().parseFromString(
      pageHtml(plan, i, print.titles),
      "text/html",
    );
    const style = parsed.createElement("style");
    style.textContent = styles;
    parsed.body.prepend(style);
    parsed.body.style.margin = "0";
    const body = new XMLSerializer().serializeToString(parsed.body);
    const image = new Image();
    image.src =
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${
          height * scale
        }" viewBox="0 0 ${width} ${height}"><foreignObject width="${width}" height="${height}">${body}</foreignObject></svg>`,
      );
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    pictures.push(
      await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (blob) =>
            blob
              ? resolve(blob)
              : reject(Error(t("The picture is too large."))),
          "image/png",
        ),
      ),
    );
    progress(i + 1);
  }
  return pictures;
}
