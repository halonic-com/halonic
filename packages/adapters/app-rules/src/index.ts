/**
 * The app's trust and answer rules, `halonic-app-rules`, built to
 * WebAssembly: the same code the desktop shell runs natively, for the agent
 * host and any other client that runs JavaScript (HAL-21575).
 */

export { AppRulesError, callAppRule } from "./app-rules.ts";
export type { AppRuleAnswer, AppRuleRefusal, CallAppRules } from "./app-rules-wasm.ts";
export { callAppRulesWasm } from "./app-rules-wasm.ts";
