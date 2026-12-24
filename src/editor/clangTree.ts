// Reads what Clang understood of a program, as it prints it with -ast-dump:
//
//   |-FunctionDecl 0x1c1 <main.cpp:9:1, line:18:1> line:9:5 main 'int ()'
//   | `-DeclRefExpr 0x1c2 <col:16> 'Circle' lvalue Var 0x1c0 'c' 'Circle'
//
// Every declaration has a number, and every use names the number it means. A
// position leaves out the file and the line that are the same as before.
import { resolvePath } from "../paths.ts";

export type Spot = { file: string; line: number; column: number };
export type Declaration = {
  id: string;
  kind: string;
  spot?: Spot;
  // What follows the position: "used area 'double () const' virtual"
  about: string;
  // Clang made it up, such as a copy constructor.
  implicit: boolean;
  definition: boolean;
  parent?: Declaration;
  // The same function, class or variable, declared again.
  same: string[];
  overrides: string[];
};
export type Use = {
  // Where the expression starts and where its last word starts.
  from: Spot;
  to: Spot;
  // What it means. Nothing if that is open, as in a template.
  ids: string[];
  form: "name" | "member" | "label" | "using";
  // The name of what is used, where Clang says it
  called?: string;
  // In a copy of a template for certain types
  instance: boolean;
  // Only for labels, which have no number: the function around it
  scope?: string;
};
export type Mistake = { spot: Spot; message: string };
export type Tree = {
  declarations: Declaration[];
  uses: Use[];
  mistakes: Mistake[];
  // For comparing two programs: no numbers, positions or file names.
  shape: string[];
};

