import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BuildOptions } from "esbuild";
import { rulesHashPlaceholder } from "../merge-control/rules-hash.ts";
import type { ScopeBlobs } from "./merge-control-scope.ts";
import { pluginVersion } from "./version.ts";

/** Git's blob sha of a file's bytes, as `git hash-object` prints it. */
export function gitBlobSha(bytes: Uint8Array): string {
  return createHash("sha1").update(`blob ${bytes.byteLength}\0`).update(bytes).digest("hex");
}

/**
 * The reviewer scope: `reviewer-paths.ts` and its relative-import closure,
 * by path under `tooling/paperclip/src/`. `merge-control-scope.test.ts` keeps
 * this list equal to the closure as esbuild bundles it.
 */
export const reviewerScopeFiles: readonly string[] = [
  "reviewer-paths.ts",
  "reviewer-paths-manifest.ts",
  "reviewer-paths-routine.ts",
  "routing.ts",
];

/** The blob shas of the reviewer scope this build compiles in (HAL-18132 item 5). */
export function reviewerScopeBlobs(): ScopeBlobs {
  const blob = (file: string) => gitBlobSha(readFileSync(new URL(`../${file}`, import.meta.url)));
  return Object.fromEntries(reviewerScopeFiles.map((file) => [file, blob(file)]));
}

/**
 * How `build:plugin` bundles the worker, shared with `bundle.test.ts` so the
 * test checks the bundle that ships. The workflow engine (HAL-17774) brings
 * the `yaml` library, which is CommonJS and calls `require("process")`; an
 * ESM bundle has no `require`, so the banner gives it Node's own.
 */
export const workerBuildOptions = {
  entryPoints: [
    fileURLToPath(new URL("./worker.ts", import.meta.url)),
    fileURLToPath(new URL("./manifest.ts", import.meta.url)),
  ],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  loader: { ".yaml": "text" },
  // The reviewer scope's blobs, so merge control can tell when `main` has moved on.
  // A string, not an object: esbuild bundles an object define as a module of its own.
  define: { HALONIC_BUILT_REVIEWER_SCOPE: JSON.stringify(JSON.stringify(reviewerScopeBlobs())) },
  banner: {
    js: 'import { createRequire as __pluginCreateRequire } from "node:module"; const require = __pluginCreateRequire(import.meta.url);',
  },
} satisfies BuildOptions;

/** The merge rules file's name for a plugin version and the bundle's hash (HAL-18337). */
export function decideFileName(version: string, hash: string): string {
  return `merge-control-decide-${version}-${hash}.js`;
}

/**
 * How `build:plugin` bundles the merge rules for the Merger, shared with
 * `decide-file.test.ts`. `neutral` with everything bundled: an import of a
 * Node module fails the build, so the file can't read the clock, network or
 * files behind `decide`'s back, and runs in any ES2022 runtime.
 */
export const decideFileBuildOptions = {
  entryPoints: [fileURLToPath(new URL("../merge-control/decide-file.ts", import.meta.url))],
  bundle: true,
  platform: "neutral",
  format: "esm",
  target: "es2022",
  mainFields: ["module", "main"],
  write: false,
} satisfies BuildOptions;

/**
 * The rules file from the bundle's text: the first 8 hex digits of the
 * SHA-256 of that text name the file and replace the placeholder in
 * `rulesVersion`, so the same rules always get the same name.
 */
export function rulesFile(bundle: string): { name: string; text: string; hash: string } {
  const parts = bundle.split(rulesHashPlaceholder);
  if (parts.length !== 2) {
    throw new Error(
      `the rules bundle holds the hash placeholder ${parts.length - 1} times, expected once`,
    );
  }
  const hash = createHash("sha256").update(bundle).digest("hex").slice(0, 8);
  return { name: decideFileName(pluginVersion, hash), text: parts.join(hash), hash };
}
