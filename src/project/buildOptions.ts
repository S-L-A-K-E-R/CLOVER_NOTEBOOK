// What a build file tells the compiler, as far as it can be read without
// running anything.
export type BuildOptions = {
  // Paths from the workspace root, without those that lead out of it.
  include: string[];
  // "NAME" or "NAME=value".
  defines: string[];
};

// Marks a value that only a real build knows, such as the answer of a command.
export const unknown = "\0";

/** Splits a command line into words like a shell, and takes the quotes away. */
export function shellWords(line: string) {
  const words: string[] = [];
  let word: string | undefined;
  let quote = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = "";
      else if (c === "\\" && quote === '"' && /["\\$`]/.test(line[i + 1] ?? ""))
        word += line[++i];
      else word += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      word ??= "";
    } else if (/\s/.test(c)) {
      if (word !== undefined) words.push(word);
      word = undefined;
    } else word = (word ?? "") + (c === "\\" ? (line[++i] ?? "") : c);
  }
  if (word !== undefined) words.push(word);
  return words;
}

/** The folders and defines among the options of a compiler. */
export function compilerOptions(words: string[]) {
  const include: string[] = [];
  const defines: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const [, option, attached] =
      /^(-I|-isystem|-iquote|-idirafter|-D)(.*)$/s.exec(words[i]) ?? [];
    if (!option) continue;
    const value = attached || words[++i];
    if (!value || value.includes(unknown)) continue;
    if (option !== "-D") include.push(value);
    else if (isDefine(value)) defines.push(value);
  }
  return { include, defines };
}

export const isDefine = (text: string) =>
  /^[A-Za-z_]\w*(\([^()]*\))?(=[^\n]*)?$/.test(text);
export const defineName = (text: string) => /^\w*/.exec(text)![0];
