// Says which line of the source an instruction of a program is from. Clang
// writes a table for that into the program, .debug_line in DWARF 4, if asked.
export type CodeLine = { file: string; line: number; column: number };

function reader(bytes: Uint8Array, at = 0) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  return {
    get at() {
      return at;
    },
    set at(place: number) {
      at = place;
    },
    byte: () => bytes[at++],
    signedByte: () => view.getInt8(at++),
    half: () => view.getUint16((at += 2) - 2, true),
    word: () => view.getUint32((at += 4) - 4, true),
    unsigned() {
      let value = 0;
      for (let scale = 1; ; scale *= 128) {
        const byte = bytes[at++];
        value += (byte & 127) * scale;
        if (!(byte & 128)) return value;
      }
    },
    signed() {
      let value = 0;
      for (let scale = 1; ; scale *= 128) {
        const byte = bytes[at++];
        value += (byte & 127) * scale;
        if (!(byte & 128)) return byte & 64 ? value - scale * 128 : value;
      }
    },
    text() {
      const end = bytes.indexOf(0, at);
      const text = decoder.decode(bytes.subarray(at, end));
      at = end + 1;
      return text;
    },
    name(length: number) {
      at += length;
      return decoder.decode(bytes.subarray(at - length, at));
    },
  };
}

type Row = { address: number; end: boolean } & CodeLine;

// One program of the table describes one source file with its headers.
function readUnit(table: Uint8Array, start: number, rows: Row[]) {
  const read = reader(table, start);
  const length = read.word();
  const end = read.at + length;
  const version = read.half();
  if (version < 2 || version > 4) return end;
  const headerLength = read.word();
  const program = read.at + headerLength;
  const shortest = read.byte();
  if (version === 4) read.byte();
  read.byte();
  const lineBase = read.signedByte();
  const lineRange = read.byte();
  const firstSpecial = read.byte();
  const lengths = [0];
  for (let code = 1; code < firstSpecial; code++) lengths.push(read.byte());
  const folders = [""];
  while (table[read.at]) folders.push(read.text());
  read.byte();
  const files = [""];
  const addFile = () => {
    const name = read.text();
    const folder = folders[read.unsigned()] ?? "";
    read.unsigned();
    read.unsigned();
    files.push((folder && !name.startsWith("/") ? folder + "/" : "") + name);
  };
  while (table[read.at]) addFile();

  read.at = program;
  const fresh = () => ({ address: 0, file: 1, line: 1, column: 0 });
  let state = fresh();
  const add = (last = false) =>
    rows.push({
      address: state.address,
      file: (files[state.file] ?? "").replace(/^(\.\/)+/, ""),
      line: state.line,
      column: state.column,
      end: last,
    });
  while (read.at < end) {
    const code = read.byte();
    if (code >= firstSpecial) {
      const step = code - firstSpecial;
      state.address += Math.floor(step / lineRange) * shortest;
      state.line += lineBase + (step % lineRange);
      add();
    } else if (code === 0) {
      const size = read.unsigned();
      const next = read.at + size;
      const kind = read.byte();
      if (kind === 1) {
        add(true);
        state = fresh();
      } else if (kind === 2) state.address = read.word();
      else if (kind === 3) addFile();
      read.at = next;
    } else if (code === 1) add();
    else if (code === 2) state.address += read.unsigned() * shortest;
    else if (code === 3) state.line += read.signed();
    else if (code === 4) state.file = read.unsigned();
    else if (code === 5) state.column = read.unsigned();
    else if (code === 8)
      state.address += Math.floor((255 - firstSpecial) / lineRange) * shortest;
    else if (code === 9) state.address += read.half();
    // Something new or without a meaning here: skip what it is given.
    else for (let left = lengths[code]; left; left--) read.unsigned();
  }
  return end;
}

/**
 * Finds lines by the address that browsers write into the stack of an error,
 * which counts from the start of the file.
 */
export function debugLines(wasm: Uint8Array) {
  let code = 0;
  let table: Uint8Array | undefined;
  const read = reader(wasm, 8);
  while (read.at < wasm.length) {
    const kind = read.byte();
    const size = read.unsigned();
    const start = read.at;
    if (kind === 10) code = start;
    if (kind === 0 && read.name(read.unsigned()) === ".debug_line")
      table = wasm.subarray(read.at, start + size);
    read.at = start + size;
  }
  const rows: Row[] = [];
  if (table)
    for (let at = 0; at < table.length;) at = readUnit(table, at, rows);
  // Functions that the linker left out all claim to be at the start.
  const sorted = rows
    .filter((row) => row.address > 0 && row.address < 0xfffffff0)
    .sort((a, b) => a.address - b.address || Number(b.end) - Number(a.end));
  return (address: number): CodeLine | undefined => {
    const place = address - code;
    let low = 0,
      high = sorted.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (sorted[middle].address <= place) low = middle + 1;
      else high = middle;
    }
    const row = sorted[low - 1];
    if (!row || row.end) return undefined;
    // Line 0 stands for what Clang added. The line before is the closest.
    let known = low - 1;
    while (known > 0 && !sorted[known].line && !sorted[known - 1].end) known--;
    const { file, line, column } = sorted[known];
    return line ? { file, line, column } : undefined;
  };
}
