// Bundles the host and every workspace module it imports into one ES module,
// so a launch loads one file instead of nearly two thousand `.ts` files, each
// stripped of its types and, on Windows, scanned by Defender (HAL-21483).
// esbuild is build-time tooling here: it never ships.
//
// Outside packages stay outside the bundle. The payload keeps them as real
// files under `node_modules`, because sandbox-runtime finds its own programs
// (`apply-seccomp`, `srt-win.exe`) next to its code and srt runs as a program
// of its own.
//
// `pnpm build:sea` runs this file, which writes `dist/host.mjs`, before
// scripts/build.ts embeds it.

import { readFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { build, type Plugin } from "esbuild";

/** What {@link bundleHost} wrote. */
export interface HostBundle {
  /** The file, as an absolute path. */
  readonly path: string;
  /** Its size in bytes. */
  readonly bytes: number;
  /** The modules it still imports: Node's own and outside packages, sorted. */
  readonly imports: readonly string[];
}

/**
 * Writes `entry` and every workspace module it imports to `outFile`, as one
 * ES module for the Node version Halonic ships with.
 *
 * @throws when the build fails, or the bundle would still import a workspace package or esbuild
 */
export async function bundleHost(entry: string, outFile: string): Promise<HostBundle> {
  const result = await build({
    entryPoints: [entry],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node24",
    metafile: true,
    logLevel: "silent",
    plugins: [outsidePackagesStayOutside, importMetaAtSource(outFile)],
    banner: { js: "// The agent host, built by @halonicjs/app-agent-host. Don't edit.\n" },
  });
  const output = Object.values(result.metafile.outputs)[0];
  if (output === undefined) throw new Error("the host build wrote no file");
  const imports = [...new Set(output.imports.map((each) => each.path))].sort();
  const refused = imports.filter((name) => name.startsWith("@halonicjs/") || name === "esbuild");
  if (refused.length > 0) {
    throw new Error(`the host bundle would import ${refused.join(", ")} when it runs`);
  }
  const computed = computedImports(await readFile(outFile, "utf8"));
  if (computed.length > 0) {
    throw new Error(
      `the host bundle imports a module it can't name at build time: ${computed.join("; ")}`,
    );
  }
  return { path: outFile, bytes: output.bytes, imports };
}

/** Leaves every bare import but a workspace package's for Node to load when the host runs. */
const outsidePackagesStayOutside: Plugin = {
  name: "outside-packages-stay-outside",
  setup(builder) {
    builder.onResolve({ filter: /^[^./]/ }, (args) => {
      if (args.kind === "entry-point" || isAbsolute(args.path)) return undefined;
      if (args.path.startsWith("@halonicjs/")) return undefined;
      return { path: args.path, external: true };
    });
  },
};

/**
 * Gives each bundled module its own `import.meta.url` back. Code that finds
 * a file next to itself (the integration runner's `dist/runner.mjs`,
 * `noise.wasm`, the payload folder) then finds it where the payload keeps it.
 */
function importMetaAtSource(outFile: string): Plugin {
  return {
    name: "import-meta-at-source",
    setup(builder) {
      builder.onLoad({ filter: /\.[cm]?tsx?$/ }, async (args) => {
        if (args.path.split(sep).includes("node_modules")) return undefined;
        const source = await readFile(args.path, "utf8");
        if (!source.includes("import.meta")) return undefined;
        return {
          contents: anchorImportMeta(source, relative(dirname(outFile), args.path)),
          loader: args.path.endsWith("x") ? "tsx" : "ts",
        };
      });
    },
  };
}

/**
 * Rewrites a module's `import.meta.url` for the bundle: the URL of the
 * module's own file, found from the bundle's URL. It rewrites the text in
 * comments and strings too, which changes nothing the host does.
 *
 * @param fromBundle - the module's file, relative to the bundle's folder
 * @throws when the module reads `import.meta.dirname` or `import.meta.filename`, which this doesn't rewrite
 */
export function anchorImportMeta(source: string, fromBundle: string): string {
  const unsupported = /\bimport\.meta\.(dirname|filename)\b/.exec(source);
  if (unsupported !== null) {
    throw new Error(
      `the host bundle can't place import.meta.${unsupported[1]}; use import.meta.url in ${fromBundle}`,
    );
  }
  const url = JSON.stringify(fromBundle.split(sep).join("/"));
  return source.replace(/\bimport\.meta\.url\b/g, `new URL(${url}, import.meta.url).href`);
}

/**
 * Finds each `import(…)` in `code` whose argument isn't a plain string. esbuild
 * leaves such an import as it is, without a warning, and the payload has no
 * workspace `.ts` file left for it to load, so it would fail only when it runs.
 *
 * @returns the start of each such import, for the error message
 */
export function computedImports(code: string): string[] {
  const found = code.matchAll(/\bimport\(\s*(?!["'][^"'`$]*["']\s*[,)])[^)]{0,40}/g);
  return [...found].map((match) => match[0]);
}

if (import.meta.main) {
  const bundle = await bundleHost(
    join(import.meta.dirname, "src", "host.ts"),
    join(import.meta.dirname, "dist", "host.mjs"),
  );
  console.log(
    `Built ${bundle.path} (${bundle.bytes} bytes, imports ${bundle.imports.join(", ")}).`,
  );
}
