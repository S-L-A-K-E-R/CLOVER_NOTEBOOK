import { parser } from "@lezer/cpp";
import { Text } from "@codemirror/state";
import type { SyntaxNode } from "@lezer/common";
import {
  access,
  argumentsOf,
  bindings,
  declarator,
  documentation,
  expressionContext,
  functionName,
  parameterList,
} from "./syntax.ts";
import { readSteps } from "./steps.ts";
import type { Doc } from "../model.ts";
import type { MapSymbol, Reference, Site, SymbolKind } from "./model.ts";

export type Declaration = Omit<MapSymbol, "id" | "owner"> & {
  site: Site;
  owner?: Declaration;
  internal?: boolean;
  external?: boolean;
  type?: string;
  parameterIndex?: number;
  lambda?: Declaration;
};
export type Use = Omit<Reference, "from" | "to" | "inputs"> & {
  from: Declaration;
  name: string;
  scope: string;
  local?: Declaration;
  args?: string[];
  member?: { object: string; field: string };
};

type Scope = {
  owner?: Declaration;
  prefix: string;
  names: Map<string, Declaration>;
  outer?: Scope;
};
function nested(outer: Scope, owner = outer.owner): Scope {
  return { outer, owner, names: new Map(), prefix: outer.prefix };
}
function localName(
  scope: Scope | undefined,
  name: string,
): Declaration | undefined {
  for (let current = scope; current; current = current.outer) {
    const symbol = current.names.get(name);
    if (symbol) return symbol;
  }
}

