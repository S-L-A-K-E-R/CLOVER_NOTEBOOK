// How a text file is stored outside the editor. Inside Clover its text always
// uses "\n" and has no byte order mark, so offsets match the editor's.
export type TextFormat = {
  bom?: true;
  eol?: "\r\n";
  encoding?: "windows-1252";
  // The exact text of a file with mixed line endings, used until it is edited.
  original?: string;
};
export type FormattedText = { source: string; format?: TextFormat };

const unixLines = (text: string) => text.replace(/\r\n?/g, "\n");

export function splitFormat(text: string, encoding?: "windows-1252") {
  const format: TextFormat = encoding ? { encoding } : {};
  if (!encoding && text.startsWith("\uFEFF")) {
    format.bom = true;
    text = text.slice(1);
  }
  const source = unixLines(text);
  if (source !== text) {
    const windows = text.match(/\r\n/g)?.length ?? 0;
    if (windows * 2 >= source.split("\n").length - 1) format.eol = "\r\n";
    if (withEol(source, format) !== text) format.original = text;
  }
  const result: FormattedText = { source };
  if (Object.keys(format).length) result.format = format;
  return result;
}

const withEol = (source: string, format?: TextFormat) =>
  format?.eol ? source.replaceAll("\n", format.eol) : source;

export function joinFormat({ source, format }: FormattedText) {
  const original = format?.original;
  const text =
    original !== undefined && unixLines(original) === source
      ? original
      : withEol(source, format);
  return (format?.bom ? "\uFEFF" : "") + text;
}

// Bytes 0x80 to 0x9F. The five unassigned ones keep their value, as browsers do.
const windows1252 = "€\x81‚ƒ„…†‡ˆ‰Š‹Œ\x8dŽ\x8f\x90‘’“”•–—˜™š›œ\x9džŸ";

// The byte for one character, or -1.
function windowsByte(char: string) {
  const code = char.charCodeAt(0);
  if (code < 0x80 || (code >= 0xa0 && code <= 0xff)) return code;
  const index = windows1252.indexOf(char);
  return index < 0 ? -1 : 0x80 + index;
}

function encodeWindows1252(text: string) {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const byte = windowsByte(text[i]);
    if (byte < 0) return undefined;
    bytes[i] = byte;
  }
  return bytes;
}

// Undefined means that the bytes are not text.
export function decodeText(bytes: Uint8Array): FormattedText | undefined {
  if (bytes.includes(0)) return undefined;
  try {
    return splitFormat(
      new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes),
    );
  } catch {
    // Older C sources often hold accents in a single-byte encoding. Control
    // characters that no text file uses mean that this is something else.
    const text = Array.from(bytes, (byte) =>
      byte >= 0x80 && byte < 0xa0
        ? windows1252[byte - 0x80]
        : String.fromCharCode(byte),
    ).join("");
    return /[\x01-\x08\x0b\x0e-\x19\x1c-\x1f\x7f]/.test(text)
      ? undefined
      : splitFormat(text, "windows-1252");
  }
}

// A character that Windows-1252 lacks turns the file into UTF-8 instead of
// being lost.
export function encodeText(text: FormattedText): Uint8Array {
  const joined = joinFormat(text);
  return (
    (text.format?.encoding && encodeWindows1252(joined)) ||
    new TextEncoder().encode(joined)
  );
}

export const encodingName = ({ source, format }: FormattedText) =>
  format?.encoding && encodeWindows1252(source) ? "Windows-1252" : "UTF-8";
