# @halonicjs/adapter-app-rules

The app's trust and answer rules, the crate `halonic-app-rules`, built to WebAssembly: the same
code the desktop shell runs natively, for the agent host and any other client that runs JavaScript.
Plain data in, plain data out.

- **Layer:** adapters
- **Owner:** mateo
- **Runtime:** node
- **Public API:** `@halonicjs/adapter-app-rules`

## Example

```ts
import { callAppRule } from "@halonicjs/adapter-app-rules";

const answer = callAppRule("check_workspace_name", { name: " Acme books " });
// { ok: "Acme books" }

const refused = callAppRule("check_workspace_name", { name: "CON" });
// { refused: { kind: "name_invalid", reason: "reserved_name", message: "…" } }
```

Each rule's name and args are in the crate's `src/json_call/` and its README. A malformed request
answers a `bad_request` refusal; an answer the module shouldn't give throws `AppRulesError`.

`src/app-rules.wasm` is built from `apps/studio/src-tauri/crates/app-rules`. CI builds it again
and fails when the committed file differs; after a change to the crate, commit the `app-rules-wasm`
artifact of the CI run. The module is compiled once per process and runs on one instance, which is
replaced if it ever traps. It runs in Node; a Workers or browser loader for the same file can come
later without changing the rules.
