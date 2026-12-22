// Syntax colors for GNU Make. CodeMirror has no Makefile mode, so this reads
// one line at a time and names each part with a highlighting tag.
import type { StreamParser, StringStream } from "@codemirror/language";

const functions =
  /^(?:abspath|addprefix|addsuffix|and|basename|call|dir|error|eval|file|filter|filter-out|findstring|firstword|flavor|foreach|guile|if|info|intcmp|join|lastword|let|notdir|or|origin|patsubst|realpath|shell|sort|strip|subst|suffix|value|warning|wildcard|word|wordlist|words)(?=\s|$)/;
// A directive's name can also be a variable or a target, as in "include = x".
const notAName = String.raw`(?=\s|$)(?!\s*(?:[+?!:]*=|&?:))`;
const conditional = new RegExp(
  String.raw`^\s*(?:ifn?eq|ifn?def|else|endif)${notAName}`,
);
const directive = new RegExp(
  String.raw`^(?:ifn?eq|ifn?def|else|endif|[-s]?include|define|endef|undefine|export|unexport|override|private|vpath|load)${notAName}`,
);
const defineStart = /^\s*(?:(?:override|export|private)\s+)*define\s/;
const assignment = /^(?::{0,3}|[+?!])=/;
const targetVariable =
  /^\s*(?:(?:override|export|private)\s+)*[^\s:=#]+\s*(?::{0,3}|[+?!])=/;

type Mode =
  | "directive"
  | "variable" // Names up to "=".
  | "targets" // Names up to ":".
  | "prerequisites"
  | "recipe"
  | "condition"
  | "text"
  | "comment";
type State = {
  mode: Mode;
  // The current line ends with a backslash, so the next one belongs to it.
  continues: boolean;
  // A tab starts a recipe only after a rule.
  inRule: boolean;
  recipeStart: boolean;
  // Open "define" blocks.
  defines: number;
  // What is open: a quote, or a closing bracket after "v" (variable), "f"
  // (function or replacement) or "n" (plain brackets inside a function).
  // Strings only, because CodeMirror copies the array but not its items.
  stack: string[];
  // The next word is a function's name, or the name given to "call".
  expects: "" | "function" | "callee";
};

function endsWithBackslash(line: string) {
  let count = 0;
  while (line[line.length - 1 - count] === "\\") count++;
  return count % 2 === 1;
}

// The first ":" or "=" outside references decides what a line is.
function lineKind(line: string): "variable" | "targets" | undefined {
  const closers: string[] = [];
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "\\") i++;
    else if (c === "$") {
      const next = line[++i];
      if (next === "(") closers.push(")");
      else if (next === "{") closers.push("}");
    } else if (closers.length) {
      const closer = closers[closers.length - 1];
      if (c === closer) closers.pop();
      else if (c === (closer === ")" ? "(" : "{")) closers.push(closer);
    } else if (c === "#") return;
    else if (c === "=") return "variable";
    else if (c === ":")
      return /^:{1,3}=/.test(line.slice(i, i + 4)) ? "variable" : "targets";
  }
}

