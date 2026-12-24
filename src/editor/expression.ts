import { arrayLimit, type Scalar, type Values } from "../runtime/watch.ts";
import { t } from "../i18n/translate.ts";

type Value = Scalar | Scalar[];
type Evaluate = (values: Values) => Value;
const precedence = new Map(
  Object.entries({
    "==": 1,
    "!=": 1,
    "<": 2,
    "<=": 2,
    ">": 2,
    ">=": 2,
    "+": 3,
    "-": 3,
    "*": 4,
    "/": 4,
    "%": 4,
  }),
);

function scalar(value: Value) {
  if (Array.isArray(value)) throw Error(t("Choose an array element"));
  return value;
}
function binary(op: string, left: Value, right: Value): Scalar {
  const a = scalar(left),
    b = scalar(right);
  if (op === "==") return BigInt(a == b);
  if (op === "!=") return BigInt(a != b);
  if (op === ">") return BigInt(a > b);
  if (op === "<") return BigInt(a < b);
  if (op === ">=") return BigInt(a >= b);
  if (op === "<=") return BigInt(a <= b);
  if ((op === "/" || op === "%") && (b === 0 || b === 0n))
    throw Error(t("Division by zero"));
  if (typeof a === "bigint" && typeof b === "bigint") {
    switch (op) {
      case "+":
        return a + b;
      case "-":
        return a - b;
      case "*":
        return a * b;
      case "/":
        return a / b;
      case "%":
        return a % b;
    }
  }
  switch (op) {
    case "+":
      return Number(a) + Number(b);
    case "-":
      return Number(a) - Number(b);
    case "*":
      return Number(a) * Number(b);
    case "/":
      return Number(a) / Number(b);
  }
  throw Error(t("Remainder requires integers"));
}

// Bounded, read-only expression grammar. No user text is executed as C or JS.
export function expression(source: string): Evaluate {
  if (source.length > 120 || /\+\+|--|\/\*|\/\//.test(source))
    throw Error(t("Use a short, read-only expression."));
  const tokens =
    source.match(
      /[a-zA-Z_]\w*|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|==|!=|>=|<=|\S/g,
    ) ?? [];
  let i = 0;
  function expect(s: string) {
    if (tokens[i++] !== s) throw Error(t("Expected {value}", { value: s }));
  }
  function atom(): Evaluate {
    const token = tokens[i++];
    if (!token) throw Error(t("Expected a value"));
    if (token === "(") {
      const next = parse(1);
      expect(")");
      return next;
    }
    if (token === "-" || token === "+" || token === "!") {
      const operand = atom();
      return (values) => {
        const x = scalar(operand(values));
        return token === "-" ? -x : token === "!" ? BigInt(!x) : x;
      };
    }
    if (/^[\d.]/.test(token) && Number.isFinite(Number(token))) {
      const n = /^\d+$/.test(token) ? BigInt(token) : Number(token);
      return () => n;
    }
    if (!/^[a-zA-Z_]\w*$/.test(token)) throw Error(t("Unsupported expression"));
    const read = (values: Values) => {
      const x = values.get(token);
      if (x === undefined) throw Error(t("{token} unavailable", { token }));
      return x;
    };
    if (tokens[i] !== "[") return read;
    i++;
    const index = parse(1);
    expect("]");
    return (values) => {
      const array = read(values),
        n = scalar(index(values));
      if (!Array.isArray(array))
        throw Error(t("{token} is not an array", { token }));
      if (
        typeof n !== "bigint" ||
        n < 0n ||
        n >= Math.min(array.length, arrayLimit)
      )
        throw Error(t("Outside captured array"));
      return array[Number(n)];
    };
  }
  function parse(min: number): Evaluate {
    let result = atom();
    while ((precedence.get(tokens[i]) ?? 0) >= min) {
      const op = tokens[i++],
        lhs = result,
        rhs = parse(precedence.get(op)! + 1);
      result = (values) => binary(op, lhs(values), rhs(values));
    }
    return result;
  }
  const read = parse(1);
  if (i !== tokens.length)
    throw Error(
      t("Use names, numbers, arithmetic, comparisons or array indexes."),
    );
  return read;
}

export function displayValue(value: Value): string {
  return Array.isArray(value)
    ? "[" +
        value.slice(0, arrayLimit).join(", ") +
        (value.length > arrayLimit ? ", …" : "") +
        "]"
    : String(value);
}
