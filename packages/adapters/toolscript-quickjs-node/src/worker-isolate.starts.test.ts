import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { workerEntry } from "./worker-isolate.ts";
import { startWorker, workerArgs, workerSpawnOptions } from "./worker-process.ts";

// HAL-188: Halonic never runs a file under a skill's `scripts/` folder. This
// file is the `scriptsTest` of `worker-process.ts` and `worker-watch.ts` in
// `tooling/check/process-starters.json`. The isolate
// starts one fixed file as each run's worker process, `worker-entry.ts`
// next to it, with this Node, never a path a workspace or a script names;
// that worker imports only `node:process`, the schema kit, the frames, the
// message shapes and `worker-serve.ts`, which adds the QuickJS isolate and
// the ports' types, and starts nothing itself. The watch starts only /bin/ps
// and /usr/sbin/lsof, on macOS.

// Every `import … from`, side-effect `import "…"` and `export … from`, over
// several lines, with comments, any name and import attributes too. A
// comment or a quoted string is read as one whole piece, so a quote or `;`
// inside it doesn't end the clause; each piece can match only one way, so the
// run time stays linear even on a long comment run with no `from` (HAL-22185).
const moduleReference =
  /^(?:import|export)\b(?:[^;"'/]|\/(?![/*])|\/\/[^\n]*(?![^\n])|\/\*(?:[^*]|\*(?!\/))*\*\/|"[^"\n]*"|'[^'\n]*')*?\bfrom\s*["']([^"']+)["']|^import\s*["']([^"']+)["']/gmu;

// Ways to start a process or load a module by name without an import of its own.
const startsWithoutImport =
  /\bimport\(|new Worker|child_process|createRequire|getBuiltinModule|process\.binding|process\.execve/u;

function importsOf(source: string): string[] {
  return [...source.matchAll(moduleReference)].map((match) => match[1] ?? match[2] ?? "");
}

verifies("toolscript-quickjs-node.worker-isolate", () => {
  it("finds every form of import and re-export, over several lines too", () => {
    const source = [
      'import { a } from "acme-one";',
      "import {",
      "  b,",
      "  type C,",
      '} from "acme-two";',
      'import "acme-three";',
      'export { d } from "acme-four";',
      'export * from "acme-five";',
      'import type { E } from "acme-six";',
      'import * as f from "acme-seven";',
      'import g, { h } from "acme-eight";',
      'import /* acme */ i from "acme-nine";',
      'import été from "acme-ten";',
      "import data from 'acme-eleven' with { type: \"json\" };",
    ].join("\n");
    expect(importsOf(source)).toEqual([
      "acme-one",
      "acme-two",
      "acme-three",
      "acme-four",
      "acme-five",
      "acme-six",
      "acme-seven",
      "acme-eight",
      "acme-nine",
      "acme-ten",
      "acme-eleven",
    ]);
  });

  it("finds a quoted import name, a quoted re-export name and a quote or ; in a comment", () => {
    const source = [
      'import { "Worker" as W } from "acme-one";',
      'export * as "ns" from "acme-two";',
      "import {",
      "  // don't; this is a comment",
      "  a,",
      '} from "acme-three";',
      'import /* it\'s; here */ b from "acme-four";',
    ].join("\n");
    expect(importsOf(source)).toEqual(["acme-one", "acme-two", "acme-three", "acme-four"]);
  });

  it("reads a long run of comments with no from in linear time", () => {
    const source = ["import x", ...Array.from({ length: 16 }, () => "// a"), ";"].join("\n");
    const started = performance.now();
    expect(importsOf(source)).toEqual([]);
    // Backtracking would take seconds here; a linear pattern takes well under a millisecond.
    expect(performance.now() - started).toBeLessThan(1_000);
  });

  it("flags a worker file that starts a process through process.binding", () => {
    expect('process.binding("spawn_sync").spawn({});').toMatch(startsWithoutImport);
  });

  it("flags a worker file that replaces itself with another program through process.execve", () => {
    expect('process.execve("acme-program", ["acme-program"]);').toMatch(startsWithoutImport);
  });

  it("starts only worker-entry.ts in this package as a worker, never a scripts/ file", () => {
    const entry = fileURLToPath(workerEntry).replaceAll("\\", "/");
    expect(entry).toMatch(/\/toolscript-quickjs-node\/src\/worker-entry\.ts$/u);
    expect(entry).not.toContain("/scripts/");
    expect(workerArgs(workerEntry).at(-1)).toBe(fileURLToPath(workerEntry));
  });

  it("ends a worker whose parent is gone, so none outlives it", async () => {
    const worker = startWorker(
      process.execPath,
      workerArgs(workerEntry),
      workerSpawnOptions(workerEntry),
    );
    const exited = new Promise((resolve) => worker.once("exit", resolve));
    // The parent's end of the pipe closes as it would when the parent dies.
    worker.stdin?.end();
    expect(await exited).toBe(0);
  });

  it("gives the worker no import that could start a process or load a module by name", async () => {
    const source = await readFile(workerEntry, "utf8");
    expect(importsOf(source)).toEqual([
      "node:process",
      "@halonicjs/adapter-toolscript-quickjs",
      "@halonicjs/schema-kit",
      "./worker-frames.ts",
      "./worker-serve.ts",
    ]);
    expect(source).not.toMatch(startsWithoutImport);
    const serve = await readFile(new URL("./worker-serve.ts", workerEntry), "utf8");
    expect(importsOf(serve)).toEqual(["@halonicjs/adapter-toolscript-quickjs", "@halonicjs/ports"]);
    expect(serve).not.toMatch(startsWithoutImport);
  });
});

verifies("toolscript-quickjs-node.worker-isolate", () => {
  // HAL-22066: the CPU limit starts at `started`, so the engine's compile must come before `ready`.
  it("compiles the QuickJS engine before the worker says ready", async () => {
    const source = await readFile(workerEntry, "utf8");
    const warmUp = source.indexOf("await warmUpEngine();");
    expect(warmUp).toBeGreaterThan(-1);
    expect(warmUp).toBeLessThan(source.indexOf("stdout.write(encodeFrame(readyMessage))"));
  });
});
