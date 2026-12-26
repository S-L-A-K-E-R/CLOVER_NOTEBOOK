// Reads the variables of a stopped program: what a value is in one line, and
// what is inside of it.
import { msg } from "../../i18n/translate.ts";
import type { DebugInfo, Field, Machine, Type } from "./debugInfo.ts";
import { libraryView } from "./libraryTypes.ts";

/** Something in memory, or a result that is only known here. */
export type Item = {
  type: Type;
  at?: number;
  value?: bigint | number;
  bits?: Field["bits"];
};
/** One line in the list of what is inside. */
export type Part = { name: string } & (
  | { item: Item }
  // A range of a long array.
  | { of: Item; from: number; to: number; step: number }
);
/** Said instead of a value. The page translates it. */
export class Unreadable extends Error {}

export type Reader = Machine & {
  memory: () => ArrayBuffer;
  info: DebugInfo;
  /** The name of a function by its place in the table of functions. */
  functionName: (index: number) => string | undefined;
};

const perGroup = 100;
const longestText = 200;
const mostInOneLine = 90;

export const isText = (type: Type) =>
  type.kind === "number" && type.of === "character" && type.size === 1;

export function values(machine: Reader) {
  const view = () => new DataView(machine.memory());
  function check(at: number, size: number) {
    if (at <= 0 || at + size > machine.memory().byteLength)
      throw new Unreadable(msg("Outside of the memory of the program"));
  }

  /** A number, a character, a pointer or an enumeration. */
  function scalar(item: Item): bigint | number {
    if (item.value !== undefined) return item.value;
    const { type, bits } = item;
    const at = item.at!;
    if (bits) {
      const bytes = Math.ceil(((bits.first % 8) + bits.count) / 8);
      const start = at + Math.floor(bits.first / 8);
      check(start, bytes);
      let whole = 0n;
      for (let index = bytes; index; index--)
        whole = (whole << 8n) | BigInt(view().getUint8(start + index - 1));
      whole >>= BigInt(bits.first % 8);
      const signed =
        (type.kind === "number" && type.of === "signed") ||
        (type.kind === "choice" && type.signed);
      return signed
        ? BigInt.asIntN(bits.count, whole)
        : BigInt.asUintN(bits.count, whole);
    }
    check(at, type.size);
    if (type.kind === "number" && type.of === "float") {
      if (type.size === 4) return view().getFloat32(at, true);
      if (type.size === 8) return view().getFloat64(at, true);
      return longDouble(at);
    }
    let whole = 0n;
    for (let index = type.size; index; index--)
      whole = (whole << 8n) | BigInt(view().getUint8(at + index - 1));
    const signed =
      (type.kind === "number" &&
        (type.of === "signed" ||
          (type.of === "character" && isSigned(type)))) ||
      (type.kind === "choice" && type.signed);
    return signed ? BigInt.asIntN(type.size * 8, whole) : whole;
  }
  const isSigned = (type: Type) => type.name.replace("const ", "") === "char";
  // 128 bits, of which a JavaScript number keeps the first 53.
  function longDouble(at: number) {
    const high = view().getBigUint64(at + 8, true);
    const exponent = Number((high >> 48n) & 0x7fffn);
    const part = high & 0xffffffffffffn;
    const sign = high >> 63n ? -1 : 1;
    if (exponent === 0x7fff) return part ? NaN : sign * Infinity;
    if (!exponent) return sign * 0;
    return (
      sign *
      (1 +
        Number(part) / 2 ** 48 +
        Number(view().getBigUint64(at, true)) / 2 ** 112) *
      2 ** (exponent - 16383)
    );
  }
  const address = (item: Item) => Number(scalar(item)) >>> 0;

  /** What a pointer or reference leads to. */
  function target(item: Item): Item {
    const { type } = item;
    if (type.kind !== "pointer" && type.kind !== "reference") return item;
    return { type: type.to, at: address(item) };
  }
  const direct = (item: Item): Item =>
    item.type.kind === "reference" ? direct(target(item)) : item;

  const escaped: Record<string, string> = {
    "\n": "\\n",
    "\r": "\\r",
    "\t": "\\t",
    "\0": "\\0",
    '"': '\\"',
    "\\": "\\\\",
  };
  const quoted = (text: string) =>
    '"' +
    // eslint-disable-next-line no-control-regex
    text.replace(/["\\\x00-\x1f\x7f]/g, (sign) => {
      const code = sign.charCodeAt(0).toString(16).padStart(2, "0");
      return escaped[sign] ?? "\\x" + code;
    }) +
    '"';
  function text(at: number, length?: number) {
    check(at, 1);
    const all = new Uint8Array(machine.memory());
    let end = at + (length ?? longestText);
    if (length === undefined) {
      const zero = all.subarray(at, end).indexOf(0);
      if (zero >= 0) end = at + zero;
      else length = longestText + 1;
    }
    end = Math.min(end, at + longestText, all.length);
    const shown = new TextDecoder().decode(all.subarray(at, end));
    return quoted(shown) + ((length ?? 0) > longestText ? "…" : "");
  }

  function describeNumber(type: Type, value: bigint | number) {
    if (typeof value === "number") {
      if (Object.is(value, -0)) return "-0";
      const single = type.size === 4 ? Number(value.toPrecision(7)) : value;
      return String(single).replace("Infinity", "inf").replace("NaN", "nan");
    }
    if (type.kind === "choice") {
      const name = type.choices.get(BigInt.asIntN(64, value));
      if (name) return `${name} (${value})`;
      // Several choices of one bit each.
      let left = value;
      const found = [...type.choices].filter(([bit]) => {
        if (bit <= 0n || (left & bit) !== bit) return false;
        left &= ~bit;
        return true;
      });
      return found.length && !left
        ? `${found.map(([, name]) => name).join(" | ")} (${value})`
        : String(value);
    }
    if (type.kind !== "number") return String(value);
    if (type.of === "bool")
      return value === 0n ? "false" : value === 1n ? "true" : String(value);
    if (type.of !== "character") return String(value);
    const code = Number(BigInt.asUintN(32, value));
    if (type.size === 1 && (code < 32 || code > 126)) {
      const sign = escaped[String.fromCharCode(code & 255)];
      return sign && code < 128 ? `${value} '${sign}'` : String(value);
    }
    if (code > 0x10ffff) return String(value);
    const sign = String.fromCodePoint(code);
    return `${value} '${sign === "'" || sign === "\\" ? "\\" + sign : sign}'`;
  }

  /** A value in one line. */
  function describe(given: Item, depth = 0): string {
    const item = direct(given);
    const { type } = item;
    switch (type.kind) {
      case "number":
      case "choice":
        return describeNumber(type, scalar(item));
      case "pointer": {
        const at = address(item);
        if (!at) return "NULL";
        const place = "0x" + at.toString(16);
        const { to } = type;
        if (to.kind === "function")
          return machine.functionName(at) ?? `${place}`;
        if (isText(to)) {
          try {
            return `${place} ${text(at)}`;
          } catch {
            return place;
          }
        }
        return place;
      }
      case "array": {
        if (isText(type.of) && type.count)
          return arrayText(item.at!, type.count);
        const shown: string[] = [];
        let length = 0;
        for (let index = 0; index < type.count; index++) {
          if (depth > 1 || length > mostInOneLine / (depth + 1)) {
            shown.push("…");
            break;
          }
          const next = describe(element(item, index), depth + 1);
          shown.push(next);
          length += next.length + 2;
        }
        return `{${shown.join(", ")}}`;
      }
      case "record": {
        const special = libraryView(tools, item);
        if (special?.text !== undefined) return special.text;
        if (special) {
          const { size, items } = special;
          if (depth > 1) return `{…}`;
          const shown = joined(
            items(0, Math.min(size, 30)).map(({ name, item }) =>
              special.named
                ? `${name} = ${describe(item, depth + 1)}`
                : describe(item, depth + 1),
            ),
            size,
            depth,
          );
          return special.single ? (size ? shown.slice(1, -1) : "empty") : shown;
        }
        if (type.declared)
          throw new Unreadable(msg("Its type is not known here"));
        if (depth > 1) return "{…}";
        const fields = plainFields(item);
        return joined(
          fields.map(({ name, item }) => {
            try {
              return `${name} = ${describe(item, depth + 1)}`;
            } catch {
              return `${name} = ?`;
            }
          }),
          fields.length,
          depth,
        );
      }
      default:
        return "";
    }
  }
  function joined(parts: string[], count: number, depth: number) {
    const most = mostInOneLine / (depth + 1);
    const shown: string[] = [];
    let length = 0;
    for (const part of parts) {
      if (length > most) break;
      shown.push(part);
      length += part.length + 2;
    }
    if (shown.length < count) shown.push("…");
    return `{${shown.join(", ")}}`;
  }
  // An array of characters with a text in it, or the first ones.
  function arrayText(at: number, count: number) {
    check(at, count);
    const all = new Uint8Array(machine.memory(), at, count);
    const zero = all.indexOf(0);
    return text(at, zero < 0 ? count : zero);
  }

  const element = (item: Item, index: number): Item => {
    const type = item.type as Type & { of: Type };
    return { type: type.of, at: item.at! + index * type.of.size };
  };
  /** Fields with those of parts that have no name, but without base classes. */
  function plainFields(item: Item): { name: string; item: Item }[] {
    if (item.type.kind !== "record") return [];
    return item.type.fields.flatMap((field) => {
      const inner = {
        type: field.type,
        at: item.at! + field.at,
        bits: field.bits,
      };
      if (field.base) return [{ name: field.type.name, item: inner }];
      if (/^_vptr/.test(field.name)) return [];
      if (field.name) return [{ name: field.name, item: inner }];
      return plainFields(inner);
    });
  }
  /** Looks for a field in an object, its base classes and its parts. */
  function field(item: Item, name: string): Item | undefined {
    const { type } = item;
    if (type.kind !== "record") return undefined;
    for (const own of type.fields) {
      const inner = { type: own.type, at: item.at! + own.at, bits: own.bits };
      if (own.name === name && !own.base) return inner;
      if (own.base || !own.name) {
        const found = field(inner, name);
        if (found) return found;
      }
    }
    return undefined;
  }

  // The whole object behind a pointer to one of its base classes. Its class
  // writes its own name into the program for that.
  function whole(item: Item): Item {
    const { type } = item;
    if (type.kind !== "record" || item.at === undefined) return item;
    const table = field(item, "_vptr$" + type.full.split("::").pop());
    const hidden = table ?? pointerToTable(item);
    if (!hidden) return item;
    try {
      const at = address(hidden);
      const offset = view().getInt32(at - 8, true);
      const about = view().getUint32(at - 4, true);
      const nameAt = view().getUint32(about + 4, true);
      const name = readableName(text(nameAt).slice(1, -1));
      const real = name && machine.info.recordNamed(name);
      return real ? { type: real, at: item.at + offset } : item;
    } catch {
      return item;
    }
  }
  function pointerToTable(item: Item): Item | undefined {
    if (item.type.kind !== "record") return undefined;
    for (const own of item.type.fields) {
      const inner = { type: own.type, at: item.at! + own.at };
      if (/^_vptr/.test(own.name)) return inner;
      const found = own.base ? pointerToTable(inner) : undefined;
      if (found) return found;
    }
    return undefined;
  }

  /** What to list below an item. Empty if nothing is inside. */
  function inside(given: Item): Part[] {
    const item = direct(given);
    const { type } = item;
    if (type.kind === "pointer") {
      const { to } = type;
      if (to.kind === "function" || to.kind === "nothing" || !address(item))
        return [];
      const real = whole(target(item));
      if (real.type.kind === "record" && !libraryView(tools, real)) {
        if (real.type.declared) return [];
        check(real.at!, real.type.size);
        const parts = inside(real);
        return real.type === to
          ? parts
          : [{ name: real.type.name, item: real }];
      }
      if (isText(to)) return [];
      check(real.at!, real.type.size);
      return [{ name: "*", item: real }];
    }
    if (type.kind === "array") return range(item, 0, type.count);
    if (type.kind !== "record") return [];
    const special = libraryView(tools, item);
    if (special?.text !== undefined) return [];
    if (special) {
      if (special.size > perGroup) return range(item, 0, special.size);
      return special.items(0, special.size);
    }
    return plainFields(item);
  }
  /** The elements of a long list come in groups. */
  function range(of: Item, from: number, to: number): Part[] {
    const count = to - from;
    if (count <= perGroup) {
      if (of.type.kind === "array")
        return Array.from({ length: count }, (_, index) => ({
          name: `[${from + index}]`,
          item: element(of, from + index),
        }));
      return libraryView(tools, of)?.items(from, to) ?? [];
    }
    let step = perGroup;
    while (step * perGroup < count) step *= perGroup;
    const groups: Part[] = [];
    for (let start = from; start < to; start += step) {
      const end = Math.min(to, start + step);
      groups.push({
        name: `[${start} … ${end - 1}]`,
        of,
        from: start,
        to: end,
        step,
      });
    }
    return groups;
  }
  const open = (part: Part) =>
    "item" in part ? inside(part.item) : range(part.of, part.from, part.to);
  function hasInside(part: Part) {
    if ("of" in part) return true;
    const item = direct(part.item);
    const { type } = item;
    if (type.kind === "array") return type.count > 0 && !isText(type.of);
    if (type.kind === "record") {
      const special = libraryView(tools, item);
      return special
        ? special.text === undefined && special.size > 0
        : plainFields(item).length > 0;
    }
    if (type.kind !== "pointer" || isText(type.to)) return false;
    return (
      type.to.kind !== "function" &&
      type.to.kind !== "nothing" &&
      !(type.to.kind === "record" && type.to.declared) &&
      address(item) > 0 &&
      address(item) < machine.memory().byteLength
    );
  }

  const tools = {
    view,
    check,
    scalar,
    address,
    target,
    direct,
    field,
    text,
    describe: (item: Item) => describe(item, 1),
  };
  return { ...tools, describe, inside, open, hasInside, element, whole };
}
export type Tools = Pick<
  ReturnType<typeof values>,
  | "view"
  | "check"
  | "scalar"
  | "address"
  | "target"
  | "direct"
  | "field"
  | "text"
  | "describe"
>;

/** "N3app6SquareE" to "app::Square". Templates stay unknown. */
export function readableName(mangled: string) {
  const inner = /^N(.*)E$/.exec(mangled)?.[1] ?? mangled;
  const names: string[] = [];
  let rest = inner;
  while (rest) {
    const length = /^\d+/.exec(rest)?.[0];
    if (!length) return undefined;
    names.push(rest.slice(length.length, length.length + Number(length)));
    rest = rest.slice(length.length + Number(length));
  }
  return names.join("::");
}
