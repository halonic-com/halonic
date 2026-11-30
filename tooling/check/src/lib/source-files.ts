import ts from "@typescript/typescript6";

export { isSourceFile, isTestFile, sourceExtensions } from "./source-paths.ts";

/** One import, export-from, dynamic import or `require` in a source file. */
export interface ImportReference {
  readonly specifier: string;
  readonly line: number;
  /**
   * True when loading the file loads the import too: a static import,
   * export-from or `require`. False for `import type`, `export type … from`,
   * `import("…").T` in a type and a dynamic `import(…)`, which load nothing
   * until called. With `verbatimModuleSyntax`, `import { type T }` still loads.
   */
  readonly loadsWithFile: boolean;
}

/** A function or method and how many lines it spans. */
export interface FunctionSpan {
  readonly name: string;
  readonly line: number;
  readonly lineCount: number;
}

/**
 * A way to load code that the import check can't follow: `import(x)` or
 * `require(x)` with a computed name, `createRequire`,
 * `process.getBuiltinModule` and `/// <reference types|lib>` directives.
 */
export interface HiddenLoad {
  readonly what: string;
  readonly line: number;
}

/** A call of a `child_process` function that starts a program, such as `spawn(…)`. */
export interface ProcessCall {
  /** The function's name in `child_process`, whatever the file imports it as. */
  readonly name: string;
  readonly line: number;
  /** True when an argument is an object literal with `windowsHide: true`. */
  readonly hidesWindow: boolean;
}

/** The facts the rules need from one TypeScript or JavaScript file. */
export interface SourceFacts {
  readonly imports: readonly ImportReference[];
  readonly hiddenLoads: readonly HiddenLoad[];
  readonly functions: readonly FunctionSpan[];
  /**
   * True when every statement re-exports from another module
   * (`export … from "…"`, `export * from "…"`, `export type … from "…"`),
   * so the file holds no code of its own. The module path must be a quoted
   * string: the parser accepts any expression there. Comments don't count.
   */
  readonly reExportsOnly: boolean;
  readonly processCalls: readonly ProcessCall[];
}

/** True when the file is code, docs or config that people read and review as text. */
export function isTextFile(file: string): boolean {
  return /\.(?:[cm]?[jt]sx?|md|mdx|json|jsonc|ya?ml|toml|astro|css|html|svg|rs|sh|txt)$/.test(file);
}

/** True when an import path names a test file, with or without its file ending. */
export function namesTestFile(path: string): boolean {
  return /\.(?:test|spec)(?:\.[cm]?[jt]sx?)?$/.test(path);
}

/**
 * True when a path relative to a package's folder names one of its tool config
 * files (such as `vitest.config.ts`), with or without its file ending.
 */
export function namesToolConfig(pathInPackage: string): boolean {
  return /^(?:\.\/)?[^/]+\.config(?:\.[cm]?[jt]s)?$/.test(pathInPackage);
}

/**
 * Parses a file with the TypeScript parser (not a regex) and
 * returns its imports and functions.
 */
