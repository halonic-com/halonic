/**
 * The Content-Security-Policy a run's worker script is served with (ADR
 * "Halonic ToolScript" 2.2). A dedicated worker takes its policy from its own
 * script's response, not from the page, so this header goes on that response.
 * It lets the worker load only scripts from its own origin and compile the
 * QuickJS WASM module, and nothing else: no `eval`, no `new Function`, no
 * `importScripts` of a `blob:`, `data:` or other origin's URL, and no
 * `fetch` or `WebSocket`. The Tauri app delivers it with T9 (HAL-17591).
 */
export const toolScriptWorkerCsp =
  "default-src 'none'; connect-src 'none'; script-src 'self' 'wasm-unsafe-eval'";
