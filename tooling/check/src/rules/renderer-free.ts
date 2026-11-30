import ts from "@typescript/typescript6";
import type { CheckContext } from "../lib/context.ts";
import { Report } from "../lib/problems.ts";
import { isSourceFile, isTestFile, namesToolConfig } from "../lib/source-files.ts";
import { owningPackage, type WorkspacePackage } from "../lib/workspace.ts";
import { inPackagePath } from "./layers.ts";
import { asRecord, onlyKeys } from "./process-starts.ts";
import { checkServiceKeys } from "./service-keys.ts";

const guide = "See docs/guides/checks.md (renderer-free).";

/** The list of files that still break the rule, which only shrinks. */
export const exceptionsPath = "tooling/check/renderer-free-exceptions.json";

/** The one Studio package that may talk to the desktop shell and the browser's storage. */
const servicesPackage = "@halonicjs/studio-services";

/** Studio features are the packages whose names start with this. */
const featurePrefix = "@halonicjs/studio-feature-";

/** What a file does that ties it to one renderer. */
export type RendererUse = "react" | "tauri" | "local-storage";

const uses: readonly RendererUse[] = ["react", "tauri", "local-storage"];

/** How each use reads in a message, and how to fix it. */
const described: Readonly<Record<RendererUse, { what: string; has: string; fix: string }>> = {
  react: {
    what: "imports React in a Studio feature's .ts file",
    has: "imports React",
    fix: "Keep the logic in this file plain TypeScript and move what needs React (hooks, context, components) into a .tsx file next to it, so a second renderer (web, phone) can reuse the logic",
  },
  tauri: {
    what: `imports @tauri-apps outside ${servicesPackage}`,
    has: "imports @tauri-apps",
    fix: `Only ${servicesPackage} talks to the desktop shell: add or use a service there and take it through the feature's ports, so the Studio can run without Tauri`,
  },
  "local-storage": {
    what: `uses localStorage outside ${servicesPackage}`,
    has: "uses localStorage",
    fix: `Keep stored settings behind a service in ${servicesPackage}, so another renderer can store them its own way`,
  },
};

/** One entry of `renderer-free-exceptions.json`. */
interface Exception {
  readonly uses: readonly RendererUse[];
  readonly reason: string;
}

/** One place in a file that ties it to a renderer. */
interface UseSite {
  readonly use: RendererUse;
  readonly detail: string;
  readonly line: number;
}

/**
 * Keeps Studio code ready for a second renderer (HAL-21548). A Studio
 * feature's non-test `.ts` file may not import `react` or `react-dom` (or
 * their subpaths), and no Studio package other than `@halonicjs/studio-services`
 * may import `@tauri-apps/*` or use `localStorage`. Packages are found by
 * their layer and name, not their folder, so the rule survives a layout
 * move. Today's offenders are listed in `renderer-free-exceptions.json`,
 * per file and use; an entry for a use the file no longer has fails, so the
 * list only shrinks. Tests, their helpers (`*.test-helper.ts`, `test-support/`),
 * end-to-end tests (`e2e/`) and tool config files are exempt. A feature's
 * `src/service-keys.ts` must also stay React-free through its relative
 * imports, with no exceptions (`checkServiceKeys`).
 */
export function checkRendererFree(context: CheckContext): Report {
  const report = new Report("renderer-free");
  const exceptions = readExceptions(context, report);
  const found = new Map<string, Set<RendererUse>>();
  for (const file of context.files) {
    for (const site of useSites(context, file)) {
      found.set(file, (found.get(file) ?? new Set()).add(site.use));
      if (exceptions[file]?.uses.includes(site.use) === true) {
        continue;
      }
      const { what, fix } = described[site.use];
      report.error(
        file,
        `${what} (${site.detail}). ${fix}. Don't add the file to ${exceptionsPath}: that list only shrinks. ${guide}`,
        site.line,
      );
    }
  }
  for (const [file, exception] of Object.entries(exceptions)) {
    checkEntry(file, exception, found.get(file), report);
  }
  checkServiceKeys(context, report, guide);
  return report;
}

/** The renderer uses in one file, or none when the rule doesn't cover it. */
function useSites(context: CheckContext, file: string): UseSite[] {
  if (!isSourceFile(file) || isTestFile(file) || /\.test-helper\.[cm]?[jt]sx?$/.test(file)) {
    return [];
  }
  const pkg = owningPackage(file, context.packages);
  // The layer from package.json, not the folder, so the rule survives a layout move (HAL-21528).
  if (pkg?.manifest.halonic?.layer !== "studio" || pkg.manifest.name === servicesPackage) {
    return [];
  }
  if (namesToolConfig(inPackagePath(file, pkg)) || isTestSupport(file, pkg)) {
    return [];
  }
  const sites: UseSite[] = [];
  for (const reference of context.sourceFacts(file).imports) {
    const use = importUse(reference.specifier, file, pkg);
    if (use !== undefined) {
      sites.push({ use, detail: `"${reference.specifier}"`, line: reference.line });
    }
  }
  for (const line of findLocalStorage(file, context.read(file))) {
    sites.push({ use: "local-storage", detail: "localStorage", line });
  }
  return sites;
}

