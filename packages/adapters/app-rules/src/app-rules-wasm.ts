// Consumers compile this file too, so they need its WebAssembly declarations.
/// <reference path="./webassembly.d.ts" />
import { readFileSync } from "node:fs";

/**
 * The functions `app-rules.wasm` exports: the crate
 * `apps/studio/src-tauri/crates/app-rules`, `src/exports.rs`. The host
 * writes a request into the input buffer, `rules_call` answers its length,
 * and the answer waits at `rules_output` until the next call.
 */
export interface AppRulesExports {
  readonly memory: WebAssembly.Memory;
  rules_input(): number;
  rules_input_bytes(): number;
  rules_call(length: number): number;
  rules_output(): number;
}

/** Why a rule refused: a stable `kind`, a message for the log, and the rule's own fields. */
export interface AppRuleRefusal {
  readonly kind: string;
  readonly message: string;
  readonly [field: string]: unknown;
}

/** What a rule answers: its value, or its refusal. A call never answers part of a value. */
export type AppRuleAnswer = { readonly ok: unknown } | { readonly refused: AppRuleRefusal };

/** Answers one request (`{"rule", "args"}`) as JSON text. Tests pass their own. */
export type CallAppRules = (request: string) => string;

/** Makes a new instance of the module. Tests pass their own. */
export type InstantiateAppRules = () => AppRulesExports;

let compiled: WebAssembly.Module | undefined;

/** A new instance of `app-rules.wasm`; the module is compiled once per process. */
const instantiateAppRules: InstantiateAppRules = () => {
  compiled ??= new WebAssembly.Module(readFileSync(new URL("./app-rules.wasm", import.meta.url)));
  return new WebAssembly.Instance(compiled, {}).exports as unknown as AppRulesExports;
};

/**
 * Runs requests through one instance, made on first use. A request longer
 * than the input buffer isn't written: the module answers its own
 * `bad_request` for the length. When the module traps, the instance is
 * dropped, so the next call gets a new one, and the error is thrown on: a
 * trapped instance may hold half-changed state.
 */
export function appRulesCaller(instantiate: InstantiateAppRules): CallAppRules {
  let instance: AppRulesExports | undefined;
  return (request) => {
    instance ??= instantiate();
    try {
      return callInstance(instance, request);
    } catch (error) {
      instance = undefined;
      throw error;
    }
  };
}

/** Runs one request through `app-rules.wasm`, on the process's one instance. */
export const callAppRulesWasm: CallAppRules = appRulesCaller(instantiateAppRules);

function callInstance(rules: AppRulesExports, request: string): string {
  const bytes = new TextEncoder().encode(request);
  // Each view is made after the call that gives its pointer: a call may
  // grow the memory (the first one sets up the buffers), which detaches
  // any view made before it.
  if (bytes.length <= rules.rules_input_bytes()) {
    const input = rules.rules_input();
    new Uint8Array(rules.memory.buffer, input, bytes.length).set(bytes);
  }
  const length = rules.rules_call(bytes.length);
  const output = rules.rules_output();
  return new TextDecoder().decode(new Uint8Array(rules.memory.buffer, output, length));
}
