import { t } from "../i18n/translate.ts";
// Prints an HTML document through the browser's print window, where the user can
// also save it as a PDF.

let frame: HTMLIFrameElement | undefined;

export async function printPage(html: string, title: string) {
  // The last one stays until now, because some browsers return from print()
  // while they still read the page.
  frame?.remove();
  const address = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const page = document.createElement("iframe");
  frame = page;
  // Scripts stay off, whatever the document contains.
  page.setAttribute("sandbox", "allow-same-origin allow-modals");
  page.setAttribute("aria-hidden", "true");
  page.tabIndex = -1;
  // Out of sight but laid out as wide as a sheet of A4. Browsers print nothing
  // from a frame with `display: none`.
  page.style.cssText =
    "position:fixed;top:0;left:-300mm;width:210mm;height:297mm;border:0;visibility:hidden";
  await new Promise<void>((resolve, reject) => {
    page.onload = () => resolve();
    page.onerror = () => reject(Error(t("The page could not be prepared.")));
    page.src = address;
    document.body.append(page);
  }).finally(() => URL.revokeObjectURL(address));
  const inside = page.contentDocument!;
  // Browsers only start to load a font once they draw with it, which can be after
  // this. Formulas would then be measured in another font.
  await Promise.allSettled([...inside.fonts].map((font) => font.load()));
  fitFormulas(inside);

  // Browsers suggest the title of one of the two pages as the PDF's file name.
  const before = document.title;
  document.title = title;
  try {
    page.contentWindow!.print();
  } finally {
    document.title = before;
  }
}

// A formula can't continue on the next line, so one that is too wide shrinks.
function fitFormulas(page: Document) {
  for (const formula of page.querySelectorAll<HTMLElement>(".math-display")) {
    let size = 100;
    // Small letters can take more room than their size says, because some
    // systems round their widths. So look again after shrinking.
    for (let tries = 0; tries < 5; tries++) {
      const { clientWidth, scrollWidth } = formula;
      if (scrollWidth <= clientWidth) break;
      size *= (clientWidth / scrollWidth) * 0.98;
      formula.style.fontSize = `${size}%`;
    }
  }
}
