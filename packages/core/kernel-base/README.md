# @halonicjs/kernel-base

The yaml-free base of the app kernel: the text a model reads with outside text fenced as
untrusted, reading and approving the tools a server lists, spend by month and run tree,
and connector factories. The engine imports it instead of `@halonicjs/app`, so the
engine never loads `yaml`, `@halonicjs/format`'s root or `@halonicjs/workspace` past
`./trust-url` (requirement `engine.yaml-free-graph`, HAL-16764).

- **Layer:** core
- **Owner:** priya
- **Public API:** `@halonicjs/kernel-base`. Callers above the engine use `@halonicjs/app`, which
  re-exports every name; the names are described in `@halonicjs/app`'s README.
