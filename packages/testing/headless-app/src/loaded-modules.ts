import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

// Runs in a fresh Node: records the URL of every module it resolves, imports the entry, awaits
// its `run` export when there is one, then prints the URLs as JSON on the last line.
const recorder = `
import { registerHooks } from "node:module";
const loaded = new Set();
registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context);
    loaded.add(resolved.url);
    return resolved;
  },
});
const entry = await import(process.argv.at(-1));
if (typeof entry.run === "function") await entry.run();
process.stdout.write("\\n" + JSON.stringify([...loaded]));
`;

/**
 * The URLs of every module a script loads, read in a fresh Node process so the test
 * runner's own modules don't count. The script's `run` export, when it has one, runs and
 * is awaited first, so modules a feature imports only when used count too.
 *
 * @throws the child's error, with its stderr, when the script fails
 */
export async function modulesLoadedBy(entry: URL): Promise<readonly string[]> {
  const { stdout } = await run(
    process.execPath,
    ["--input-type=module", "--eval", recorder, entry.href],
    { maxBuffer: 16 * 1024 * 1024 },
  );
  const lastLine = stdout.slice(stdout.lastIndexOf("\n") + 1);
  return JSON.parse(lastLine) as readonly string[];
}

const rendererPackages = ["react", "react-dom"];

/** The loaded modules that belong to React or React DOM; empty for a headless feature. */
export function rendererModules(urls: readonly string[]): readonly string[] {
  return urls.filter((url) =>
    rendererPackages.some((name) => url.includes(`/node_modules/${name}/`)),
  );
}