// Read the original units independently so diagnostics, selection and source
// links use the editor's exact offsets. Declarations precede code, and each
// notebook code cell can shadow names from earlier cells.
export function readDocument(
  doc: Doc,
  warnings: Set<string>,
  budget: { symbols: number; references: number; steps: number },
) {
  const declarations: Declaration[] = [],
    uses: Use[] = [],
    includes: string[] = [];
  let outer: Scope = { names: new Map(), prefix: "" };
  const units = doc.cells
    ? [
        ...doc.cells.filter((c) => c.kind === "declarations"),
        ...doc.cells.filter((c) => c.kind === "code"),
      ]
    : [doc];
  const numbers = new Map(doc.cells?.map((cell, i) => [cell.id, i + 1]));
  for (const unit of units) {
    const { source } = unit;
    if (!source.trim()) continue;
    const lines = Text.of(source.split("\n"));
    const tree = parser.parse(source + "\n");
    const snippet = (start: number, end: number) =>
      source
        .slice(start, Math.min(end, start + 240))
        .replace(/\s*\n\s*/g, " ")
        .trim() + (end - start > 240 ? "…" : "");
    const text = (node: SyntaxNode) => snippet(node.from, node.to);
    // Display snippets may be shortened. Never use a shortened name as a
    // lookup key, since unrelated identifiers could share the same prefix.
    const identifier = (node: SyntaxNode) =>
      source.slice(node.from, node.to).replace(/\s*::\s*/g, "::");
    function steps(body: SyntaxNode) {
      const result = readSteps(body, site, snippet, budget.steps);
      budget.steps -= result.length;
      return result;
    }
    function site(node: SyntaxNode): Site {
      const { from, to } = node;
      const line = lines.lineAt(Math.min(from, source.length));
      const start =
        line.length > 240 ? Math.max(line.from, from - 80) : line.from;
      return {
        file: doc.id,
        cell: doc.cells ? unit.id : undefined,
        line: line.number,
        col: from - line.from + 1,
        len: to - from,
        text: (start > line.from ? "…" : "") + snippet(start, line.to),
      };
    }
    function declare(
      kind: SymbolKind,
      name: string,
      at: SyntaxNode,
      declaration: string,
      owner?: Declaration,
    ) {
      if (--budget.symbols < 0)
        throw Error("Too many declarations to map. Try a smaller document.");
      const symbol: Declaration = {
        kind,
        name,
        site: site(at),
        declaration,
        owner,
      };
      declarations.push(symbol);
      return symbol;
    }
    function use(
      node: SyntaxNode,
      scope: Scope,
      call?: SyntaxNode,
      binding?: Declaration,
    ) {
      if (!scope.owner) return;
      if (--budget.references < 0)
        throw Error("Too many references to map. Try a smaller document.");
      const direct =
        binding ||
        ["Identifier", "ScopedIdentifier", "TypeIdentifier"].includes(
          node.name,
        );
      let name = binding?.name ?? (direct ? identifier(node) : text(node));
      const local = binding ?? localName(scope, name);
      let member: Use["member"];
      let kind: Reference["kind"] = call
        ? direct
          ? "Call"
          : "Indirect call"
        : access(node);
      if (node.name === "FieldExpression") {
        const object = node.firstChild,
          field = node.getChild("FieldIdentifier");
        if (object && field) {
          const receiver = localName(scope, identifier(object));
          const type =
            object.name === "this" ? scope.prefix.slice(0, -2) : receiver?.type;
          if (type && type !== "auto") {
            name = type + "::" + identifier(field);
            if (call) kind = "Call";
          } else if (
            !receiver &&
            ["Identifier", "ScopedIdentifier"].includes(object.name)
          ) {
            member = { object: identifier(object), field: identifier(field) };
          }
        }
      }
      if (
        !call &&
        node.parent?.name === "PointerExpression" &&
        text(node.parent).startsWith("&")
      )
        kind = "Address";
      if (
        !call &&
        (node.parent?.name === "LambdaCaptureSpecifier" ||
          node.parent?.parent?.name === "LambdaCaptureSpecifier")
      )
        kind = "Capture";
      uses.push({
        from: scope.owner,
        name,
        local,
        member,
        scope: scope.prefix,
        kind,
        site: site(node),
        context: expressionContext(call ?? node, text),
        args:
          call && (kind === "Call" || member)
            ? argumentsOf(call, snippet)
            : undefined,
      });
    }
    function readDeclaration(
      node: SyntaxNode,
      scope: Scope,
      parameterIndex?: number,
    ) {
      const field = node.name === "FieldDeclaration";
      const range = node.name === "ForRangeLoop";
      const note = documentation(node, source);
      const internal = !!node.getChild("static");
      const external = !!node.getChild("extern");
      const single =
        range ||
        parameterIndex !== undefined ||
        node.parent?.name === "ConditionClause";
      let type: string | undefined;
      for (let child = node.firstChild; child; child = child.nextSibling) {
        if (single && type !== undefined) {
          // A range initializer is evaluated before its new bindings exist.
          const iterable =
            range && child.from < (node.getChild(")")?.from ?? 0);
          if (parameterIndex === undefined)
            visit(child, iterable ? scope.outer! : scope);
          continue;
        }
        if (!declarator(child)) {
          if (!field) visit(child, scope);
          continue;
        }
        const start = range ? (node.getChild("(")?.to ?? node.from) : node.from;
        type ??= snippet(start, child.from);
        const base = child.name === "InitDeclarator" ? child.firstChild : child;
        if (!base) continue;
        const names = bindings(base);
        let context = scope;
        let binding: Declaration | undefined;
        for (const name of names) {
          const prototype =
            (field || node.name === "Declaration") && !!parameterList(name);
          const owner =
            prototype || field || external ? undefined : scope.owner;
          let kind: SymbolKind = "Global";
          if (prototype) kind = "Prototype";
          else if (field) kind = "Field";
          else if (owner)
            kind = parameterIndex !== undefined ? "Parameter" : "Local";
          const spelling = names.length > 1 ? identifier(name) : text(child);
          const symbol = declare(
            kind,
            (owner ? "" : scope.prefix) + identifier(name),
            name,
            type + " " + spelling,
            owner,
          );
          binding = symbol;
          symbol.documentation = note;
          symbol.internal = internal;
          symbol.external = external && child.name !== "InitDeclarator";
          symbol.type = type.replace(
            /^(?:(?:const|struct|class|static)\s+)+/,
            "",
          );
          symbol.parameterIndex = parameterIndex;
          // In int a[a], the bound still refers to the outer a. The
          // initializer, in contrast, can see the new declaration.
          context = owner ? scope : { ...scope, owner: symbol };
          for (
            let array = name.parent;
            array && array.from >= base.from && array.to <= base.to;
            array = array.parent
          ) {
            if (array.name === "ArrayDeclarator")
              for (
                let bound = array.firstChild?.nextSibling;
                bound;
                bound = bound.nextSibling
              )
                visit(bound, context);
          }
          if (owner) scope.names.set(symbol.name, symbol);
        }
        if (child.name === "InitDeclarator") {
          for (let init = base.nextSibling; init; init = init.nextSibling) {
            if (init.name === "LambdaExpression" && binding)
              binding.lambda = readLambda(init, context, binding.name);
            else visit(init, context);
          }
        }
      }
    }

    function readFunction(node: SyntaxNode, scope: Scope) {
      const name = functionName(node, source);
      const body = node.getChild("CompoundStatement");
      if (!name || !body) {
        warnings.add("Some function definitions could not be read.");
        return;
      }
      const fn = declare(
        "Function",
        scope.prefix + identifier(name),
        name,
        snippet(node.from, body.from),
      );
      fn.internal = !!node.getChild("static");
      fn.documentation = documentation(node, source);
      readBody(fn, parameterList(name), body, scope);
    }

    // A lambda body runs at a different site from the expression that creates
    // it. Keep its references and parameter scope off the enclosing function.
    function readLambda(node: SyntaxNode, scope: Scope, name?: string) {
      const capture = node.getChild("LambdaCaptureSpecifier");
      const body = node.getChild("CompoundStatement");
      if (!body || !capture) return;
      const fn = declare(
        "Lambda",
        name ?? "λ at L" + site(capture).line,
        capture,
        snippet(node.from, body.from),
      );
      visit(capture, scope);
      readBody(
        fn,
        node.getChild("AbstractFunctionDeclarator")?.getChild("ParameterList"),
        body,
        scope,
      );
      return fn;
    }

    function readBody(
      fn: Declaration,
      parameters: SyntaxNode | null | undefined,
      body: SyntaxNode,
      scope: Scope,
    ) {
      fn.steps = steps(body);
      const local = nested(scope, fn);
      if (fn.name.includes("::"))
        local.prefix = fn.name.slice(0, fn.name.lastIndexOf("::") + 2);
      let index = 0;
      for (
        let param = parameters?.firstChild;
        param;
        param = param.nextSibling
      ) {
        if (
          param.name === "ParameterDeclaration" ||
          param.name === "OptionalParameterDeclaration"
        )
          readDeclaration(param, local, index++);
      }
      visit(body, local);
    }

    function visit(node: SyntaxNode, scope: Scope) {
      if (node.name === "PreprocDirective") {
        const header = /^#\s*include\s*[<"]([^>"]+)[>"]/.exec(
          source.slice(node.from, node.to),
        );
        if (header) includes.push(header[1]);
        const name = node.getChild("Identifier");
        if (name && node.getChild("#define"))
          declare("Macro", identifier(name), name, text(node));
        if (/^#\s*(if|elif|else)/.test(text(node)))
          warnings.add(
            "Preprocessor conditions are not evaluated. All branches may appear.",
          );
        return;
      }
      if (node.name === "NamespaceDefinition") {
        const prefix = node
          .getChildren("Identifier")
          .map(identifier)
          .join("::");
        const body = node.getChild("CompoundStatement");
        if (body)
          visit(
            body,
            prefix ? { ...scope, prefix: scope.prefix + prefix + "::" } : scope,
          );
        return;
      }
      if (
        ["ClassSpecifier", "StructSpecifier", "UnionSpecifier"].includes(
          node.name,
        )
      ) {
        const name =
          node.getChild("TypeIdentifier") ??
          (node.parent?.name === "TypeDefinition" &&
            node.parent.getChild("TypeIdentifier"));
        const body = node.getChild("FieldDeclarationList");
        if (body && name)
          visit(body, {
            ...scope,
            prefix: scope.prefix + identifier(name) + "::",
          });
        return;
      }
      if (node.name === "TypeDefinition") {
        for (let child = node.firstChild; child; child = child.nextSibling)
          if (child.name.endsWith("Specifier")) visit(child, scope);
        return;
      }
      if (node.name === "FunctionDefinition") return readFunction(node, scope);
      if (node.name === "LambdaExpression") {
        const lambda = readLambda(node, scope);
        if (lambda) use(node, scope, undefined, lambda);
        return;
      }
      if (node.name === "ParameterList") return;
      if (
        [
          "CompoundStatement",
          "ForStatement",
          "ForRangeLoop",
          "IfStatement",
          "WhileStatement",
          "SwitchStatement",
        ].includes(node.name)
      )
        scope = nested(scope);
      if (
        ["Declaration", "FieldDeclaration", "ForRangeLoop"].includes(node.name)
      )
        return readDeclaration(node, scope);
      if (node.name === "FieldExpression" && node.firstChild) {
        use(node, scope);
        visit(node.firstChild, scope);
        return;
      }
      if (node.name === "CallExpression" && node.firstChild) {
        let target = node.firstChild;
        if (target.name === "TemplateFunction" && target.firstChild)
          target = target.firstChild;
        if (target.name === "ParenthesizedExpression") {
          const id =
            target.getChild("Identifier") ??
            target.getChild("PointerExpression")?.getChild("Identifier");
          if (id) target = id;
        }
        if (target.name === "LambdaExpression") {
          use(target, scope, node, readLambda(target, scope));
        } else {
          use(target, scope, node);
          if (target.name === "FieldExpression" && target.firstChild)
            visit(target.firstChild, scope);
          else if (!["Identifier", "ScopedIdentifier"].includes(target.name))
            visit(target, scope);
        }
        const args = node.getChild("ArgumentList");
        if (args) visit(args, scope);
        return;
      }
      if (
        node.name === "Identifier" ||
        node.name === "ScopedIdentifier" ||
        (node.name === "TypeIdentifier" &&
          node.parent?.parent?.name === "SizeofExpression")
      ) {
        use(node, scope);
        return;
      }
      for (let child = node.firstChild; child; child = child.nextSibling)
        visit(child, scope);
    }
    tree.iterate({
      enter(n) {
        if (n.type.isError)
          warnings.add(
            "Some syntax could not be read. The map may be incomplete.",
          );
      },
    });
    if ("kind" in unit && unit.kind === "code") {
      let first = tree.topNode.firstChild;
      while (first?.name.endsWith("Comment")) first = first.nextSibling;
      if (!first) continue;
      const cell = declare(
        "Cell",
        "Cell " + numbers.get(unit.id),
        first,
        "Notebook code",
      );
      cell.site.len = 0;
      cell.steps = steps(tree.topNode);
      outer = nested(outer, cell);
    }
    visit(tree.topNode, outer);
  }
  return { declarations, uses, includes };
}
