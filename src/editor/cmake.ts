// Syntax colors for CMake. The mode in @codemirror/legacy-modes does not know
// keywords, bracket comments, nested variables or generator expressions.
import type { StreamParser, StringStream } from "@codemirror/language";

const controlFlow =
  /^(?:if|elseif|else|endif|foreach|endforeach|while|endwhile|function|endfunction|macro|endmacro|block|endblock|break|continue|return)$/;
const conditions = /^(?:if|elseif|else|endif|while|endwhile)$/;
const conditionWords =
  /^(?:AND|OR|NOT|COMMAND|POLICY|TARGET|TEST|DEFINED|EXISTS|IS_(?:NEWER_THAN|DIRECTORY|SYMLINK|ABSOLUTE|READABLE|WRITABLE|EXECUTABLE)|MATCHES|IN_LIST|PATH_EQUAL|(?:STR|VERSION_)?(?:LESS|GREATER)(?:_EQUAL)?|(?:STR|VERSION_)?EQUAL)$/;
const constants = /^(?:ON|OFF|TRUE|FALSE|YES|NO)$/i;
const upperCase = /^[A-Z][A-Z0-9_]+$/;
// These commands start with a name that people often write in capitals.
const startsWithName =
  /^(?:project|find_package|add_(?:executable|library|custom_target|subdirectory)|target_\w+)$/;
// Which argument of a command is the name of a variable.
const variableArgument = new Map([
  ["set", 0],
  ["unset", 0],
  ["option", 0],
  ["foreach", 0],
  ["list", 1],
]);

type State = {
  // What is open: '"', "}" after ${ or ">" after $<.
  stack: string[];
  // The end of an open bracket argument or comment, such as "]==]".
  bracketEnd: string;
  bracketStyle: "comment" | "string";
  command: string;
  depth: number;
  // How many arguments of the command have started.
  argument: number;
};

function readBracket(stream: StringStream, state: State) {
  const end = stream.string.indexOf(state.bracketEnd, stream.pos);
  if (end < 0) stream.skipToEnd();
  else {
    stream.pos = end + state.bracketEnd.length;
    state.bracketEnd = "";
  }
  return state.bracketStyle;
}

function openBracket(
  stream: StringStream,
  state: State,
  style: State["bracketStyle"],
) {
  const start = stream.match(/^#?\[(=*)\[/) as RegExpMatchArray | null;
  if (!start) return false;
  state.bracketEnd = "]" + start[1] + "]";
  state.bracketStyle = style;
  return true;
}

// Variables and generator expressions, which also work inside strings.
function readReference(stream: StringStream, state: State) {
  if (stream.match(/^\$(?:ENV|CACHE)?\{/)) {
    state.stack.push("}");
    return "macroName";
  }
  if (stream.match(/^\$<(?:[A-Z_0-9]+(?=[:>]))?/)) {
    state.stack.push(">");
    return "variableName.function";
  }
  const top = state.stack[state.stack.length - 1];
  if (top === "}") {
    if (stream.eat("}")) state.stack.pop();
    else if (!stream.match(/^[^\s${}"()]+/)) return;
    return "macroName";
  }
  if (top === ">") {
    if (stream.eat(">")) {
      state.stack.pop();
      return "variableName.function";
    }
    if (stream.match(/^[:,]/)) return "operator";
  }
}

function readString(stream: StringStream, state: State) {
  if (stream.eat('"')) {
    state.stack.length = state.stack.indexOf('"');
    return "string";
  }
  if (stream.eat("\\")) {
    stream.next();
    return "escape";
  }
  const inExpression = state.stack[state.stack.length - 1] === ">";
  if (!stream.match(inExpression ? /^[^"\\$>:,]+/ : /^[^"\\$]+/)) stream.next();
  return "string";
}

function argumentStyle(word: string, { command, argument }: State) {
  if (constants.test(word)) return "bool";
  if (/^\d+(?:\.\d+)*$/.test(word)) return "number";
  if (conditions.test(command)) {
    if (conditionWords.test(word)) return "keyword";
    return /^[A-Z_][A-Z0-9_]*$/.test(word) ? "macroName" : null;
  }
  const index = argument - 1;
  if (variableArgument.get(command) === index) return "macroName";
  if (/^(?:CMAKE|PROJECT)_\w+$/.test(word)) return "macroName";
  if (index === 0 && startsWithName.test(command)) return null;
  return upperCase.test(word) ? "typeName" : null;
}

export const cmake: StreamParser<State> = {
  name: "cmake",
  startState: () => ({
    stack: [],
    bracketEnd: "",
    bracketStyle: "comment",
    command: "",
    depth: 0,
    argument: 0,
  }),
  token(stream, state) {
    if (state.bracketEnd) return readBracket(stream, state);
    if (stream.sol()) {
      // Only strings, and expressions inside them, continue on a new line.
      if (!state.stack.includes('"')) state.stack = [];
      while (state.stack[state.stack.length - 1] === "}") state.stack.pop();
    }
    if (stream.eatSpace()) return null;

    const quoted = state.stack.includes('"');
    const starts =
      !state.stack.length &&
      /^$|[\s(;]/.test(stream.string[stream.pos - 1] ?? "");
    if (state.depth && starts && !/[()#]/.test(stream.peek()!))
      state.argument++;

    const reference = readReference(stream, state);
    if (reference) return reference;
    if (quoted) return readString(stream, state);

    if (stream.peek() === "#") {
      if (openBracket(stream, state, "comment"))
        return readBracket(stream, state);
      stream.skipToEnd();
      return "comment";
    }
    if (stream.eat("(")) {
      state.depth++;
      return "bracket";
    }
    if (stream.eat(")")) {
      state.depth = Math.max(0, state.depth - 1);
      state.stack = [];
      return "bracket";
    }
    if (!state.depth) {
      const name = stream.match(/^[A-Za-z_]\w*/) as RegExpMatchArray | null;
      if (!name) {
        stream.next();
        return null;
      }
      state.command = name[0].toLowerCase();
      state.argument = 0;
      return controlFlow.test(state.command)
        ? "keyword"
        : "variableName.function";
    }
    if (stream.eat('"')) {
      state.stack.push('"');
      return "string";
    }
    if (starts && openBracket(stream, state, "string"))
      return readBracket(stream, state);
    if (stream.eat("\\")) {
      stream.next();
      return "escape";
    }
    const inExpression = state.stack[state.stack.length - 1] === ">";
    const word = (
      stream.match(
        inExpression ? /^[^\s()"#$\\;>:,]+/ : /^[^\s()"#$\\;]+/,
      ) as RegExpMatchArray | null
    )?.[0];
    if (!word) {
      stream.next();
      return null;
    }
    // Part of a longer argument, such as "SRC" in "SRC${x}", means nothing.
    const whole = starts && /^$|[\s();]/.test(stream.peek() ?? "");
    return whole ? argumentStyle(word, state) : null;
  },
  languageData: {
    commentTokens: { line: "#", block: { open: "#[[", close: "]]" } },
  },
};
