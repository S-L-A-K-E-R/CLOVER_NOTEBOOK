import { css } from "@codemirror/lang-css";
import { cppLanguage } from "@codemirror/lang-cpp";
import { html } from "@codemirror/lang-html";
import {
  jsxLanguage,
  javascriptLanguage,
  tsxLanguage,
  typescriptLanguage,
} from "@codemirror/lang-javascript";
import { StreamLanguage, type StreamParser } from "@codemirror/language";
import { csharp, java, kotlin } from "@codemirror/legacy-modes/mode/clike";
import { cmake } from "@codemirror/legacy-modes/mode/cmake";
import { diff } from "@codemirror/legacy-modes/mode/diff";
import { dockerFile } from "@codemirror/legacy-modes/mode/dockerfile";
import { gas } from "@codemirror/legacy-modes/mode/gas";
import { go } from "@codemirror/legacy-modes/mode/go";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { properties } from "@codemirror/legacy-modes/mode/properties";
import { python } from "@codemirror/legacy-modes/mode/python";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { rust } from "@codemirror/legacy-modes/mode/rust";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { standardSQL } from "@codemirror/legacy-modes/mode/sql";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { xml } from "@codemirror/legacy-modes/mode/xml";
import { yaml } from "@codemirror/legacy-modes/mode/yaml";
import type { Parser } from "@lezer/common";
import { highlightCode, tagHighlighter, tags as t } from "@lezer/highlight";
import { highlightC, type Emit } from "./highlightC.ts";

type Rules = Parameters<typeof tagHighlighter>[0];
type Highlight = (code: string, emit: Emit) => void;

// The pl- classes are the ones GitHub writes, so its stylesheet colors them.
// A language's own rule replaces the common one for the same tag.
const common: Rules = [
  { tag: t.comment, class: "pl-c" },
  { tag: [t.string, t.special(t.string), t.regexp], class: "pl-s" },
  { tag: t.unit, class: "pl-smi" },
  {
    tag: [t.number, t.bool, t.null, t.atom, t.attributeName, t.className],
    class: "pl-c1",
  },
  { tag: t.propertyName, class: "pl-c1" },
  {
    tag: [
      t.function(t.variableName),
      t.function(t.definition(t.variableName)),
      t.function(t.propertyName),
    ],
    class: "pl-en",
  },
  { tag: t.standard(t.variableName), class: "pl-c1" },
  { tag: t.labelName, class: "pl-en" },
  { tag: t.tagName, class: "pl-ent" },
  { tag: [t.keyword, t.meta, t.processingInstruction], class: "pl-k" },
  { tag: t.inserted, class: "pl-mi1" },
  { tag: t.deleted, class: "pl-md" },
];

function parsed(parser: Parser, own: Rules = []): Highlight {
  const special = new Set(own.flatMap(({ tag }) => tag));
  const rules = common.map((rule) => ({
    ...rule,
    tag: [rule.tag].flat().filter((tag) => !special.has(tag)),
  }));
  const highlighter = tagHighlighter([...own, ...rules]);
  return (code, emit) =>
    highlightCode(code, parser.parse(code), highlighter, emit, () =>
      emit("\n", ""),
    );
}
const stream = (mode: StreamParser<unknown>, own: Rules = []) =>
  parsed(
    StreamLanguage.define({
      ...mode,
      tokenTable: { ...mode.tokenTable, property: t.propertyName },
    }).parser,
    [{ tag: t.definition(t.variableName), class: "pl-en" }, ...own],
  );

// For languages whose parts can be found one by one. Each group of the pattern
// is named after its class, without the pl-.
const matched =
  (pattern: RegExp): Highlight =>
  (code, emit) => {
    let end = 0;
    for (const { 0: whole, index, groups = {} } of code.matchAll(pattern)) {
      emit(code.slice(end, index), "");
      const name = Object.keys(groups).find((key) => groups[key] !== undefined);
      emit(whole, `pl-${name}`);
      end = index + whole.length;
    }
    emit(code.slice(end), "");
  };
