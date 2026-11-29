# check.renderer-free

- Status: active
- Since: unreleased
- Source: HAL-21551

If a Studio feature package (layer `studio`, name starting `@halonicjs/studio-feature-`) has a non-test `.ts` file that imports `react` or `react-dom` (or a subpath of either), or a Studio package other than `@halonicjs/studio-services` has a non-test file that imports `@tauri-apps/*` or reads the global `localStorage`, and `tooling/check/renderer-free-exceptions.json` doesn't list that use for the file, then the `renderer-free` check shall fail on that line, say how to fix it and point to `docs/guides/checks.md (renderer-free)`. If an entry in that list names a use its file no longer has, then the check shall fail and say to remove it, so the list only shrinks.

## Examples

- Given a feature's `src/state.ts` that imports `useState` from `react` and no entry for it, then the check fails on that line.
- Given the same import in a feature's `.tsx` file, a `.test.ts` file, a `test-support/` helper or a non-feature Studio package such as the kit, then the check passes.
- Given `window.localStorage.getItem("k")` in a feature's `.tsx` file and no entry for it, then the check fails on that line.
- Given `localStorage` in `@halonicjs/studio-services`, in a comment, or as `settings.localStorage`, then the check passes.
- Given `import { invoke } from "@tauri-apps/api/core"` in the Studio shell package, then the check fails.
- Given an entry listing `react` for a file that no longer imports React, then the check fails on the list and says to remove it.
- Given a feature package moved to another folder, then the check still covers it, because it finds packages by layer and name.
