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
// that worker imports only the QuickJS isolate, the frames and the message
// shapes, and starts nothing itself. The watch starts only /bin/ps and
// /usr/sbin/lsof, on macOS.

verifies("toolscript-quickjs-node.worker-isolate", () => {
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
    const imports = [...source.matchAll(/^import [^;]* from "([^"]+)";$/gmu)].map(
      (match) => match[1],
    );
    expect(imports).toEqual([
      "node:process",
      "@halonicjs/adapter-toolscript-quickjs",
      "@halonicjs/schema-kit",
      "./worker-frames.ts",
      "./worker-messages.ts",
    ]);
    expect(source).not.toMatch(
      /\bimport\(|new Worker|child_process|createRequire|getBuiltinModule/u,
    );
  });
});

verifies("toolscript-quickjs-node.worker-isolate", () => {
  // HAL-22066: the CPU limit starts at `started`, so the engine's compile must come before `ready`.
  it("compiles the QuickJS engine before the worker says ready", async () => {
    const source = await readFile(workerEntry, "utf8");
    const warmUp = source.indexOf("await warmUp.run(");
    expect(warmUp).toBeGreaterThan(-1);
    expect(warmUp).toBeLessThan(source.indexOf("stdout.write(encodeFrame(readyMessage))"));
  });
});
