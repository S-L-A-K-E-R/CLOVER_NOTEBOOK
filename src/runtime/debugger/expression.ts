// Works out watches and the conditions of breakpoints, such as `list->size > 3`,
// with the types and rules of C. It never changes the program and calls none of
// its functions.
import { msg } from "../../i18n/translate.ts";
import type { Type } from "./debugInfo.ts";
import type { Item, Tools } from "./values.ts";
import { libraryView } from "./libraryTypes.ts";

/** Something that a watch can't do. The page translates it. */
export class Unsupported extends Error {}

type Names = {
  find: (name: string) => Item | undefined;
  /** A structure or a type of the program. */
  type: (name: string) => Type | undefined;
};
type Numeric = Type & { kind: "number" };

const numeric = (name: string, size: number, of: Numeric["of"]): Numeric => ({
  kind: "number",
  name,
  size,
  of,
});
const int = numeric("int", 4, "signed");
const double = numeric("double", 8, "float");
const boolean = numeric("bool", 1, "bool");
const plainTypes: Record<string, Numeric> = {
  char: numeric("char", 1, "character"),
  "signed char": numeric("signed char", 1, "signed"),
  "unsigned char": numeric("unsigned char", 1, "unsigned"),
  short: numeric("short", 2, "signed"),
  "unsigned short": numeric("unsigned short", 2, "unsigned"),
  int,
  signed: int,
  unsigned: numeric("unsigned int", 4, "unsigned"),
  "unsigned int": numeric("unsigned int", 4, "unsigned"),
  long: numeric("long", 4, "signed"),
  "unsigned long": numeric("unsigned long", 4, "unsigned"),
  "long long": numeric("long long", 8, "signed"),
  "unsigned long long": numeric("unsigned long long", 8, "unsigned"),
  size_t: numeric("size_t", 4, "unsigned"),
  float: numeric("float", 4, "float"),
  double,
  bool: boolean,
  _Bool: boolean,
};

const token =
  /\s*(?:(0[xX][\da-fA-F]+|0[bB][01]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([uUlLfFzZ]*)|((?:::)?[A-Za-z_]\w*(?:::~?[A-Za-z_]\w*)*)|'((?:[^'\\]|\\.[0-7a-fA-F]*))'|(->|<<|>>|<=|>=|==|!=|&&|\|\||\+\+|--|[-+*/%&|^]=|[-+*/%&|^~!<>?:()[\].=,]))/y;
type Token =
  | { kind: "number"; text: string; ending: string }
  | { kind: "name" | "character" | "mark" | "end"; text: string };

