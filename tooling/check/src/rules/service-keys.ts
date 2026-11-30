import { posix } from "node:path";
import type { CheckContext } from "../lib/context.ts";
import type { Report } from "../lib/problems.ts";
import { owningPackage, type WorkspacePackage } from "../lib/workspace.ts";
import { inPackagePath } from "./layers.ts";

/** Where a feature keeps the service keys `feature.ts` and other features import (HAL-21562). */
const serviceKeysPath = "src/service-keys.ts";

/** Studio features are the packages whose names start with this. */
const featurePrefix = "@halonicjs/studio-feature-";

const fix =
  "A feature's service-keys.ts is loaded without React, so a second renderer (web, phone) and other features' feature.ts can read it: import only types and plain TypeScript, and move the type or value it needs out of the .tsx file or api.ts into a plain .ts file both can import";

/** One import, reached from a feature's `service-keys.ts`, that would load React. */
interface Breach {
  /** The file holding the import. */
  readonly file: string;
  readonly line: number;
  /** What the import pulls in, for the message. */
  readonly what: string;
  /** The relative imports from `service-keys.ts` that lead to `file`, as file paths. */
  readonly chain: readonly string[];
}

/**
 * Keeps each Studio feature's `src/service-keys.ts` React-free (HAL-22186).
 * Starting there, it follows the relative imports that load with a file
 * (not `import type` or a lazy `import()`) through the feature, and fails
 * on an import of `react` or `react-dom` (or a subpath), of a `.tsx` file,
 * or of the feature's own `src/api.ts`, which re-exports its screens. The
 * error sits on `service-keys.ts` and names the chain that leads there.
 * Imports of other packages aren't followed: the layers rule keeps those to
 * public entry points.
 */
export function checkServiceKeys(context: CheckContext, report: Report, guide: string): void {
  for (const file of context.files) {
    const pkg = owningPackage(file, context.packages);
    if (pkg === undefined || !isServiceKeys(file, pkg)) {
      continue;
    }
    for (const breach of breaches(context, file, pkg)) {
      const via = breach.chain.length === 0 ? "" : ` through ${breach.chain.join(" → ")}`;
      const where = breach.file === file ? "" : ` (in ${breach.file}:${breach.line})`;
      report.error(
        file,
        `service-keys.ts must stay React-free, but it loads ${breach.what}${via}${where}. ${fix}. ${guide}`,
        breach.chain.length === 0 ? breach.line : firstImportLine(context, file, breach.chain[0]),
      );
    }
  }
}

function isServiceKeys(file: string, pkg: WorkspacePackage): boolean {
  return (
    pkg.manifest.halonic?.layer === "studio" &&
    pkg.manifest.name?.startsWith(featurePrefix) === true &&
    inPackagePath(file, pkg) === serviceKeysPath
  );
}

/** Every React-loading import reachable from `start`, each file visited once. */
function breaches(context: CheckContext, start: string, pkg: WorkspacePackage): Breach[] {
  const found: Breach[] = [];
  const seen = new Set<string>([start]);
  const queue: { file: string; chain: readonly string[] }[] = [{ file: start, chain: [] }];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    const { file, chain } = next;
    for (const reference of context.sourceFacts(file).imports) {
      // A type import or a lazy import() loads nothing when the keys load.
      if (!reference.loadsWithFile) {
        continue;
      }
      const step = stepOf(context, file, reference.specifier, pkg);
      if (step?.what !== undefined) {
        found.push({ file, line: reference.line, chain, what: step.what });
      } else if (step?.follow !== undefined && !seen.has(step.follow)) {
        seen.add(step.follow);
        queue.push({ file: step.follow, chain: [...chain, step.follow] });
      }
    }
  }
  return found;
}

/**
 * What one import in `file` means for the walk: what it loads that breaks
 * the rule, a file of the feature to follow, or nothing (another package).
 */
function stepOf(
  context: CheckContext,
  file: string,
  specifier: string,
  pkg: WorkspacePackage,
): { what?: string; follow?: string } | undefined {
  if (/^react(-dom)?(\/|$)/.test(specifier)) {
    return { what: `React ("${specifier}")` };
  }
  const target = resolveRelative(context, file, specifier);
  if (target === undefined || !target.startsWith(`${pkg.directory}/`)) {
    return undefined;
  }
  if (target.endsWith(".tsx")) {
    return { what: `the .tsx file ${target}` };
  }
  if (target === `${pkg.directory}/src/api.ts`) {
    return { what: `the feature's api.ts (${target}), which re-exports its screens` };
  }
  return { follow: target };
}

/**
 * The repo file a relative import names, trying the path as written, then
 * with `.ts` or `.tsx` added; undefined for a package import or a missing file.
 */
function resolveRelative(
  context: CheckContext,
  from: string,
  specifier: string,
): string | undefined {
  if (!specifier.startsWith(".")) {
    return undefined;
  }
  const path = posix.normalize(posix.join(posix.dirname(from), specifier));
  return [path, `${path}.ts`, `${path}.tsx`].find((candidate) => context.files.includes(candidate));
}

/** The line in `file` that imports `target`, where the chain to a breach starts. */
function firstImportLine(context: CheckContext, file: string, target: string | undefined): number {
  const reference = context
    .sourceFacts(file)
    .imports.find(
      (candidate) =>
        candidate.loadsWithFile && resolveRelative(context, file, candidate.specifier) === target,
    );
  return reference?.line ?? 1;
}
