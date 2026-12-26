// Reads what Clang writes into a program for debuggers (DWARF 4): its functions,
// their variables and where each is in memory, and what every type looks like.
import { reader, wasmSections } from "../bytes.ts";

export type Field = {
  // Empty for a part without a name, whose fields count as those around it.
  name: string;
  type: Type;
  at: number;
  // For fields that share bytes, counted from the first bit of the whole.
  bits?: { first: number; count: number };
  base?: boolean;
};
type Common = { name: string; size: number };
export type Type =
  | (Common & {
      kind: "number";
      of: "signed" | "unsigned" | "float" | "bool" | "character";
    })
  | (Common & { kind: "pointer" | "reference"; to: Type })
  | (Common & {
      kind: "record";
      fields: Field[];
      // The types that a template was made with.
      given: Type[];
      declared: boolean;
      // With the namespaces and classes it is in.
      full: string;
    })
  | (Common & { kind: "array"; of: Type; count: number })
  | (Common & {
      kind: "choice";
      choices: Map<bigint, string>;
      signed: boolean;
    })
  | (Common & { kind: "function" | "nothing" });

export type Variable = {
  name: string;
  type: Type;
  line: number;
  file: string;
  /** Finds it in memory, given where the variables of its function are. */
  place: (base: number, machine: Machine) => number | undefined;
};
export type Scope = {
  variables: Variable[];
  inner: Scope[];
  // From the first address up to the second, which is not in it.
  ranges: [number, number][];
};
export type CodeFunction = Scope & {
  name: string;
  file: string;
  line: number;
  // Where WebAssembly keeps the place of its variables.
  base: { kind: "local" | "global"; index: number } | undefined;
  // Made by Clang, so that there is nothing to see in it.
  implicit: boolean;
  // Where its instructions start.
  start: number;
};
export type Machine = {
  word: (at: number) => number;
  /** A global of WebAssembly, which places of variables count from. */
  global: (index: number) => number | undefined;
};
export type DebugInfo = ReturnType<typeof debugInfo>;

type Value = number | bigint | string | Uint8Array | true;
type Entry = {
  tag: number;
  at: number;
  values: Map<number, Value>;
  parent?: Entry;
  children: Entry[];
  unit: Unit;
};
type Unit = { start: number; files: string[]; top: Entry; low: number };

const tags = {
  arrayType: 0x01,
  classType: 0x02,
  enumeration: 0x04,
  parameter: 0x05,
  block: 0x0b,
  member: 0x0d,
  pointer: 0x0f,
  reference: 0x10,
  structure: 0x13,
  functionType: 0x15,
  typedef: 0x16,
  union: 0x17,
  inheritance: 0x1c,
  memberPointer: 0x1f,
  subrange: 0x21,
  baseType: 0x24,
  constant: 0x26,
  enumerator: 0x28,
  function: 0x2e,
  templateType: 0x2f,
  variable: 0x34,
  volatile: 0x35,
  restrict: 0x37,
  namespace: 0x39,
  rvalueReference: 0x42,
  atomic: 0x47,
  templatePack: 0x4107,
};
const wrappers = [
  tags.typedef,
  tags.constant,
  tags.volatile,
  tags.restrict,
  tags.atomic,
];
const names = {
  location: 0x02,
  name: 0x03,
  size: 0x0b,
  bitSize: 0x0d,
  lines: 0x10,
  low: 0x11,
  high: 0x12,
  constant: 0x1c,
  upperBound: 0x2f,
  count: 0x37,
  fieldAt: 0x38,
  file: 0x3a,
  line: 0x3b,
  declaration: 0x3c,
  encoding: 0x3e,
  base: 0x40,
  specification: 0x47,
  type: 0x49,
  ranges: 0x55,
  origin: 0x31,
  linkName: 0x6e,
  implicit: 0x34,
  external: 0x3f,
  firstBit: 0x6b,
};

const nothing: Type = { kind: "nothing", name: "void", size: 0 };

/** Shortens the names of the C++ library to what people write. */
export function plainTypeName(name: string) {
  let short = name.replace(/\b__\d+::/g, "");
  // Arguments that nobody writes, because they have a default.
  const usual = /, std::(allocator|less|default_delete|hash|equal_to)</g;
  for (let found; (found = usual.exec(short));) {
    let end = usual.lastIndex;
    for (let open = 1; open && end < short.length; end++)
      open += short[end] === "<" ? 1 : short[end] === ">" ? -1 : 0;
    short = short.slice(0, found.index) + short.slice(end);
    usual.lastIndex = found.index;
  }
  return short
    .replace(
      /std::basic_string<char, std::char_traits<char>\s*>/g,
      "std::string",
    )
    .replace(
      /std::basic_string_view<char, std::char_traits<char>\s*>/g,
      "std::string_view",
    )
    .replace(/, 4294967295UL>/g, ">")
    .replace(/\b(\d+)UL\b/g, "$1")
    .replace(/ +>/g, ">");
}

