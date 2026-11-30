# check.service-keys-react-free

- Status: active
- Since: unreleased
- Source: HAL-22186

If a Studio feature package (layer `studio`, name starting `@halonicjs/studio-feature-`) has a `src/service-keys.ts` that, directly or through a chain of relative imports inside the feature, loads `react` or `react-dom` (or a subpath of either), a `.tsx` file, or the feature's own `src/api.ts`, then the `renderer-free` check shall fail on the import in `service-keys.ts` that starts the chain, name the file and import that load it, say how to fix it and point to `docs/guides/checks.md (renderer-free)`. Imports that load nothing when the file loads (`import type`, `export type … from`, a dynamic `import()`) don't count, and `renderer-free-exceptions.json` doesn't excuse a `service-keys.ts`.

## Examples

- Given a feature's `src/service-keys.ts` that imports `./screen.tsx`, then the check fails on that line.
- Given a feature's `src/service-keys.ts` that imports `./keys-types.ts`, which imports `./api.ts`, then the check fails on the `service-keys.ts` line that imports `./keys-types.ts` and names `keys-types.ts`.
- Given a feature's `src/service-keys.ts` that imports only `@halonicjs/app` and plain `.ts` files, then the check passes.
- Given a feature's `src/service-keys.ts` that uses `import type` from `./api.ts`, or a plain `.ts` file that loads a `.tsx` file through `import()`, then the check passes.
