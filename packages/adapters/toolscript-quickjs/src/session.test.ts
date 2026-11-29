import { toolScriptDefaultLimits } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import {
  newQuickJSWASMModuleFromVariant,
  type QuickJSContext,
  type QuickJSRuntime,
} from "quickjs-emscripten-core";
import { expect, it } from "vitest";
import { type Builtins, captureBuiltins } from "./builtins.ts";
import { CpuMeter } from "./cpu-meter.ts";
import { engineForRun } from "./engine.ts";
import { preludeSource, quickJsIntrinsics } from "./prelude.ts";
import { isWasmTrap, RunSession } from "./session.ts";

/** A session whose context throws `error` the moment the host enters it. */
function sessionThrowing(error: Error): RunSession {
  const vm = {
    evalCode: () => {
      throw error;
    },
  } as unknown as QuickJSContext;
  const limits = toolScriptDefaultLimits.agent;
  return new RunSession({
    runtime: {} as QuickJSRuntime,
    vm,
    builtins: {} as Builtins,
    meter: new CpuMeter(limits.cpuMs),
    request: { runId: "acme-run", code: "", input: null, functions: {}, limits },
    limits,
    prelude: "",
  });
}

/** A `RuntimeError`, as a WASM trap or an Emscripten abort throws it. */
function runtimeError(message: string): Error {
  return Object.assign(new Error(message), { name: "RuntimeError" });
}

/**
 * A real session whose host-call promises throw `error` when settled, as a
 * trap in `deferred.resolve` would. The script awaits one host call.
 */
async function sessionSettleThrowing(error: Error): Promise<RunSession> {
  const limits = { ...toolScriptDefaultLimits.agent, wallClockMs: null };
  const module = await newQuickJSWASMModuleFromVariant(engineForRun(limits.memoryBytes).variant);
  const meter = new CpuMeter(limits.cpuMs);
  const runtime = module.newRuntime({ interruptHandler: meter.shouldInterrupt });
  const vm = runtime.newContext({ intrinsics: quickJsIntrinsics });
  const newPromise = vm.newPromise.bind(vm);
  vm.newPromise = ((...args: Parameters<typeof newPromise>) => {
    const deferred = newPromise(...args);
    Object.defineProperty(deferred, "resolve", {
      value: () => {
        throw error;
      },
    });
    return deferred;
  }) as typeof vm.newPromise;
  const code = "export async function run(ctx) { return await ctx.lookup(); }";
  const functions = { lookup: async () => ({ found: true }) };
  return new RunSession({
    runtime,
    vm,
    builtins: captureBuiltins(vm),
    meter,
    request: { runId: "acme-run", code, input: null, functions, limits },
    limits,
    prelude: preludeSource,
  });
}

verifies("toolscript-quickjs.isolate", () => {
  it("ends a run with limit.memory when settling a host call traps", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    process.on("unhandledRejection", onUnhandled);
    try {
      const session = await sessionSettleThrowing(runtimeError("memory access out of bounds"));
      const result = await session.run();
      expect(result).toMatchObject({ ok: false, reason: "limit.memory" });
      expect(JSON.stringify(result)).not.toContain("out of bounds");
      // Unhandled rejections are reported after the current macrotask.
      await new Promise((resolve) => setImmediate(resolve));
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("ends a run with toolscript.failed when settling a host call throws", async () => {
    const session = await sessionSettleThrowing(new Error("acme settle bug"));
    const result = await session.run();
    expect(result).toMatchObject({ ok: false, reason: "toolscript.failed" });
    expect(JSON.stringify(result)).not.toContain("acme settle bug");
  });

  it("ends a run whose WASM memory traps with limit.memory, never the raw trap", async () => {
    for (const message of ["memory access out of bounds", "Aborted(Assertion failed)"]) {
      const result = await sessionThrowing(runtimeError(message)).run();
      expect(result).toMatchObject({ ok: false, reason: "limit.memory" });
      expect(JSON.stringify(result)).not.toContain(message);
    }
  });

  it("passes any other host error on, as the bug it is", async () => {
    await expect(sessionThrowing(new TypeError("acme bug")).run()).rejects.toThrow("acme bug");
    expect(isWasmTrap(new TypeError("x"))).toBe(false);
  });
});
