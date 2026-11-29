/**
 * The only packages and entry points `@halonicjs/kernel-base` may import once its code moves in
 * (HAL-21554). They keep the engine's import graph free of `yaml` (requirement
 * `engine.yaml-free-graph`), so nothing past this list may join without a decision note.
 */
export const kernelBaseAllowedImports: readonly string[] = Object.freeze([
  "@halonicjs/events",
  "@halonicjs/ports",
  "@halonicjs/std",
  "@halonicjs/format/agent",
  "@halonicjs/format/connector",
  "@halonicjs/workspace/trust-url",
]);
