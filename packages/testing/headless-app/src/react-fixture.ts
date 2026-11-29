import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

// A script that loads React only when run, so a test proves `modulesLoadedBy` sees modules a
// feature imports late, and that the React-free check would fail if a feature loaded React.
// React is resolved from the Studio shell, which depends on it, because the dependency rules
// keep React out of the testing layer's own dependencies.

/** Imports React, the way a feature that started rendering would. */
export async function run(): Promise<void> {
  const fromShell = createRequire(import.meta.resolve("@halonicjs/studio-shell"));
  await import(pathToFileURL(fromShell.resolve("react")).href);
}
