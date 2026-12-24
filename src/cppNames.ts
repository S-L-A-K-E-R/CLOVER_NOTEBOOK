// The names that the compiler, the linker and the browser show for C++, such as
// "std::__2::vector<int, std::__2::allocator<int>> geo::read<int>(char const*)".

const sheltered = [
  "operator()",
  "operator<<=",
  "operator>>=",
  "operator<=>",
  "operator<<",
  "operator>>",
  "operator<=",
  "operator>=",
  "operator->*",
  "operator->",
  "operator<",
  "operator>",
  "(anonymous namespace)",
];
// Characters that no name has.
const shelter = (text: string) =>
  sheltered.reduce(
    (result, name, i) =>
      result.replaceAll(name, String.fromCharCode(0xe000 + i)),
    text,
  );
const reveal = (text: string) =>
  text.replace(
    /[\ue000-\ue00c]/g,
    (character) => sheltered[character.charCodeAt(0) - 0xe000],
  );

function withoutTemplates(text: string) {
  let result = "",
    depth = 0;
  for (const character of text) {
    if (character === "<") depth++;
    if (!depth) result += character;
    if (character === ">" && depth) depth--;
  }
  return result;
}

/** "geo::read" for the example above. */
export function plainName(symbol: string) {
  const named = shelter(
    symbol.replace(/^(?:[a-z-]+ )+(?:for|to) (?=[\w(:])/, ""),
  );
  const name = withoutTemplates(named).replace(/\(.*$/, "").trim();
  const conversion = name.lastIndexOf("operator ");
  const start = name.lastIndexOf(" ", conversion < 0 ? undefined : conversion);
  return reveal(name.slice(start + 1));
}

/** How many parameters it has, or undefined if it is not a function. */
export function parameterCount(symbol: string) {
  const text = withoutTemplates(shelter(symbol));
  const start = text.indexOf("(");
  if (start < 0) return;
  let depth = 0,
    count = 1;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "(") depth++;
    if (text[i] === ")" && !--depth)
      return text.slice(start + 1, i).trim() ? count : 0;
    if (text[i] === "," && depth === 1) count++;
  }
}

/** Shorter, with the names that people write. */
export const readableName = (symbol: string) =>
  symbol
    .replace(/\bstd::__\w+::/g, "std::")
    .replace(
      /\bstd::basic_string<char, std::char_traits<char>, std::allocator<char>\s?>/g,
      "std::string",
    )
    .replace(/, std::allocator<[^<>]*>(?=\s?>)/g, "");