/**
 * Code only tests run: end-to-end tests (`e2e/`), which drive the desktop app
 * from outside, and helpers in a `test-support/` folder, which render with
 * React's `act`. Neither ships in a renderer.
 */
function isTestSupport(file: string, pkg: WorkspacePackage): boolean {
  const path = inPackagePath(file, pkg);
  return path.startsWith("e2e/") || path.split("/").includes("test-support");
}

function importUse(
  specifier: string,
  file: string,
  pkg: WorkspacePackage,
): RendererUse | undefined {
  if (specifier.startsWith("@tauri-apps/")) {
    return "tauri";
  }
  const isFeatureTs = pkg.manifest.name?.startsWith(featurePrefix) === true && file.endsWith(".ts");
  const isReact = /^react(-dom)?(\/|$)/.test(specifier);
  return isFeatureTs && isReact ? "react" : undefined;
}

function checkEntry(
  file: string,
  exception: Exception,
  found: ReadonlySet<RendererUse> | undefined,
  report: Report,
): void {
  const at = `exceptions["${file}"]`;
  if (exception.reason.trim() === "") {
    report.error(exceptionsPath, `${at} needs a reason. ${guide}`);
  }
  if (exception.uses.length === 0) {
    report.error(exceptionsPath, `${at} lists no uses. Remove the entry. ${guide}`);
  }
  for (const use of exception.uses) {
    if (found?.has(use) !== true) {
      report.error(
        exceptionsPath,
        `${at}: the file no longer ${described[use].has} (or no longer exists, or the rule no longer covers it). Remove "${use}" from its "uses", and the entry once none are left: the list only shrinks. ${guide}`,
      );
    }
  }
}

/** The entries of the list, or none after reporting one error when it is missing or malformed. */
function readExceptions(context: CheckContext, report: Report): Record<string, Exception> {
  if (!context.files.includes(exceptionsPath)) {
    report.error(
      exceptionsPath,
      `The file is missing. Keep it, with an empty "exceptions" object once every file is renderer-free. ${guide}`,
    );
    return {};
  }
  try {
    return parseExceptions(context.read(exceptionsPath));
  } catch (error) {
    report.error(exceptionsPath, `${(error as Error).message}. ${guide}`);
    return {};
  }
}

/**
 * Reads the list strictly: an unknown key, use or a field of the wrong type
 * is an error, so a typo can't quietly let a file through.
 *
 * @throws naming the first thing that is wrong
 */
export function parseExceptions(text: string): Record<string, Exception> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("the file isn't valid JSON");
  }
  const file = asRecord(value, "the file");
  onlyKeys(file, "the file", ["exceptions"]);
  const entries = asRecord(file["exceptions"], '"exceptions"');
  // Built with fromEntries, so a "__proto__" entry stays an entry and is checked.
  const exceptions: [string, Exception][] = [];
  for (const [path, raw] of Object.entries(entries)) {
    const at = `exceptions["${path}"]`;
    const entry = asRecord(raw, at);
    onlyKeys(entry, at, ["uses", "reason"]);
    const { uses: listed, reason } = entry;
    if (!Array.isArray(listed) || typeof reason !== "string") {
      throw new Error(`${at} needs "uses", a list, and "reason", a string`);
    }
    const unknownUse = listed.find((use) => !uses.includes(use));
    if (unknownUse !== undefined) {
      throw new Error(`${at}: ${JSON.stringify(unknownUse)} is not a use (${uses.join(", ")})`);
    }
    exceptions.push([path, { uses: listed as RendererUse[], reason }]);
  }
  return Object.fromEntries(exceptions);
}

/** The objects the global `localStorage` can be read from. */
const globalObjects = new Set(["globalThis", "self", "window"]);

/**
 * The lines on which a file reads the global `localStorage`: as a name, as
 * `window.localStorage` or `globalThis["localStorage"]`, or destructured.
 * A property of some other object, such as `settings.localStorage`, and an
 * object key of that name don't count.
 *
 * @example
 * findLocalStorage("a.ts", 'localStorage.getItem("k");');
 * // [1]
 */
export function findLocalStorage(fileName: string, text: string): number[] {
  if (!text.includes("localStorage")) {
    return [];
  }
  const kind = fileName.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind);
  const lines: number[] = [];
  const visit = (node: ts.Node): void => {
    if (readsLocalStorage(node)) {
      lines.push(source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return lines;
}

function readsLocalStorage(node: ts.Node): boolean {
  if (ts.isElementAccessExpression(node)) {
    const key = node.argumentExpression;
    return ts.isStringLiteralLike(key) && key.text === "localStorage" && isGlobal(node.expression);
  }
  if (!ts.isIdentifier(node) || node.text !== "localStorage") {
    return false;
  }
  const parent = node.parent;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) {
    return isGlobal(parent.expression);
  }
  if (ts.isQualifiedName(parent) && parent.right === node) {
    return isGlobal(parent.left);
  }
  const isKey =
    (ts.isPropertyAssignment(parent) ||
      ts.isPropertyDeclaration(parent) ||
      ts.isPropertySignature(parent) ||
      ts.isMethodDeclaration(parent) ||
      ts.isMethodSignature(parent)) &&
    parent.name === node;
  return !isKey;
}

function isGlobal(node: ts.Node): boolean {
  return ts.isIdentifier(node) && globalObjects.has(node.text);
}