function tokens(text: string) {
  const found: Token[] = [];
  const end = text.trimEnd().length;
  token.lastIndex = 0;
  while (token.lastIndex < end) {
    const at = token.lastIndex;
    const match = token.exec(text);
    if (!match)
      throw new Unsupported(
        /["{}]/.test(text.slice(at))
          ? msg("Texts and braces don't work here")
          : msg("This is not a complete expression"),
      );
    const [, number, ending, name, character, mark] = match;
    if (number !== undefined)
      found.push({
        kind: "number",
        text: number,
        ending: ending.toLowerCase(),
      });
    else if (name) found.push({ kind: "name", text: name.replace(/^::/, "") });
    else if (character !== undefined)
      found.push({ kind: "character", text: character });
    else found.push({ kind: "mark", text: mark });
  }
  found.push({ kind: "end", text: "" });
  return found;
}

const strength: Record<string, number> = {
  "||": 1,
  "&&": 2,
  "|": 3,
  "^": 4,
  "&": 5,
  "==": 6,
  "!=": 6,
  "<": 7,
  ">": 7,
  "<=": 7,
  ">=": 7,
  "<<": 8,
  ">>": 8,
  "+": 9,
  "-": 9,
  "*": 10,
  "/": 10,
  "%": 10,
};
const signs: Record<string, string> = {
  n: "\n",
  r: "\r",
  t: "\t",
  a: "\x07",
  b: "\b",
  f: "\f",
  v: "\v",
};

export function evaluate(
  text: string,
  names: Names,
  tools: Tools & { element: (item: Item, index: number) => Item },
): Item {
  const all = tokens(text);
  let next = 0;
  const is = (mark: string) =>
    all[next].kind === "mark" && all[next].text === mark;
  const take = (mark: string) => is(mark) && !!++next;
  function need(mark: string) {
    if (!take(mark))
      throw new Unsupported(msg("This is not a complete expression"));
  }
  const isFloat = (type: Type) => type.kind === "number" && type.of === "float";
  // Small types become int, as C does before it calculates.
  function promoted(type: Type): Numeric {
    if (type.kind === "choice")
      return type.signed || type.size < 4 ? int : plainTypes["unsigned int"];
    if (type.kind !== "number")
      throw new Unsupported(msg("This needs a number"));
    if (type.of === "float") return type;
    if (type.size < 4) return int;
    return type.of === "signed" || type.of === "unsigned"
      ? type
      : numeric(type.name, type.size, "unsigned");
  }
  function common(left: Type, right: Type): Numeric {
    const one = promoted(left);
    const two = promoted(right);
    if (one.of === "float" || two.of === "float") {
      if (one.of !== "float") return two;
      return two.of === "float" && two.size > one.size ? two : one;
    }
    if (one.size !== two.size) return one.size > two.size ? one : two;
    return one.of === "unsigned" ? one : two;
  }
  /** Fits a number into a type, as a conversion in C does. */
  function converted(type: Type, value: bigint | number): Item {
    if (isFloat(type)) {
      const number = Number(value);
      return { type, value: type.size === 4 ? Math.fround(number) : number };
    }
    if (type.kind === "number" && type.of === "bool")
      return { type, value: value ? 1n : 0n };
    const whole =
      typeof value === "bigint"
        ? value
        : BigInt(Number.isFinite(value) ? Math.trunc(value) : 0);
    const signed =
      (type.kind === "number" &&
        (type.of === "signed" || type.of === "character")) ||
      (type.kind === "choice" && type.signed);
    const bits = (type.size || 4) * 8;
    return {
      type,
      value: signed ? BigInt.asIntN(bits, whole) : BigInt.asUintN(bits, whole),
    };
  }
  /** An array stands for the place of its first element. */
  function used(given: Item): Item {
    const item = tools.direct(given);
    if (item.type.kind === "array")
      return {
        type: {
          kind: "pointer",
          name: item.type.of.name + " *",
          size: 4,
          to: item.type.of,
        },
        value: BigInt(item.at!),
      };
    if (item.type.kind === "record")
      throw new Unsupported(msg("This needs a number"));
    return { type: item.type, value: tools.scalar(item) };
  }
  const truth = (item: Item) => {
    const { value } = used(item);
    return !!value;
  };
  const answer = (value: boolean): Item => ({
    type: boolean,
    value: value ? 1n : 0n,
  });
  function calculate(mark: string, first: Item, second: Item): Item {
    const left = used(first);
    const right = used(second);
    const one = left.value!;
    const two = right.value!;
    if (/^([=!]=|[<>]=?)$/.test(mark)) {
      // Pointers and numbers of different size compare by their value.
      const type =
        left.type.kind === "pointer" || right.type.kind === "pointer"
          ? undefined
          : common(left.type, right.type);
      const a = type ? converted(type, one).value! : one;
      const b = type ? converted(type, two).value! : two;
      return answer(
        mark === "=="
          ? a == b
          : mark === "!="
            ? a != b
            : mark === "<"
              ? a < b
              : mark === ">"
                ? a > b
                : mark === "<="
                  ? a <= b
                  : a >= b,
      );
    }
    if (left.type.kind === "pointer" || right.type.kind === "pointer") {
      const pointer = left.type.kind === "pointer" ? left : right;
      const { type } = pointer;
      const size = BigInt((type.kind === "pointer" && type.to.size) || 1);
      if (left.type.kind === "pointer" && right.type.kind === "pointer") {
        if (mark !== "-") throw new Unsupported(msg("This needs a number"));
        return {
          type: int,
          value: (BigInt(one) - BigInt(two)) / size,
        };
      }
      const other = pointer === left ? right : left;
      if (
        isFloat(other.type) ||
        (mark !== "+" && !(mark === "-" && pointer === left))
      )
        throw new Unsupported(msg("This needs a number"));
      const step = BigInt(other.value!) * size;
      const from = BigInt(pointer.value!);
      return {
        type,
        value: BigInt.asUintN(32, mark === "+" ? from + step : from - step),
      };
    }
    if (mark === "<<" || mark === ">>") {
      const type = promoted(left.type);
      if (isFloat(type) || isFloat(right.type))
        throw new Unsupported(msg("This needs a whole number"));
      const value = BigInt(converted(type, one).value!);
      const by = BigInt.asUintN(6, BigInt(two));
      return converted(type, mark === "<<" ? value << by : value >> by);
    }
    const type = common(left.type, right.type);
    if (type.of === "float") {
      const a = Number(one);
      const b = Number(two);
      if (mark === "+") return converted(type, a + b);
      if (mark === "-") return converted(type, a - b);
      if (mark === "*") return converted(type, a * b);
      if (mark === "/") return converted(type, a / b);
      throw new Unsupported(msg("This needs a whole number"));
    }
    const a = BigInt(converted(type, one).value!);
    const b = BigInt(converted(type, two).value!);
    if ((mark === "/" || mark === "%") && !b)
      throw new Unsupported(msg("Division by zero"));
    const results: Record<string, () => bigint> = {
      "+": () => a + b,
      "-": () => a - b,
      "*": () => a * b,
      "/": () => a / b,
      "%": () => a % b,
      "&": () => a & b,
      "|": () => a | b,
      "^": () => a ^ b,
    };
    return converted(type, results[mark]());
  }

  function pointed(item: Item): Item {
    const from = tools.direct(item);
    if (from.type.kind === "array") return tools.element(from, 0);
    if (from.type.kind === "record") {
      const view = libraryView(tools, from);
      const inner = view?.single && view.items(0, 1)[0]?.item;
      if (!inner) throw new Unsupported(msg("This is not a pointer"));
      return inner.type.kind === "pointer" ? tools.target(inner) : inner;
    }
    if (from.type.kind !== "pointer")
      throw new Unsupported(msg("This is not a pointer"));
    if (from.type.to.kind === "nothing")
      throw new Unsupported(
        msg("A void pointer does not say what it points to"),
      );
    return tools.target(from);
  }
  function member(item: Item, name: string): Item {
    const from = tools.direct(item);
    if (from.type.kind !== "record")
      throw new Unsupported(msg("This is not a structure"));
    const found = tools.field(from, name);
    if (!found) throw new Unsupported(msg("It has no part with this name"));
    return found;
  }
  function indexed(item: Item, index: Item): Item {
    const from = tools.direct(item);
    if (from.type.kind === "record") {
      const view = libraryView(tools, from);
      if (!view || view.text !== undefined || view.named)
        throw new Unsupported(msg("This has no numbered elements"));
      const at = Number(used(index).value);
      const found =
        at >= 0 && at < view.size ? view.items(at, at + 1)[0] : undefined;
      if (!found) throw new Unsupported(msg("There is no such element"));
      return found.item;
    }
    return pointed(calculate("+", from, index));
  }

  /** Reads a type in brackets, or goes back to where it began. */
  function castType(): Type | undefined {
    const start = next;
    if (!take("(")) return undefined;
    const words: string[] = [];
    while (all[next].kind === "name") words.push(all[next++].text);
    const name = words
      .filter(
        (word) => !/^(const|volatile|struct|union|enum|class)$/.test(word),
      )
      .join(" ");
    let type: Type | undefined =
      plainTypes[name.replace(/(?<=long|short) int$/, "")] ??
      (words.length && !names.find(name) ? names.type(name) : undefined);
    while (type && take("*"))
      type = { kind: "pointer", name: type.name + " *", size: 4, to: type };
    if (type && take(")")) return type;
    next = start;
    return undefined;
  }

  function single(): Item {
    const type = castType();
    if (type) {
      const item = single();
      if (type.kind === "pointer")
        return { type, value: BigInt.asUintN(32, BigInt(used(item).value!)) };
      if (type.kind === "record")
        throw new Unsupported(msg("This conversion does not work here"));
      return converted(type, used(item).value!);
    }
    if (is("++") || is("--"))
      throw new Unsupported(msg("This would change a value"));
    if (take("-")) {
      const { type, value } = used(single());
      const of = promoted(type);
      return converted(of, typeof value === "bigint" ? -value : -value!);
    }
    if (take("+")) {
      const { type, value } = used(single());
      return converted(promoted(type), value!);
    }
    if (take("!")) return answer(!truth(single()));
    if (take("~")) {
      const { type, value } = used(single());
      if (typeof value !== "bigint")
        throw new Unsupported(msg("This needs a whole number"));
      return converted(promoted(type), ~value);
    }
    if (take("*")) return pointed(single());
    if (take("&")) {
      const item = tools.direct(single());
      if (item.at === undefined || item.bits)
        throw new Unsupported(msg("This has no address"));
      const { type, at } = item;
      return {
        type: { kind: "pointer", name: type.name + " *", size: 4, to: type },
        value: BigInt(at),
      };
    }
    if (all[next].text === "sizeof" && all[next].kind === "name") {
      next++;
      const type = castType() ?? tools.direct(single()).type;
      return { type: plainTypes.size_t, value: BigInt(type.size) };
    }
    return after(first());
  }
  function first(): Item {
    const part = all[next++];
    if (part.kind === "number") {
      if (/^[^xX]*[.eE]/.test(part.text) && !/^0[bB]/.test(part.text))
        return converted(
          part.ending.includes("f") ? plainTypes.float : double,
          Number(part.text),
        );
      const octal = /^0\d/.test(part.text);
      if (octal && /[89]/.test(part.text))
        throw new Unsupported(msg("This is not a complete expression"));
      const value = BigInt(octal ? "0o" + part.text.slice(1) : part.text);
      const large = part.ending.includes("ll") || value > 0xffffffffn;
      const unsigned =
        part.ending.includes("u") || (!large && value > 0x7fffffffn);
      return converted(
        plainTypes[
          (unsigned ? "unsigned " : "") + (large ? "long long" : "int")
        ],
        value,
      );
    }
    if (part.kind === "character") {
      const [, sign, rest] = /^\\(.)(.*)$/.exec(part.text) ?? [];
      const code = !sign
        ? part.text.codePointAt(0)!
        : sign === "x"
          ? parseInt(rest, 16)
          : /[0-7]/.test(sign)
            ? parseInt(sign + rest, 8)
            : (signs[sign] ?? sign).charCodeAt(0);
      return { type: plainTypes.char, value: BigInt(code) };
    }
    if (part.kind === "name") {
      const found = names.find(part.text);
      if (is("(")) throw new Unsupported(msg("Watches can't call functions"));
      if (found) return found;
      if (part.text === "true" || part.text === "false")
        return answer(part.text === "true");
      if (part.text === "NULL" || part.text === "nullptr")
        return converted(int, 0n);
      throw new Unsupported(msg("There is no variable with this name here"));
    }
    if (part.kind === "mark" && part.text === "(") {
      const inner = whole();
      need(")");
      return inner;
    }
    throw new Unsupported(msg("This is not a complete expression"));
  }
  function after(item: Item): Item {
    for (;;) {
      if (take(".")) item = member(item, partName());
      else if (take("->")) item = member(pointed(item), partName());
      else if (take("[")) {
        const index = whole();
        need("]");
        item = indexed(item, index);
      } else if (is("("))
        throw new Unsupported(msg("Watches can't call functions"));
      else if (is("++") || is("--"))
        throw new Unsupported(msg("This would change a value"));
      else return item;
    }
  }
  function partName() {
    const part = all[next++];
    if (part.kind !== "name")
      throw new Unsupported(msg("This is not a complete expression"));
    return part.text;
  }
  function binary(least: number): Item {
    let left = single();
    for (;;) {
      const mark = all[next];
      const level = mark.kind === "mark" ? strength[mark.text] : undefined;
      if (level === undefined || level < least) return left;
      next++;
      if (mark.text === "&&" || mark.text === "||") {
        // The second part may only make sense if the first one holds.
        const known = truth(left);
        if (known === (mark.text === "||")) {
          skip(level + 1);
          left = answer(known);
        } else left = answer(truth(binary(level + 1)));
      } else left = calculate(mark.text, left, binary(level + 1));
    }
  }
  /** Passes over a part without working it out. */
  function skip(least: number) {
    let open = 0;
    for (; all[next].kind !== "end"; next++) {
      const { kind, text } = all[next];
      if (kind !== "mark") continue;
      if (text === "(" || text === "[") open++;
      else if (text === ")" || text === "]") {
        if (!open--) return;
      } else if (!open && (/^[?:,=]$/.test(text) || strength[text] < least))
        return;
    }
  }
  function whole(): Item {
    const condition = binary(1);
    if (take("?")) {
      const yes = truth(condition);
      if (!yes) skip(0);
      const one = yes ? whole() : undefined;
      need(":");
      if (yes) {
        skip(0);
        return one!;
      }
      return whole();
    }
    if (is("=") || /^[-+*/%&|^]=$/.test(all[next].text))
      throw new Unsupported(msg("This would change a value. Compare with =="));
    return condition;
  }
  const result = whole();
  if (all[next].kind !== "end")
    throw new Unsupported(msg("This is not a complete expression"));
  return result;
}

/** Whether a condition holds. */
export function holds(item: Item, tools: Tools) {
  const { type, value, at } = tools.direct(item);
  if (type.kind === "array") return !!at;
  if (type.kind === "record") throw new Unsupported(msg("This needs a number"));
  return !!(value ?? tools.scalar({ type, at }));
}
