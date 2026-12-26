// Reads numbers and names from a compiled program, one after the other.
export function reader(bytes: Uint8Array, at = 0) {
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

/** The parts of a WebAssembly program, with where the contents of each start. */
export function wasmSections(wasm: Uint8Array) {
  const sections: { kind: number; name: string; start: number; end: number }[] =
    [];
  const read = reader(wasm, 8);
  while (read.at < wasm.length) {
    const kind = read.byte();
    const end = read.unsigned() + read.at;
    // Only parts of kind 0 have a name.
    const name = kind ? "" : read.name(read.unsigned());
    sections.push({ kind, name, start: read.at, end });
    read.at = end;
  }
  return sections;
}
