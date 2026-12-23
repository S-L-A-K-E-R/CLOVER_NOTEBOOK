// Writes small PDFs for the tests. Coordinates start at the bottom left.

type TestPage = {
  lines: string[];
  width?: number;
  height?: number;
  rotate?: number;
  /** A link over the first line, to a page (from 0) or to an address. */
  link?: number | string;
};

export function makePdf(pages: TestPage[]): Uint8Array<ArrayBuffer> {
  const objects: string[] = [];
  const add = (body: string) => objects.push(body);
  // Two objects for each page follow the first three.
  const pageObject = (index: number) => 4 + index * 2;
  add("<</Type/Catalog/Pages 2 0 R>>");
  add(
    `<</Type/Pages/Count ${pages.length}/Kids[${pages
      .map((_, i) => `${pageObject(i)} 0 R`)
      .join(" ")}]>>`,
  );
  add("<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>");
  pages.forEach(({ lines, width = 400, height = 500, rotate = 0, link }, i) => {
    const top = height - 60;
    const goal =
      typeof link === "number"
        ? `/Dest[${pageObject(link)} 0 R/XYZ 0 null null]`
        : `/A<</S/URI/URI(${link})>>`;
    const note =
      link === undefined
        ? ""
        : `/Annots[<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[40 ${top - 5} 240 ${top + 18}]${goal}>>]`;
    add(
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${width} ${height}]/Rotate ${rotate}` +
        `/Resources<</Font<</F 3 0 R>>>>/Contents ${pageObject(i) + 1} 0 R${note}>>`,
    );
    const text = `BT /F 18 Tf 24 TL 40 ${top} Td ${lines
      .map((line) => `(${line}) Tj T*`)
      .join(" ")} ET`;
    add(`<</Length ${text.length}>>stream\n${text}\nendstream`);
  });
  // The second line tells other programs that the file is not text.
  let file = "%PDF-1.4\n%\xff\xfe\xfd\xfc\n";
  const offsets = objects.map((body, i) => {
    const offset = file.length;
    file += `${i + 1} 0 obj${body}endobj\n`;
    return offset;
  });
  const table = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets)
    file += `${String(offset).padStart(10, "0")} 00000 n \n`;
  file += `trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${table}\n%%EOF`;
  return Uint8Array.from(file, (letter) => letter.charCodeAt(0));
}