export function readSourceFacts(fileName: string, text: string): SourceFacts {
  const source = ts.createSourceFile(
    fileName,
    text,
    ts.ScriptTarget.Latest,
    true,
    scriptKind(fileName),
  );
  const imports: ImportReference[] = [];
  const hiddenLoads: HiddenLoad[] = [];
  const functions: FunctionSpan[] = [];
  const processCalls: ProcessCall[] = [];
  const starters = childProcessNames(source);
  const lineOf = (position: number): number =>
    source.getLineAndCharacterOfPosition(position).line + 1;
  for (const directive of source.typeReferenceDirectives) {
    hiddenLoads.push({
      what: `/// <reference types="${directive.fileName}" />`,
      line: lineOf(directive.pos),
    });
  }
  for (const directive of source.libReferenceDirectives) {
    hiddenLoads.push({
      what: `/// <reference lib="${directive.fileName}" />`,
      line: lineOf(directive.pos),
    });
  }

  const visit = (node: ts.Node): void => {
    const specifier = moduleSpecifierOf(node);
    if (specifier !== undefined) {
      imports.push({
        specifier: specifier.text,
        line: lineOf(specifier.getStart(source)),
        loadsWithFile: loadsWithFile(node),
      });
    }
    const hidden = hiddenLoadOf(node);
    if (hidden !== undefined) {
      hiddenLoads.push({ what: hidden, line: lineOf(node.getStart(source)) });
    }
    if (isFunctionLike(node) && node.body !== undefined) {
      const start = lineOf(node.getStart(source));
      const end = lineOf(node.getEnd());
      functions.push({ name: functionName(node), line: start, lineCount: end - start + 1 });
    }
    if (ts.isCallExpression(node)) {
      const name = startedBy(node, starters);
      if (name !== undefined) {
        processCalls.push({
          name,
          line: lineOf(node.getStart(source)),
          hidesWindow: node.arguments.some(hidesWindow),
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  const reExportsOnly =
    source.statements.length > 0 &&
    source.statements.every(
      (statement) =>
        ts.isExportDeclaration(statement) &&
        statement.moduleSpecifier !== undefined &&
        ts.isStringLiteral(statement.moduleSpecifier) &&
        statement.attributes === undefined,
    );
  return { imports, hiddenLoads, functions, reExportsOnly, processCalls };
}

/** The `child_process` functions that start a program. */
const startingFunctions = new Set([
  "spawn",
  "spawnSync",
  "exec",
  "execSync",
  "execFile",
  "execFileSync",
  "fork",
]);

/** What a file imports from `child_process`: its local names for the starting functions, and its namespace names. */
interface ChildProcessNames {
  readonly functions: ReadonlyMap<string, string>;
  readonly namespaces: ReadonlySet<string>;
}

function childProcessNames(source: ts.SourceFile): ChildProcessNames {
  const functions = new Map<string, string>();
  const namespaces = new Set<string>();
  for (const statement of source.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      !["child_process", "node:child_process"].includes(statement.moduleSpecifier.text)
    ) {
      continue;
    }
    const clause = statement.importClause;
    if (clause?.name !== undefined) {
      namespaces.add(clause.name.text);
    }
    const bindings = clause?.namedBindings;
    if (bindings !== undefined && ts.isNamespaceImport(bindings)) {
      namespaces.add(bindings.name.text);
    } else if (bindings !== undefined) {
      for (const element of bindings.elements) {
        const imported = (element.propertyName ?? element.name).text;
        if (startingFunctions.has(imported)) {
          functions.set(element.name.text, imported);
        }
      }
    }
  }
  return { functions, namespaces };
}

/** The `child_process` function a call starts a program with, or `undefined`. */
function startedBy(call: ts.CallExpression, names: ChildProcessNames): string | undefined {
  const callee = unwrap(call.expression);
  if (ts.isIdentifier(callee)) {
    return names.functions.get(callee.text);
  }
  if (
    ts.isPropertyAccessExpression(callee) &&
    ts.isIdentifier(callee.expression) &&
    names.namespaces.has(callee.expression.text) &&
    startingFunctions.has(callee.name.text)
  ) {
    return callee.name.text;
  }
  return undefined;
}

/** True when `argument` is an object literal that sets `windowsHide: true`. */
function hidesWindow(argument: ts.Expression): boolean {
  const options = unwrap(argument);
  return (
    ts.isObjectLiteralExpression(options) &&
    options.properties.some(
      (property) =>
        ts.isPropertyAssignment(property) &&
        ts.isIdentifier(property.name) &&
        property.name.text === "windowsHide" &&
        property.initializer.kind === ts.SyntaxKind.TrueKeyword,
    )
  );
}

function scriptKind(fileName: string): ts.ScriptKind {
  if (fileName.endsWith(".tsx")) {
    return ts.ScriptKind.TSX;
  }
  if (fileName.endsWith(".jsx")) {
    return ts.ScriptKind.JSX;
  }
  if (/\.[cm]?js$/.test(fileName)) {
    return ts.ScriptKind.JS;
  }
  return ts.ScriptKind.TS;
}

/** Whether the import `node` (one `moduleSpecifierOf` reads) runs when its file loads. */
function loadsWithFile(node: ts.Node): boolean {
  if (ts.isImportDeclaration(node)) {
    return node.importClause?.isTypeOnly !== true;
  }
  if (ts.isExportDeclaration(node) || ts.isImportEqualsDeclaration(node)) {
    return !node.isTypeOnly;
  }
  if (ts.isCallExpression(node)) {
    return node.expression.kind !== ts.SyntaxKind.ImportKeyword;
  }
  return false;
}

function moduleSpecifierOf(node: ts.Node): ts.StringLiteralLike | undefined {
  if (
    (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
    node.moduleSpecifier !== undefined &&
    ts.isStringLiteralLike(node.moduleSpecifier)
  ) {
    return node.moduleSpecifier;
  }
  if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
    return stringLiteralOrUndefined(node.moduleReference.expression);
  }
  if (ts.isImportTypeNode(node)) {
    return ts.isLiteralTypeNode(node.argument)
      ? stringLiteralOrUndefined(node.argument.literal)
      : undefined;
  }
  if (ts.isCallExpression(node) && isImportOrRequire(node)) {
    const first = node.arguments[0];
    return first === undefined ? undefined : stringLiteralOrUndefined(first);
  }
  return undefined;
}

function stringLiteralOrUndefined(node: ts.Node): ts.StringLiteralLike | undefined {
  return ts.isStringLiteralLike(node) ? node : undefined;
}

/** Names the hidden load a node is, or returns `undefined` for anything else. */
function hiddenLoadOf(node: ts.Node): string | undefined {
  if (ts.isCallExpression(node) && isImportOrRequire(node)) {
    const first = node.arguments[0];
    if (first === undefined || !ts.isStringLiteralLike(first)) {
      const callee = node.expression.kind === ts.SyntaxKind.ImportKeyword ? "import" : "require";
      return `${callee}() with a computed module name`;
    }
    return undefined;
  }
  const global = globalEscape(node);
  if (global !== undefined) {
    return global;
  }
  const name = memberName(node);
  if (name === "createRequire" || name === "getBuiltinModule") {
    return name;
  }
  const parent = node.parent as ts.Node | undefined;
  const called = parent !== undefined && ts.isCallExpression(parent) && parent.expression === node;
  if (name === "require" && !(ts.isIdentifier(node) && called)) {
    return "require other than a direct require() call";
  }
  return undefined;
}

const globalObjects = new Set(["globalThis", "global", "self", "window"]);
/** What a global object can hand out without an import: Node's own APIs and code from a string. */
const globalEscapes = new Set(["process", "require", "Buffer", "eval", "Function"]);
/** The members of `process` that load native code or start a process without an import. */
const processEscapes = new Set(["binding", "_linkedBinding", "dlopen"]);

/**
 * Names the way a node reaches a Node API or runs code from a string without
 * importing anything: `eval(…)`, `Function(…)`, a global object's `process`,
 * `require`, `Buffer`, `eval` or `Function` (also destructured or by a computed
 * name), and `process.binding`, `process._linkedBinding`, `process.dlopen`.
 */
function globalEscape(node: ts.Node): string | undefined {
  if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
    const callee = node.expression;
    if (ts.isIdentifier(callee) && (callee.text === "eval" || callee.text === "Function")) {
      return `${callee.text}(), which runs code from a string`;
    }
  }
  if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
    const base = unwrap(node.expression);
    const key = memberName(node);
    if (ts.isIdentifier(base) && globalObjects.has(base.text)) {
      if (key === undefined) {
        return `${base.text}[…] with a computed name`;
      }
      return globalEscapes.has(key)
        ? `${base.text}.${key}, which reaches a Node API or code from a string`
        : undefined;
    }
    if (
      ts.isIdentifier(base) &&
      base.text === "process" &&
      key !== undefined &&
      processEscapes.has(key)
    ) {
      return `process.${key}, which loads native code`;
    }
  }
  if (
    ts.isVariableDeclaration(node) &&
    ts.isObjectBindingPattern(node.name) &&
    node.initializer !== undefined
  ) {
    const init = unwrap(node.initializer);
    const takesEscape = node.name.elements.some((element) => {
      const key = element.propertyName ?? element.name;
      return (
        element.dotDotDotToken !== undefined ||
        ts.isComputedPropertyName(key) ||
        (ts.isIdentifier(key) && globalEscapes.has(key.text))
      );
    });
    if (takesEscape && ts.isIdentifier(init) && globalObjects.has(init.text)) {
      return `a destructured ${init.text}, which can reach a Node API or code from a string`;
    }
  }
  return undefined;
}

/** The expression inside parentheses, casts, `satisfies` and `!`. */
function unwrap(node: ts.Expression): ts.Expression {
  let inner = node;
  while (
    ts.isParenthesizedExpression(inner) ||
    ts.isAsExpression(inner) ||
    ts.isSatisfiesExpression(inner) ||
    ts.isNonNullExpression(inner) ||
    ts.isTypeAssertionExpression(inner)
  ) {
    inner = inner.expression;
  }
  return inner;
}

/** The name an identifier, `a.name` or `a["name"]` refers to. */
function memberName(node: ts.Node): string | undefined {
  if (ts.isIdentifier(node)) {
    const isMemberName = ts.isPropertyAccessExpression(node.parent) && node.parent.name === node;
    return isMemberName ? undefined : node.text;
  }
  if (ts.isPropertyAccessExpression(node)) {
    return node.name.text;
  }
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return node.argumentExpression.text;
  }
  return undefined;
}

function isImportOrRequire(call: ts.CallExpression): boolean {
  if (call.expression.kind === ts.SyntaxKind.ImportKeyword) {
    return true;
  }
  return ts.isIdentifier(call.expression) && call.expression.text === "require";
}

type FunctionNode =
  | ts.FunctionDeclaration
  | ts.FunctionExpression
  | ts.ArrowFunction
  | ts.MethodDeclaration
  | ts.ConstructorDeclaration
  | ts.GetAccessorDeclaration
  | ts.SetAccessorDeclaration;

function isFunctionLike(node: ts.Node): node is FunctionNode {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isConstructorDeclaration(node) ||
    ts.isGetAccessorDeclaration(node) ||
    ts.isSetAccessorDeclaration(node)
  );
}

function functionName(node: FunctionNode): string {
  if (ts.isConstructorDeclaration(node)) {
    return "constructor";
  }
  if (node.name !== undefined && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))) {
    return node.name.text;
  }
  const parent = node.parent;
  if (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
    return parent.name.text;
  }
  if (ts.isPropertyAssignment(parent) && ts.isIdentifier(parent.name)) {
    return parent.name.text;
  }
  return "(anonymous)";
}

/**
 * Splits a bare import like `@scope/name/sub/path` into the package name
 * and the subpath (`./sub/path`, or `.` for the package itself).
 */
export function splitBareSpecifier(specifier: string): { name: string; subpath: string } {
  const parts = specifier.split("/");
  const nameLength = specifier.startsWith("@") ? 2 : 1;
  const name = parts.slice(0, nameLength).join("/");
  const rest = parts.slice(nameLength).join("/");
  return { name, subpath: rest === "" ? "." : `./${rest}` };
}