const json = matched(
  /(?<ent>"(?:\\.|[^"\\\n])*"(?=\s*:))|(?<s>"(?:\\.|[^"\\\n])*")|(?<c>\/\/.*|\/\*[^]*?\*\/)|(?<c1>\b(?:true|false|null)\b|-?\b\d[\d.eE+-]*)/g,
);
const makefile = matched(
  /(?<c>#.*)|(?<k>^-?(?:include|ifn?eq|ifn?def|else|endif|define|endef|export|override)\b)|(?<en>^(?!\.[A-Z])[^\s:=#$][^:=#\n$]*(?=::?(?!=)))|(?<s>"[^"\n]*"|'[^'\n]*'|\$[({](?=[\w.-]+[)} ])|(?<=\$[({][\w.-]+)[)}])|(?<c1>^\.[A-Z_]+(?=\s*:)|\$[@<^+?*%|]|(?<=\$[({])(?:wildcard|patsubst|subst|filter|filter-out|shell|foreach|notdir|dir|basename|addprefix|addsuffix|sort|strip|call|if|info|warning|error)(?= ))/gm,
);

// The editor's shell mode counts programs such as npm among the commands of the
// shell itself. GitHub colors only the latter.
const shellCommands = new Set(
  "alias bg bind break builtin case cd command continue declare echo eval exec exit export false fg getopts hash help history jobs kill let local logout popd printf pushd pwd read readonly return set shift shopt source test times trap true type ulimit umask unalias unset wait".split(
    " ",
  ),
);
const shellParser = stream(shell);
const shellScript: Highlight = (code, emit) =>
  shellParser(code, (text, name) =>
    emit(
      text,
      name === "pl-c1" && /^[a-z]/.test(text) && !shellCommands.has(text)
        ? ""
        : name,
    ),
  );

// Only the names people write after ``` matter here, in lower case.
const languages: [names: string, highlight: Highlight][] = [
  ["c h", highlightC],
  [
    "cpp c++ cc cxx hpp hh h++ hxx ipp tpp txx tcc inl",
    parsed(cppLanguage.parser, [
      { tag: t.standard(t.typeName), class: "pl-k" },
      { tag: t.propertyName, class: "" },
      { tag: t.function(t.propertyName), class: "pl-c1" },
      { tag: t.function(t.variableName), class: "pl-c1" },
      { tag: t.function(t.definition(t.variableName)), class: "pl-en" },
    ]),
  ],
  ["js javascript mjs cjs node", parsed(javascriptLanguage.parser)],
  ["jsx", parsed(jsxLanguage.parser)],
  ["ts typescript mts cts", parsed(typescriptLanguage.parser)],
  ["tsx", parsed(tsxLanguage.parser)],
  ["json jsonc json5 webmanifest", json],
  ["html xhtml htm", parsed(html().language.parser)],
  ["xml svg xsd xsl", stream(xml)],
  ["css", parsed(css().language.parser)],
  ["sh shell bash zsh shell-script", shellScript],
  ["powershell ps1 pwsh posh", stream(powerShell)],
  [
    "python py python3",
    stream(python, [
      { tag: [t.standard(t.variableName), t.meta], class: "pl-en" },
    ]),
  ],
  ["ruby rb", stream(ruby)],
  ["rust rs", stream(rust)],
  ["go golang", stream(go)],
  ["java", stream(java)],
  ["kotlin kt", stream(kotlin)],
  ["csharp cs c#", stream(csharp)],
  ["lua", stream(lua)],
  ["sql", stream(standardSQL)],
  ["asm assembly gas nasm unix-assembly s", stream(gas)],
  [
    "cmake",
    stream(cmake, [{ tag: t.definition(t.variableName), class: "pl-c1" }]),
  ],
  ["make makefile mk mf bsdmake", makefile],
  ["dockerfile docker containerfile", stream(dockerFile)],
  [
    "yaml yml",
    stream(yaml, [
      { tag: t.atom, class: "pl-ent" },
      { tag: t.meta, class: "" },
    ]),
  ],
  ["toml", stream(toml)],
  ["ini cfg properties dosini editorconfig", stream(properties)],
  ["diff patch udiff", stream(diff, [{ tag: t.meta, class: "pl-mdr" }])],
  ["console shellsession bash-session shell-session", highlightConsole],
];
const byName = new Map(
  languages.flatMap(([names, highlight]) =>
    names.split(" ").map((name) => [name, highlight] as const),
  ),
);

// Commands follow a prompt. Other lines are what the commands printed.
function highlightConsole(code: string, emit: Emit) {
  code.split("\n").forEach((line, i) => {
    if (i) emit("\n", "");
    const prompt = /^\s*[$#%>] /.exec(line)?.[0];
    emit(prompt ?? line, "");
    if (prompt) shellScript(line.slice(prompt.length), emit);
  });
}

const entities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};
export const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (character) => entities[character]);

/** Emits the code in parts. Returns false for a language without colors. */
export function highlightParts(code: string, language: string, emit: Emit) {
  const run = byName.get(language.toLowerCase());
  run?.(code, emit);
  return !!run;
}

/** The code as HTML, or undefined for a language without colors. */
export function highlight(code: string, language: string) {
  let html = "";
  const known = highlightParts(code, language, (text, name) => {
    if (!text) return;
    const escaped = escapeHtml(text);
    html += name ? `<span class="${name}">${escaped}</span>` : escaped;
  });
  return known ? html : undefined;
}
