// What the analysis tools need to know about C++, beyond what it shares with C.
import type { SyntaxNode, Tree } from "@lezer/common";
import { functionsIn } from "../editor/functions.ts";
import { isCppSource } from "../language.ts";

export const cppProgram = (file: string) => isCppSource(file);

const jumps =
  /^(CoReturnStatement|CoYieldStatement|CoYieldExpression|CoAwaitExpression)$/;

/**
 * The functions of a C++ file that can hold a probe. The others still run, but
 * without one: the compiler may run a constexpr function itself, and a probe
 * inside of code that Clover can't read could land in the wrong place.
 */
export function cppFunctions(tree: Tree, source: string) {
  const text = (node: SyntaxNode) => source.slice(node.from, node.to);
  return functionsIn(tree, source).flatMap(({ name, id, definition, body }) => {
    if (
      !body?.getChild("}") ||
      definition.getChild("constexpr") ||
      definition.getChild("consteval")
    )
      return [];
    let readable = true,
      suspends = false;
    definition.cursor().iterate((node) => {
      if (
        node.type.isError ||
        (node.name === "PreprocDirective" &&
          /^#\s*(if|else|elif|endif)/.test(text(node.node)))
      )
        readable = false;
      if (jumps.test(node.name)) suspends = true;
      return readable;
    });
    return readable ? [{ body, id, definition, fn: name, suspends }] : [];
  });
}

/** Statements that Lezer doesn't name so. */
export const isStatement = (name: string) =>
  name.endsWith("Statement") || name === "ForRangeLoop";

/** The lambdas written in a statement that run when the program does. */
export function lambdasIn(node: SyntaxNode, source: string) {
  const bodies: SyntaxNode[] = [];
  node.cursor().iterate((inner) => {
    if (/^(TemplateArgumentList|StaticAssertDeclaration)$/.test(inner.name))
      return false;
    if (inner.name !== "LambdaExpression") return;
    const body = inner.node.getChild("CompoundStatement");
    if (
      body?.getChild("}") &&
      !/\bconst(expr|eval)\b/.test(source.slice(inner.from, body.from))
    )
      bodies.push(body);
    return false;
  });
  return bodies;
}

export type DeclaredName = {
  name: SyntaxNode;
  // Pointers and functions have nothing to show, but still hide other names.
  shown: boolean;
  array: boolean;
  // It has a value at once.
  ready: boolean;
};

function namesOf(declarator: SyntaxNode, ready: boolean): DeclaredName[] {
  let node: SyntaxNode | null = declarator,
    shown = true,
    array = false;
  while (node && node.name !== "Identifier") {
    if (node.name === "StructuredBindingDeclarator")
      return node
        .getChildren("Identifier")
        .map((name) => ({ name, shown: true, array: false, ready: true }));
    if (node.name === "ReferenceDeclarator") ready = true;
    else if (node.name === "ArrayDeclarator") array = true;
    else if (node.name !== "ParenthesizedDeclarator") shown = false;
    node =
      node.getChild("Identifier") ??
      node.getChild("StructuredBindingDeclarator") ??
      node.getChildren("ReferenceDeclarator")[0] ??
      node.getChildren("ArrayDeclarator")[0] ??
      node.getChildren("PointerDeclarator")[0] ??
      node.getChildren("FunctionDeclarator")[0] ??
      node.getChildren("ParenthesizedDeclarator")[0] ??
      node.getChildren("VariadicDeclarator")[0] ??
      null;
  }
  return node ? [{ name: node, shown, array, ready }] : [];
}

const isDeclarator = (node: SyntaxNode) =>
  node.name === "Identifier" || node.name.endsWith("Declarator");

/** The names that a declaration, parameter, condition or range loop declares. */
export function declaredNames(node: SyntaxNode, source: string) {
  // A single name has its value beside it: "for (int x : list)".
  const single =
    node.name !== "Declaration" || node.parent?.name === "ConditionClause";
  const found: DeclaredName[] = [];
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (!isDeclarator(child)) continue;
    const init = child.name === "InitDeclarator";
    const declarator = init ? child.firstChild : child;
    if (declarator) found.push(...namesOf(declarator, init || single));
    if (single) break;
  }
  const type = source.slice(
    node.from,
    node.name === "ForRangeLoop" ? node.getChild(")")?.from : node.to,
  );
  if (/\b(volatile|_Atomic|_Complex|typedef|extern)\b/.test(type))
    for (const name of found) name.shown = false;
  return found;
}

/** An object can be shown before anything is assigned to it, a number can't. */
export const mayBeObject = (node: SyntaxNode, source: string) =>
  !node.getChild("PrimitiveType") &&
  !node.getChild("SizedTypeSpecifier") &&
  !node.getChild("TypeIdentifier") &&
  // Its elements have no values yet.
  !/\barray\s*</.test(source.slice(node.from, node.to));

/**
 * Functions that report a value, for every type: numbers, arrays and containers
 * of numbers, and nothing for the rest. They work in every version of C++, so
 * they can't use what C++11 brought. Lists are reported as number i + `list`.
 */
export function cppValues(
  prefix: string,
  { integer, positive, real }: Record<"integer" | "positive" | "real", string>,
  limit: number,
  list = 0,
) {
  const p = prefix;
  const each = (types: string, report: string) =>
    types
      .split(",")
      .map((type) => `inline void ${p}item(int i,${type} x){${report}(i,x);}`)
      .join("\n");
  return `
${each("bool,char,signed char,unsigned char,wchar_t,short,unsigned short,int,unsigned,long,unsigned long,long long", integer)}
${each("unsigned long long", positive)}
${each("float,double", real)}
template<class T> inline void ${p}item(int,const T&){}
template<class T,unsigned long N> inline void ${p}item(int,const T(&)[N]){}
template<unsigned long,unsigned long,unsigned long> struct ${p}has { typedef void yes; };
template<class T> inline typename ${p}has<sizeof(((const T*)0)->size()),sizeof(((const T*)0)->max_size()),sizeof((*(const T*)0)[0])>::yes ${p}object(int i,const T&x,int){
  if(sizeof(x[0])>1) for(unsigned long j=0;j<x.size()&&j<${limit};++j) ${p}item(i+${list},x[j]);
}
template<class T> inline void ${p}object(int,const T&,long){}
template<class T> inline void ${p}object(int i,const T&x){ ${p}object(i,x,0); }
template<class T> inline void ${p}value(int i,const T&x){ ${p}item(i,x); ${p}object(i,x,0); }
template<class T,unsigned long N> inline void ${p}value(int i,const T(&x)[N]){ for(unsigned long j=0;j<N&&j<${limit};++j) ${p}item(i+${list},x[j]); }
`;
}