/** Only reads the source files that `isOwn` accepts, with all they include. */
export function debugInfo(
  wasm: Uint8Array,
  filesOf: (unit: number) => string[],
  isOwn: (file: string) => boolean,
) {
  const sections = new Map(
    wasmSections(wasm).map(({ name, start, end }) => [
      name,
      wasm.subarray(start, end),
    ]),
  );
  const none = new Uint8Array();
  const info = sections.get(".debug_info") ?? none;
  const shapesPart = sections.get(".debug_abbrev") ?? none;
  const texts = reader(sections.get(".debug_str") ?? none);
  const rangesPart = reader(sections.get(".debug_ranges") ?? none);
  const entries = new Map<number, Entry>();
  const units: Unit[] = [];
  // Texts repeat a lot, and most are never looked at.
  const known = new Map<number, string>();
  const textAt = (at: number) => {
    let text = known.get(at);
    if (text === undefined) {
      texts.at = at;
      known.set(at, (text = texts.text()));
    }
    return text;
  };

  type Shape = { tag: number; inner: boolean; parts: [number, number][] };
  const shapeLists = new Map<number, Map<number, Shape>>();
  function shapesAt(start: number) {
    let shapes = shapeLists.get(start);
    if (shapes) return shapes;
    shapes = new Map();
    const read = reader(shapesPart, start);
    for (let code; (code = read.unsigned());) {
      const tag = read.unsigned();
      const inner = !!read.byte();
      const parts: [number, number][] = [];
      for (;;) {
        const name = read.unsigned();
        const form = read.unsigned();
        if (!name && !form) break;
        parts.push([name, form]);
      }
      shapes.set(code, { tag, inner, parts });
    }
    shapeLists.set(start, shapes);
    return shapes;
  }

  const read = reader(info);
  function readValue(form: number, unit: number): Value {
    const block = (length: number) => {
      read.at += length;
      return info.subarray(read.at - length, read.at);
    };
    switch (form) {
      case 0x01:
      case 0x06:
      case 0x17:
        return read.word();
      case 0x03:
        return block(read.half());
      case 0x04:
        return block(read.word());
      case 0x05:
        return read.half();
      case 0x07:
      case 0x20: {
        const low = BigInt(read.word());
        return low | (BigInt(read.word()) << 32n);
      }
      case 0x08:
        return read.text();
      case 0x09:
      case 0x18:
        return block(read.unsigned());
      case 0x0a:
        return block(read.byte());
      case 0x0b:
      case 0x0c:
        return read.byte();
      case 0x0d:
        return read.signed();
      case 0x0e:
        return textAt(read.word());
      case 0x0f:
        return read.unsigned();
      case 0x10:
        return read.word();
      case 0x11:
        return unit + read.byte();
      case 0x12:
        return unit + read.half();
      case 0x13:
        return unit + read.word();
      case 0x15:
        return unit + read.unsigned();
      case 0x19:
        return true;
      default:
        throw Error("Unknown form " + form);
    }
  }

  while (read.at < info.length) {
    const start = read.at;
    const end = read.word() + read.at;
    const version = read.half();
    const shapes = version === 4 ? shapesAt(read.word()) : undefined;
    read.byte();
    const unit = { start, files: [""] } as Unit;
    let parent: Entry | undefined;
    while (shapes && read.at < end) {
      const at = read.at;
      const shape = shapes.get(read.unsigned());
      if (!shape) {
        parent = parent?.parent;
        if (!parent) break;
        continue;
      }
      const values = new Map<number, Value>();
      for (const [name, form] of shape.parts)
        values.set(name, readValue(form, start));
      const entry = { tag: shape.tag, at, values, parent, children: [], unit };
      if (parent) parent.children.push(entry);
      else {
        unit.top = entry;
        unit.low = Number(values.get(names.low) ?? 0);
        unit.files = filesOf(Number(values.get(names.lines) ?? -1));
        // The C library has thousands of entries that nobody can look at.
        if (!unit.files.some(isOwn)) break;
        units.push(unit);
      }
      entries.set(at, entry);
      if (shape.inner) parent = entry;
    }
    read.at = end;
  }

  const number = (entry: Entry, name: number) => {
    const value = entry.values.get(name);
    return typeof value === "number" || typeof value === "bigint"
      ? Number(value)
      : undefined;
  };
  // A definition outside of its class only says which declaration it is of.
  const declared = (entry: Entry) =>
    entries.get(
      number(entry, names.specification) ?? number(entry, names.origin) ?? -1,
    );
  const nameOf = (entry: Entry): string => {
    const own = entry.values.get(names.name);
    if (typeof own === "string") return own;
    const first = declared(entry);
    return first ? nameOf(first) : "";
  };
  const groups = [tags.namespace, tags.classType, tags.structure, tags.union];
  function fullName(entry: Entry): string {
    let name = nameOf(entry);
    const start = declared(entry) ?? entry;
    for (let around = start.parent; around; around = around.parent)
      if (groups.includes(around.tag) && nameOf(around))
        name = nameOf(around) + "::" + name;
    return name;
  }
  const fileOf = (entry: Entry): string => {
    const index = number(entry, names.file);
    if (index !== undefined) return entry.unit.files[index] ?? "";
    const first = declared(entry);
    return first ? fileOf(first) : "";
  };
  const lineOf = (entry: Entry): number => {
    const first = declared(entry);
    return number(entry, names.line) ?? (first ? lineOf(first) : 0);
  };

  const types = new Map<number, Type>();
  let typesByName: Map<string, Entry> | undefined;
  /** Any type that the program gives a name, as `(name *)` in a watch needs. */
  function typeNamed(name: string): Type | undefined {
    if (!typesByName) {
      typesByName = new Map();
      for (const entry of entries.values())
        if (
          (entry.tag === tags.enumeration || entry.tag === tags.typedef) &&
          entry.values.has(names.name)
        )
          typesByName.set(fullName(entry), entry);
    }
    const found = typesByName.get(name);
    return recordNamed(name) ?? (found && typeAt(found.at));
  }
  let constants: Map<string, { type: Type; value: bigint }> | undefined;
  /** The value of a name in an enumeration. */
  function constantNamed(name: string) {
    if (!constants) {
      constants = new Map();
      for (const entry of entries.values()) {
        if (entry.tag !== tags.enumeration) continue;
        const type = typeAt(entry.at);
        const before = fullName(entry).replace(/[^:]*$/, "");
        if (type.kind !== "choice") continue;
        for (const [value, own] of type.choices) {
          constants.set(before + own, { type, value });
          constants.set(fullName(entry) + "::" + own, { type, value });
        }
      }
    }
    return constants.get(name);
  }
  // Structures by name, because a file can know only that one exists.
  let recordsByName: Map<string, Entry> | undefined;
  function recordNamed(name: string): Type | undefined {
    if (!recordsByName) {
      recordsByName = new Map();
      for (const entry of entries.values())
        if (
          groups.includes(entry.tag) &&
          entry.tag !== tags.namespace &&
          !entry.values.has(names.declaration) &&
          entry.values.has(names.name)
        )
          recordsByName.set(fullName(entry), entry);
    }
    const found = recordsByName.get(name);
    return found && typeAt(found.at);
  }
  const typeOf = (entry: Entry): Type => {
    const at = number(entry, names.type);
    if (at !== undefined) return typeAt(at);
    const first = declared(entry);
    return first ? typeOf(first) : nothing;
  };
  function typeAt(at: number): Type {
    let type = types.get(at);
    if (!type) {
      const entry = entries.get(at);
      if (!entry) return nothing;
      type = readType(entry);
      types.set(at, type);
    }
    return type;
  }
  /** Adds a mark where the name of a variable would be, as in `int (*)[3]`. */
  function around({ kind, name }: Type, mark: string) {
    if (/\([*&]+\)/.test(name))
      return name.replace(/(?<=\([*&]+)\)/, mark + ")");
    if (kind === "function") return name.replace(" (", ` (${mark})(`);
    if (kind === "array") return name.replace("[", ` (${mark})[`);
    return name + (/[*&]$/.test(name) ? "" : " ") + mark;
  }
  const nameless = (entry: Entry) =>
    entry.children.some((child) => nameOf(child) === "operator()")
      ? "lambda"
      : entry.tag === tags.union
        ? "union"
        : "struct";
  function readType(entry: Entry): Type {
    const { tag } = entry;
    const size = number(entry, names.size) ?? 0;
    if (wrappers.includes(tag)) {
      const inner = typeOf(entry);
      const name = nameOf(entry);
      if (tag === tags.typedef)
        // Types of the C++ library use names that mean nothing outside of it.
        return /^std::/.test(fullName(entry)) || /::/.test(inner.name)
          ? inner
          : { ...inner, name };
      return tag === tags.constant && inner.kind !== "pointer"
        ? { ...inner, name: "const " + inner.name.replace(/^const /, "") }
        : inner;
    }
    switch (tag) {
      case tags.baseType: {
        const kinds = {
          2: "bool",
          4: "float",
          5: "signed",
          6: "character",
          7: "unsigned",
          8: "character",
          16: "character",
        } as const;
        const encoding = number(entry, names.encoding) as keyof typeof kinds;
        const of = kinds[encoding];
        const name = nameOf(entry);
        return of ? { kind: "number", name, size, of } : { ...nothing, name };
      }
      case tags.pointer:
      case tags.reference:
      case tags.rvalueReference: {
        const type = {
          kind: tag === tags.pointer ? "pointer" : "reference",
          name: "",
          size: 4,
          to: nothing,
        } as Type & { to: Type };
        // Before what it points to, because that can lead back here.
        types.set(entry.at, type);
        type.to = typeOf(entry);
        const mark =
          tag === tags.pointer ? "*" : tag === tags.reference ? "&" : "&&";
        type.name = around(type.to, mark);
        return type;
      }
      case tags.structure:
      case tags.classType:
      case tags.union: {
        const full = fullName(entry);
        if (entry.values.has(names.declaration)) {
          const whole = recordNamed(full);
          if (whole) return whole;
        }
        const type: Type = {
          kind: "record",
          name: plainTypeName(full).replace(/(^|::)$/, "$1" + nameless(entry)),
          full,
          size,
          fields: [],
          given: [],
          declared: entry.values.has(names.declaration),
        };
        types.set(entry.at, type);
        for (const child of entry.children) {
          if (child.tag === tags.templateType) type.given.push(typeOf(child));
          if (child.tag === tags.templatePack)
            for (const one of child.children)
              if (one.tag === tags.templateType) type.given.push(typeOf(one));
          if (child.tag !== tags.member && child.tag !== tags.inheritance)
            continue;
          // Static members are not part of an object.
          if (
            child.values.has(names.declaration) ||
            child.values.has(names.external)
          )
            continue;
          const count = number(child, names.bitSize);
          const first = number(child, names.firstBit);
          type.fields.push({
            name: nameOf(child),
            type: typeOf(child),
            at: number(child, names.fieldAt) ?? 0,
            ...(count !== undefined && first !== undefined
              ? { bits: { first, count } }
              : {}),
            ...(child.tag === tags.inheritance ? { base: true } : {}),
          });
        }
        return type;
      }
      case tags.arrayType: {
        const sizes = entry.children
          .filter((child) => child.tag === tags.subrange)
          .map(
            (child) =>
              number(child, names.count) ??
              (number(child, names.upperBound) ?? -1) + 1,
          );
        const inner = typeOf(entry);
        const base = inner.name.replace(/\[.*$/, "");
        const rest = inner.name.slice(base.length);
        return sizes.reduceRight<Type>(
          (of, count, index) => ({
            kind: "array",
            of,
            count,
            size: count * of.size,
            name:
              base +
              sizes
                .slice(index)
                .map((many) => `[${many || ""}]`)
                .join("") +
              rest,
          }),
          inner,
        );
      }
      case tags.enumeration: {
        const inner =
          number(entry, names.type) === undefined ? undefined : typeOf(entry);
        const signed = inner?.kind === "number" && inner.of === "signed";
        const choices = new Map<bigint, string>();
        for (const child of entry.children) {
          const value = child.values.get(names.constant);
          if (typeof value === "number" || typeof value === "bigint")
            choices.set(BigInt.asIntN(64, BigInt(value)), nameOf(child));
        }
        const name = plainTypeName(fullName(entry));
        return { kind: "choice", name, size, choices, signed };
      }
      case tags.functionType: {
        const given = entry.children
          .filter((child) => child.tag === tags.parameter)
          .map((child) => typeOf(child).name);
        const name = `${typeOf(entry).name} (${given.join(", ") || "void"})`;
        return { kind: "function", name, size: 0 };
      }
      case tags.memberPointer:
        return { ...nothing, name: "pointer to member", size };
      default:
        return { ...nothing, name: nameOf(entry) || "void", size };
    }
  }

  function placeOf(entry: Entry): Variable["place"] | undefined {
    const steps = entry.values.get(names.location);
    if (!(steps instanceof Uint8Array)) return undefined;
    return (base, machine) => {
      const step = reader(steps);
      const stack: number[] = [];
      while (step.at < steps.length) {
        const code = step.byte();
        if (code === 0x03) stack.push(step.word());
        else if (code === 0x91) stack.push(base + step.signed());
        else if (code === 0x23) stack.push(stack.pop()! + step.unsigned());
        else if (code === 0x06) stack.push(machine.word(stack.pop()!));
        else if (code === 0x0c) stack.push(step.word());
        else if (code === 0x10) stack.push(step.unsigned());
        else if (code === 0x11) stack.push(step.signed());
        else if (code === 0x22) stack.push(stack.pop()! + stack.pop()!);
        else if (code >= 0x30 && code <= 0x4f) stack.push(code - 0x30);
        else if (code === 0xed && step.byte() === 3) {
          const start = machine.global(step.word());
          if (start === undefined) return undefined;
          stack.push(start);
        } else return undefined;
      }
      return stack.pop();
    };
  }
  function rangesOf(entry: Entry): [number, number][] {
    const low = number(entry, names.low);
    const high = number(entry, names.high);
    if (low !== undefined && high !== undefined) return [[low, low + high]];
    const start = number(entry, names.ranges);
    if (start === undefined) return [];
    const found: [number, number][] = [];
    let base = entry.unit.low;
    rangesPart.at = start;
    for (;;) {
      const from = rangesPart.word();
      const to = rangesPart.word();
      if (!from && !to) return found;
      if (from === 0xffffffff) base = to;
      else found.push([base + from, base + to]);
    }
  }
  function variable(entry: Entry): Variable[] {
    const place = placeOf(entry);
    const name = nameOf(entry);
    if (!place || !name) return [];
    let type: Type | undefined;
    return [
      {
        name,
        // Most variables are never looked at.
        get type() {
          return (type ??= typeOf(entry));
        },
        line: lineOf(entry),
        file: fileOf(entry),
        place,
      },
    ];
  }
  function scope(entry: Entry): Scope {
    const found: Scope = { variables: [], inner: [], ranges: rangesOf(entry) };
    for (const child of entry.children)
      if (child.tag === tags.variable || child.tag === tags.parameter)
        found.variables.push(...variable(child));
      else if (child.tag === tags.block) found.inner.push(scope(child));
    return found;
  }

  // Clang makes two of a constructor or destructor, where the first only calls
  // the second.
  const linkNames = new Set<Value | undefined>();
  for (const entry of entries.values())
    if (entry.tag === tags.function && entry.values.has(names.low))
      linkNames.add(entry.values.get(names.linkName));
  function isImplicit(entry: Entry) {
    if ((declared(entry) ?? entry).values.has(names.implicit)) return true;
    const name = entry.values.get(names.linkName);
    if (typeof name !== "string") return false;
    const second = name.replace(/([CD])[01](?=E)/, "$12");
    return second !== name && linkNames.has(second);
  }

  const functions = new Map<number, CodeFunction>();
  const globals: Variable[] = [];
  for (const entry of entries.values()) {
    if (entry.tag === tags.function) {
      const start = number(entry, names.low);
      if (!start || start >= 0xfffffff0) continue;
      const base = entry.values.get(names.base);
      let kept: CodeFunction["base"];
      if (base instanceof Uint8Array && base[0] === 0xed) {
        const step = reader(base, 1);
        const kind = step.byte();
        if (kind === 0) kept = { kind: "local", index: step.unsigned() };
        if (kind === 1) kept = { kind: "global", index: step.unsigned() };
        if (kind === 3) kept = { kind: "global", index: step.word() };
      }
      let inner: Scope | undefined;
      const whole = () => (inner ??= scope(entry));
      functions.set(start, {
        name: plainTypeName(fullName(entry)) || "?",
        file: fileOf(entry),
        line: lineOf(entry),
        base: kept,
        implicit: isImplicit(entry),
        start,
        ranges: rangesOf(entry),
        get variables() {
          return whole().variables;
        },
        get inner() {
          return whole().inner;
        },
      });
    } else if (
      entry.tag === tags.variable &&
      entry.parent &&
      (entry.parent === entry.unit.top || entry.parent.tag === tags.namespace)
    )
      globals.push(
        ...variable(entry).map((found) =>
          Object.defineProperty(found, "name", { value: fullName(entry) }),
        ),
      );
  }
  return { functions, globals, recordNamed, typeNamed, constantNamed };
}