const place = String.raw`(?:<[^<>]*>(?::\d+:\d+)?|line:\d+:\d+|col:\d+|[^<>,]+?:\d+:\d+)`;
const row = /^((?:[| ] )*(?:[|`]-)?)([A-Za-z]+) (0x[0-9a-f]+)(.*)$/;
// A line without a number still moves the position, as TemplateArgument does.
const bare = new RegExp(`^[| ]*[|\`]-[A-Za-z]+ <(${place})(?:, (${place}))?>`);
const links = /^((?: (?:parent|prev) 0x[0-9a-f]+)*)/;
const range = new RegExp(`^ <(${place})(?:, (${place}))?>`);
const own = new RegExp(`^ (${place})(?= |$)`);
const mistake = /^(.+?):(\d+):(\d+): (?:fatal )?error: (.*)$/;
const expanded = /^(.+?):(\d+):(\d+): note: expanded from (?:macro|here)/;
const numbers = /0x[0-9a-f]+/g;

export function readTree(output: string): Tree {
  const declarations: Declaration[] = [];
  const uses: Use[] = [];
  const mistakes: Mistake[] = [];
  const shape: string[] = [];
  const byId = new Map<string, Declaration>();
  // The declaration at each depth, for finding the one around a line.
  const open: (Declaration | undefined)[] = [];
  const counted = new Map<string, number>();
  let file = "";
  let line = 0;
  let message = "";

  function read(text: string): Spot | undefined {
    const match = /^(?:(.*):)?(\d+):(\d+)$/.exec(text);
    if (text.startsWith("col:"))
      return { file, line, column: Number(text.slice(4)) };
    if (!match) return;
    if (match[1] !== "line") file = resolvePath(match[1]);
    line = Number(match[2]);
    return { file, line, column: Number(match[3]) };
  }
  const number = (id: string) => {
    if (!counted.has(id)) counted.set(id, counted.size);
    return "#" + counted.get(id);
  };

  for (const text of output.replace(/\x1b\[[\d;]*m/g, "").split("\n")) {
    const match = row.exec(text);
    if (!match) {
      const problem = mistake.exec(text) ?? expanded.exec(text);
      if (problem) {
        message = problem[4] ?? message;
        mistakes.push({
          spot: {
            file: resolvePath(problem[1]),
            line: Number(problem[2]),
            column: Number(problem[3]),
          },
          message,
        });
      } else if (/^[ |]*[|`]-/.test(text)) {
        const moved = bare.exec(text);
        if (moved) {
          read(moved[1]);
          if (moved[2]) read(moved[2]);
        }
        const parent = open[depthOf(text)];
        // Destructors do that too, whatever their names are.
        if (
          parent?.kind !== "CXXDestructorDecl" &&
          parent &&
          text.includes("-Overrides:")
        )
          parent.overrides.push(...(text.match(numbers) ?? []));
        else if (parent && /-original Namespace /.test(text))
          parent.same.push(...(text.match(numbers) ?? []));
        shape.push(plain(text, number));
      }
      continue;
    }
    const [, before, kind, id] = match;
    let rest = match[4];
    const depth = before.length / 2;
    const parent = open.slice(0, depth).findLast((one) => one);
    open.length = depth;

    const linked = links.exec(rest)![1];
    rest = rest.slice(linked.length);
    const span = range.exec(rest);
    // The spelling of what a line repeats, such as a template's instances
    if (!span) {
      if (
        parent &&
        depth &&
        open[depth - 1] === parent &&
        /TemplateDecl$/.test(parent.kind) &&
        /^(ClassTemplate|VarTemplate)Specialization$|^(Function|CXX\w+)$/.test(
          kind,
        )
      )
        parent.same.push(id);
      shape.push(plain(text, number));
      continue;
    }
    rest = rest.slice(span[0].length);
    const from = read(span[1]);
    const to = span[2] ? read(span[2]) : from;
    let spot: Spot | undefined;
    if (kind.endsWith("Decl")) {
      const at = own.exec(rest);
      if (at) {
        spot = read(at[1]);
        rest = rest.slice(at[0].length);
      }
    }
    shape.push(before + kind + " " + number(id) + plain(linked + rest, number));

    if (kind.endsWith("Decl")) {
      const words = rest.split("'", 1)[0];
      const declaration: Declaration = {
        id,
        kind,
        spot,
        about: rest.trim(),
        implicit: /\bimplicit\b(?!-)/.test(words),
        definition: defines(kind, rest, parent),
        parent,
        same: linked.match(/(?<=prev )0x[0-9a-f]+/g) ?? [],
        overrides: [],
      };
      const from_ = /\binstantiated_from (0x[0-9a-f]+)/.exec(rest);
      if (from_) declaration.same.push(from_[1]);
      const outer = /parent (0x[0-9a-f]+)/.exec(linked)?.[1];
      if (outer && byId.has(outer)) declaration.parent = byId.get(outer);
      byId.set(id, declaration);
      declarations.push(declaration);
      open[depth] = declaration;
      if (kind === "UsingShadowDecl" && spot) {
        const target = rest.match(numbers);
        if (target)
          uses.push({
            from: spot,
            to: spot,
            ids: [target[0]],
            form: "using",
            instance: false,
          });
      }
      continue;
    }
    // A body turns the function around it into a definition.
    if (
      /^(CompoundStmt|CXXTryStmt|CoroutineBodyStmt)$/.test(kind) &&
      parent &&
      open[depth - 1] === parent &&
      isFunction(parent.kind)
    )
      parent.definition = true;
    if (!from || !to || parent?.kind === "BindingDecl") continue;
    const scope = functionAround(parent)?.id;
    let around = parent;
    while (around && !/\bimplicit_instantiation\b/.test(around.about))
      around = around.parent;
    const instance = !!around;
    if (kind === "DeclRefExpr" || kind === "ConceptSpecializationExpr") {
      const id = outsideQuotes(rest).match(numbers)?.[0];
      const called = / 0x[0-9a-f]+ '([^']*)'/.exec(rest)?.[1];
      uses.push({
        from,
        to,
        ids: id ? [id] : [],
        form: "name",
        called,
        instance,
      });
    } else if (kind === "MemberExpr") {
      const id = /(?:->|\.)\S* (0x[0-9a-f]+)/.exec(outsideQuotes(rest));
      uses.push({
        from,
        to,
        ids: id ? [id[1]] : [],
        form: "member",
        called: memberName(rest),
        instance,
      });
    } else if (kind === "UnresolvedLookupExpr")
      uses.push({
        from,
        to,
        ids: outsideQuotes(rest).match(numbers) ?? [],
        form: "name",
        instance,
      });
    else if (
      kind === "UnresolvedMemberExpr" ||
      kind === "CXXDependentScopeMemberExpr"
    )
      uses.push({
        from,
        to,
        ids: [],
        form: "member",
        called: memberName(rest),
        instance,
      });
    else if (kind === "DependentScopeDeclRefExpr")
      uses.push({ from, to, ids: [], form: "name", instance });
    else if (kind === "LabelStmt" || kind === "GotoStmt")
      uses.push({
        from,
        to: from,
        ids: ["label:" + /'([^']*)'/.exec(rest)?.[1]],
        form: "label",
        instance,
        scope,
      });
  }
  return { declarations, uses, mistakes, shape };
}

function depthOf(text: string) {
  return /^(?:[| ] )*/.exec(text)![0].length / 2;
}

// Not every kind of use says it.
const memberName = (rest: string) =>
  /(?:->|\.)~?(\w+)/.exec(outsideQuotes(rest))?.[1];

const isFunction = (kind: string) =>
  /^(Function|CXXMethod|CXXConstructor|CXXDestructor|CXXConversion)Decl$/.test(
    kind,
  );
export function functionAround(declaration?: Declaration) {
  let around = declaration;
  while (around && !isFunction(around.kind)) around = around.parent;
  return around;
}

// A type can contain a number too, as in 'void () noexcept(0x1)'.
const outsideQuotes = (text: string) => text.replace(/'[^']*'/g, "''");

function defines(kind: string, rest: string, parent?: Declaration) {
  if (/Record|ClassTemplateSpec|ClassTemplatePartial/.test(kind))
    return / definition\b/.test(rest);
  if (isFunction(kind)) return /'.* (default|delete)\b/.test(rest);
  if (kind === "VarDecl") {
    const about = outsideQuotes(rest);
    if (/ extern\b/.test(about)) return false;
    return !(
      parent &&
      /Record|ClassTemplateSpec/.test(parent.kind) &&
      / static\b/.test(about) &&
      !/ (inline|constexpr)\b/.test(about)
    );
  }
  return !/^(Using|UsingShadow|UsingDirective|Friend|LinkageSpec|Empty|Access|StaticAssert)/.test(
    kind,
  );
}

// Two readings of one program differ in these, although it means the same.
const plain = (text: string, number: (id: string) => string) =>
  text
    .replace(numbers, number)
    .replace(/\(lambda at [^()]*\)/g, "(lambda)")
    .replace(/\((anonymous|unnamed)([^()]*?) at [^()]*\)/g, "($1$2)")
    .replace(/(?:line:\d+|[^\s'<>,]+:\d+|col):\d+/g, "");