function startLine(line: string, state: State) {
  const continued = state.continues;
  state.continues = endsWithBackslash(line);
  if (continued) return;
  state.stack = [];
  state.expects = "";
  state.recipeStart = false;
  if (state.defines) {
    if (/^\s*endef(?=\s|#|$)/.test(line)) {
      state.defines--;
      state.mode = "directive";
    } else if (defineStart.test(line)) {
      state.defines++;
      state.mode = "directive";
    } else {
      state.mode = "recipe";
      state.recipeStart = true;
    }
    return;
  }
  if (state.inRule && line.startsWith("\t")) {
    state.mode = "recipe";
    state.recipeStart = true;
    return;
  }
  // A condition or a comment can stand between two lines of a recipe.
  if (conditional.test(line)) {
    state.mode = "directive";
    return;
  }
  if (/^\s*(?:#|$)/.test(line)) {
    state.mode = "text";
    return;
  }
  if (directive.test(line.trimStart())) {
    state.mode = "directive";
    state.inRule = false;
    if (defineStart.test(line)) state.defines++;
    return;
  }
  // A list of targets can continue on the next line before its ":".
  const kind = lineKind(line) ?? (state.continues ? "targets" : "text");
  state.mode = kind;
  state.inRule = kind === "targets";
}

function readDirective(stream: StringStream, state: State) {
  const word = (stream.match(directive) as RegExpMatchArray | null)?.[0];
  if (!word) {
    state.mode = "text";
    return null;
  }
  const rest = stream.string.slice(stream.pos).trimStart();
  if (directive.test(rest)) state.mode = "directive";
  else if (/^ifn?eq$/.test(word)) state.mode = "condition";
  else if (
    /^(?:ifn?def|define|undefine|export|unexport|override|private)$/.test(word)
  )
    state.mode = "variable";
  else state.mode = "text";
  return "keyword";
}

function readDollar(stream: StringStream, state: State) {
  stream.next();
  const next = stream.next();
  if (!next) return null;
  if (next === "$") return "escape";
  if (next === "(" || next === "{") {
    const isFunction = functions.test(stream.string.slice(stream.pos));
    state.stack.push((isFunction ? "f" : "v") + (next === "(" ? ")" : "}"));
    if (isFunction) state.expects = "function";
  }
  return "macroName";
}

// Color a quote only when it closes, so an apostrophe in a sentence does not
// turn the rest of the line into a string.
function opensString(stream: StringStream, state: State) {
  const quote = stream.peek();
  if (quote !== '"' && quote !== "'") return false;
  if (quote === "'" && /\w/.test(stream.string[stream.pos - 1] ?? ""))
    return false;
  if (state.mode === "recipe" && state.continues) return true;
  const rest = stream.string.slice(stream.pos + 1);
  return quote === "'" ? rest.includes("'") : /^(?:[^"\\]|\\.)*"/.test(rest);
}

function readString(stream: StringStream, state: State, quote: string) {
  if (stream.eat(quote)) state.stack.pop();
  else if (quote === '"' && stream.eat("\\")) stream.next();
  else if (!stream.match(quote === '"' ? /^[^"\\$]+/ : /^[^'$]+/))
    stream.next();
  return "string";
}

function readReference(stream: StringStream, state: State, top: string) {
  const [kind, closer] = top;
  if (stream.eat(closer)) {
    state.stack.pop();
    return kind === "n" ? null : "macroName";
  }
  if (kind === "v") {
    // $(SOURCES:.c=.o) replaces text after the variable's name.
    if (stream.eat(":")) {
      state.stack[state.stack.length - 1] = "f" + closer;
      return "operator";
    }
    if (!stream.match(/^[^\s:$(){}]+/)) stream.next();
    return "macroName";
  }
  if (stream.eat(closer === ")" ? "(" : "{")) {
    state.stack.push("n" + closer);
    return null;
  }
  if (stream.eat(",")) return "punctuation";
  if (stream.eat("\\")) stream.next();
  else if (!stream.match(/^[^\s$"'\\(){},]+/)) stream.next();
  return null;
}

function readWord(stream: StringStream, state: State) {
  if (state.mode === "variable") {
    if (stream.match(assignment)) {
      state.mode = "text";
      return "operator";
    }
    if (!stream.match(/^[^\s$#=:+?!\\]+/)) stream.next();
    return "macroName";
  }
  if (state.mode === "targets") {
    if (stream.match(/^&?::?/)) {
      const rest = stream.string.slice(stream.pos);
      if (!targetVariable.test(rest)) state.mode = "prerequisites";
      else
        state.mode = directive.test(rest.trimStart())
          ? "directive"
          : "variable";
      return "operator";
    }
    const special = stream.match(/^\.[A-Z_]+(?=[\s:]|$)/);
    if (special) return "keyword";
    if (!stream.match(/^[^\s$#:&\\]+/)) stream.next();
    return "variableName.function";
  }
  if (state.mode === "prerequisites") {
    if (stream.eat(";")) {
      state.mode = "recipe";
      state.recipeStart = true;
      return "operator";
    }
    if (stream.eat("|") || stream.eat(":")) return "operator";
    if (!stream.match(/^[^\s$#;|:\\]+/)) stream.next();
    return null;
  }
  if (state.mode === "condition") {
    if (stream.match(/^[(),]/)) return "bracket";
    if (!stream.match(/^[^\s$#"'(),\\]+/)) stream.next();
    return null;
  }
  // In a shell command, "#" inside a word is an ordinary character.
  const word = state.mode === "recipe" ? /^[^\s$"'\\]+/ : /^[^\s$#"'\\]+/;
  if (!stream.match(word)) stream.next();
  return null;
}

export const makefile: StreamParser<State> = {
  name: "makefile",
  startState: () => ({
    mode: "text",
    continues: false,
    inRule: false,
    recipeStart: false,
    defines: 0,
    stack: [],
    expects: "",
  }),
  blankLine(state) {
    startLine("", state);
  },
  token(stream, state) {
    if (stream.sol()) startLine(stream.string, state);
    if (state.mode === "comment") {
      stream.skipToEnd();
      return "comment";
    }
    if (stream.eatSpace()) return null;

    const top = state.stack[state.stack.length - 1];
    const afterSpace = /^$|\s/.test(stream.string[stream.pos - 1] ?? "");
    if (stream.peek() === "#" && !top) {
      if (state.mode !== "recipe") {
        // Make continues a comment after a backslash. A shell does not.
        state.mode = "comment";
        stream.skipToEnd();
        return "comment";
      }
      if (afterSpace) {
        stream.skipToEnd();
        return "comment";
      }
    }
    if (state.mode === "directive") return readDirective(stream, state);
    if (state.recipeStart) {
      state.recipeStart = false;
      if (stream.match(/^[@+-]+/)) return "operator";
    }
    if (state.expects === "function") {
      const name = (stream.match(functions) as RegExpMatchArray | null)?.[0];
      state.expects = name === "call" ? "callee" : "";
      return "variableName.function";
    }
    if (state.expects === "callee") {
      state.expects = "";
      if (stream.match(/^[^\s$(){},]+/)) return "variableName.function";
    }
    if (stream.peek() === "$") return readDollar(stream, state);
    if (top === '"' || top === "'") return readString(stream, state, top);
    if (stream.peek() === "\\" && stream.pos === stream.string.length - 1) {
      stream.next();
      return "operator";
    }
    if (top?.[0] !== "v" && opensString(stream, state)) {
      state.stack.push(stream.next()!);
      return "string";
    }
    if (top) return readReference(stream, state, top);
    if (stream.eat("\\")) {
      stream.next();
      return null;
    }
    return readWord(stream, state);
  },
  languageData: { commentTokens: { line: "#" } },
};
